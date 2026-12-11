import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { z } from 'zod';

/**
 * THE ENGINE MODE REACHES EVERY SERVER ROLE (review 2026-12-11, O-01). The API, the worker and the arena read
 * `ASTERA_ENGINE_MODE`; compose passes an explicit list, so a value in `.env` it never names would start a v2
 * stage as v1 with every check green. Unset, production stays v1.
 */
const root = resolve(import.meta.dirname, '../../..');
const role = z.object({ environment: z.object({ ASTERA_ENGINE_MODE: z.string() }) });
const config = z.object({ services: z.object({ api1: role, api2: role, api3: role, worker: role, arena: role }) });

const compose = (files: readonly string[], value: string | undefined) => spawnSync('docker',
  ['compose', '--env-file', '/dev/null', ...files.flatMap(file => ['-f', file]), 'config', '--format', 'json'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, COMPOSE_PROJECT_NAME: '',
      POSTGRES_USER: 'astera', POSTGRES_DB: 'astera', POSTGRES_PASSWORD: 'review-fixture-only', JWT_SECRET: 'review-fixture-secret-at-least-sixteen',
      ASTERA_GIT_COMMIT: '1'.repeat(40), ASTERA_STAGE_IMAGE: 'astera:stage-fixture', API_PORT_1: '3300', API_PORT_2: '3301', API_PORT_3: '3302', POSTGRES_PORT: '5440', WORKER_PORT: '3310',
      ASTERA_ENGINE_MODE: value },
  });

it.each([
  [['docker-compose.prod.yml'], undefined, 'v1'],
  [['docker-compose.prod.yml'], 'v2', 'v2'],
  [['docker-compose.prod.yml', 'docker-compose.stage.yml'], undefined, 'v1'],
  [['docker-compose.prod.yml', 'docker-compose.stage.yml'], 'v2', 'v2'],
] as const)('%j passes ASTERA_ENGINE_MODE=%s to the APIs, the worker and the arena as %s', (files, value, expected) => {
  const result = compose(files, value);
  expect(result.status, result.stderr).toBe(0);
  const services = config.parse(JSON.parse(result.stdout)).services;
  for (const service of Object.values(services)) expect(service.environment.ASTERA_ENGINE_MODE).toBe(expected);
});
