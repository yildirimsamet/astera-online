import { afterAll, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { surfaceLabHandler, surfaceLabPlugin } from '../src/lib/surfaceLabPlugin.js';

/** Owner 2026-12-10: the surface lab's textures come from the dev server only, and its "Kaydet" writes one file. */
const repository = mkdtempSync(join(tmpdir(), 'astera-surface-lab-'));
const lab = join(repository, '.dev/surface-lab');
const tune = join(repository, 'assets/pipeline/look-tune.json');
mkdirSync(lab, { recursive: true });
mkdirSync(join(repository, 'assets/pipeline'), { recursive: true });
writeFileSync(join(lab, 'lab.json'), '{"size":16}');
writeFileSync(join(lab, 'lib-metal_detail.webp'), 'webp');
writeFileSync(join(repository, 'secret.txt'), 'no');
afterAll(() => { rmSync(repository, { recursive: true, force: true }); });

interface Reply { status: number; type: string | undefined; body: string; passed: boolean }

async function ask(method: string, url: string, body = ''): Promise<Reply> {
  const handler = surfaceLabHandler(lab, tune);
  const request = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), { method, url });
  const chunks: Buffer[] = [];
  const reply: Reply = { status: 200, type: undefined, body: '', passed: false };
  return new Promise((done) => {
    const response = Object.assign(new Writable({ write(chunk: Buffer, _e, next) { chunks.push(chunk); next(); } }), {
      statusCode: 200,
      setHeader(name: string, value: string) { if (name.toLowerCase() === 'content-type') reply.type = value; },
    });
    response.on('finish', () => { done({ ...reply, status: response.statusCode, body: Buffer.concat(chunks).toString() }); });
    handler(request, response, () => { done({ ...reply, passed: true }); });
  });
}

const setting = { pattern: 'lib:freepbr-alien-panels', metres: 2, contrast: 1.2, bump: 1, colour: '#c3c8cf', metallic: 0.95,
  roughness: 0.26, emission: 0, wear: 1 };
const valid = { model: 'alloy_refinery', sky: 'studio', reflection: 1, exposure: 1, materials: { alu: setting, 'paint.alloy': setting } };

it('serves a lab picture and leaves every other address to the next handler', async () => {
  const picture = await ask('GET', '/__surface-lab/lib-metal_detail.webp');
  expect(picture.status).toBe(200);
  expect(picture.type).toBe('image/webp');
  expect(picture.body).toBe('webp');
  expect((await ask('GET', '/assets/v2base/surfaces/detail.webp')).passed).toBe(true);
});

it('serves nothing outside the lab folder', async () => {
  for (const url of ['/__surface-lab/../../secret.txt', '/__surface-lab/%2e%2e%2fsecret.txt', '/__surface-lab/sub/x.webp',
    '/__surface-lab/missing.webp', '/__surface-lab/lab.txt']) {
    expect((await ask('GET', url)).status, url).toBeGreaterThanOrEqual(400);
  }
});

it('saves a valid tune as the pipeline reads it', async () => {
  const saved = await ask('POST', '/__surface-lab/tune', JSON.stringify(valid));
  expect(saved.status).toBe(204);
  expect(JSON.parse(readFileSync(tune, 'utf8'))).toEqual(valid);
  // The panel reads it back after a reload.
  const back = await ask('GET', '/__surface-lab/tune');
  expect(back.status).toBe(200);
  expect(JSON.parse(back.body)).toEqual(valid);
});

it('refuses a malformed or oversized tune and keeps the last good file', async () => {
  rmSync(tune, { force: true });
  for (const body of ['{', JSON.stringify({ ...valid, exposure: 'x' }), JSON.stringify({ ...valid, extra: 1 }),
    JSON.stringify({ ...valid, materials: { alu: { ...setting, colour: 'red' } } }), 'x'.repeat(300_000)]) {
    expect((await ask('POST', '/__surface-lab/tune', body)).status).toBe(400);
  }
  expect(existsSync(tune)).toBe(false);
  expect((await ask('GET', '/__surface-lab/tune')).status).toBe(404);
  expect((await ask('PUT', '/__surface-lab/tune', '{}')).status).toBe(405);
});

it('is a dev-server plugin only when the lab has been built', () => {
  expect(surfaceLabPlugin(repository)?.apply).toBe('serve');
  expect(surfaceLabPlugin(join(repository, 'nowhere'))).toBeNull();
});
