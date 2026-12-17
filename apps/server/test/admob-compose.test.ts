import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/**
 * REWARDED ADS REACH THE APIS, AND THE TEST BROADCAST NEVER REACHES PRODUCTION.
 *
 * The AdMob switch, unit and secret are read by the API role; a value in `.env`
 * that compose never passes on would leave ads dark with every check green. The
 * test placement pays nothing and is completed by the server itself, so the
 * production file pins it off whatever `.env` says, and only the stage override
 * opens it.
 */
const root = resolve(import.meta.dirname, '../../..');
const sha = '1'.repeat(40);
const api = z.object({ environment: z.record(z.string(), z.string()) });
const config = z.object({ services: z.object({ api1: api, api2: api, api3: api }) });

function apis(stage: boolean, values: Record<string, string>) {
  const result = spawnSync('docker', [
    'compose', '--env-file', '/dev/null', '-f', 'docker-compose.prod.yml',
    ...(stage ? ['-f', 'docker-compose.stage.yml'] : []), 'config', '--format', 'json',
  ], {
    cwd: root, encoding: 'utf8', env: { ...process.env, COMPOSE_PROJECT_NAME: '',
      POSTGRES_USER: 'astera', POSTGRES_DB: 'astera', POSTGRES_PASSWORD: 'review-fixture-only', JWT_SECRET: 'review-fixture-secret-at-least-sixteen',
      ASTERA_GIT_COMMIT: sha, ASTERA_STAGE_IMAGE: `astera-server:${sha}`,
      ...(stage ? { POSTGRES_PORT: '5546', API_PORT_1: '3300', API_PORT_2: '3301', API_PORT_3: '3302', WORKER_PORT: '3310' } : {}), ...values },
  });
  expect(result.status, result.stderr).toBe(0);
  const { services } = config.parse(JSON.parse(result.stdout));
  return [services.api1, services.api2, services.api3].map((role) => role.environment);
}

const LIVE = {
  ADMOB_ENABLED: 'true',
  ADMOB_REWARDED_AD_UNIT: 'ca-app-pub-1234567890123456/1234567890',
  ADMOB_SSV_USER_SECRET: 'review-fixture-secret-of-at-least-32-chars',
  ADS_TEST_PLACEMENT: 'true',
};

describe('AdMob settings in compose', () => {
  it('keeps ads off by default on every API', () => {
    for (const environment of apis(false, {})) {
      expect(environment.ADMOB_ENABLED).toBe('false');
      expect(environment.ADS_TEST_PLACEMENT).toBe('false');
    }
  });

  it('passes the AdMob switch, unit and secret to every API, and pins the test broadcast off in production', () => {
    for (const environment of apis(false, LIVE)) {
      expect(environment.ADMOB_ENABLED).toBe('true');
      expect(environment.ADMOB_REWARDED_AD_UNIT).toBe(LIVE.ADMOB_REWARDED_AD_UNIT);
      expect(environment.ADMOB_SSV_USER_SECRET).toBe(LIVE.ADMOB_SSV_USER_SECRET);
      expect(environment.ADS_TEST_PLACEMENT).toBe('false');
    }
  });

  it('lets stage open the test broadcast', () => {
    for (const environment of apis(true, LIVE)) expect(environment.ADS_TEST_PLACEMENT).toBe('true');
    for (const environment of apis(true, {})) expect(environment.ADS_TEST_PLACEMENT).toBe('false');
  });
});

describe('AdMob settings in the env templates', () => {
  const template = (name: string) => readFileSync(resolve(root, name), 'utf8');

  it.each(['.env.example', '.env.production.example'])('%s ships ads off and without secrets', (name) => {
    const content = template(name);
    expect(content).toMatch(/^ADMOB_ENABLED=false$/m);
    expect(content).toMatch(/^ADMOB_REWARDED_AD_UNIT=$/m);
    expect(content).toMatch(/^ADMOB_SSV_USER_SECRET=$/m);
  });

  it('stage names the test broadcast switch, off until a stage ad unit exists', () => {
    expect(template('.env.stage.example')).toMatch(/^ADS_TEST_PLACEMENT=false$/m);
  });
});
