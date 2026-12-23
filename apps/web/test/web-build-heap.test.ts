import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

/**
 * THE CLIENT BUILD DIED ON THE SERVER, 2026-12-23. It needs about 1.8–2.3 GB of heap with source maps, and Node's own
 * limit in that container is 2.1 GB. The web and the app build share one stage, so the limit is set there, within the
 * owner's 3 GiB ceiling for a Node process.
 */
const stages = readFileSync(resolve(import.meta.dirname, '../../../Dockerfile'), 'utf8').split(/^(?=FROM )/m);
const stage = (name: string) => stages.find((one) => new RegExp(`^FROM \\S+ AS ${name}\\n`).test(one)) ?? '';

it('gives the web and the app build 3 GiB of heap, before they run', () => {
  const web = stage('web-build');
  const heap = web.indexOf('ENV NODE_OPTIONS=--max-old-space-size=3072\n');
  expect(heap).toBeGreaterThan(-1);
  expect(web.indexOf('@astera/web build')).toBeGreaterThan(heap);
  expect(stage('ota-build')).toMatch(/^FROM web-build /);
});

it('leaves the game server on its own limit', () => {
  expect(stages.filter((one) => one.includes('max-old-space-size'))).toHaveLength(1);
});
