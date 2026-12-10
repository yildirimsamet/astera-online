import { createReadStream, existsSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import type { Writable } from 'node:stream';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { LabTune } from '../v2base/surfaceLabTune.js';

/**
 * THE SURFACE LAB'S DEV SERVER SIDE (owner 2026-12-10). The lab's pictures (assets/pipeline/make_lab_surfaces.py →
 * .dev/surface-lab) are processed library surfaces whose raw files may not be redistributed, so they are served by the
 * dev server only and never copied into a build. `POST /__surface-lab/tune` writes the owner's settings for the pipeline.
 */
const PREFIX = '/__surface-lab/';
const TYPES: Record<string, string> = { webp: 'image/webp', json: 'application/json', exr: 'image/x-exr' };
const NAME = /^[a-z0-9_.:-]+\.(webp|json|exr)$/i;
const LIMIT = 256 * 1024;

type Request = Pick<IncomingMessage, 'method' | 'url'> & NodeJS.ReadableStream;
type Response = Writable & { statusCode: number; setHeader(name: string, value: string): unknown };

function refuse(response: Response, status: number): void {
  response.statusCode = status;
  response.end();
}

function save(request: Request, response: Response, tuneFile: string): void {
  const chunks: Buffer[] = [];
  let size = 0;
  let over = false;
  request.on('data', (chunk: Buffer) => {
    size += chunk.length;
    if (size > LIMIT) over = true;
    else chunks.push(chunk);
  });
  request.on('end', () => {
    if (over) { refuse(response, 400); return; }
    let tune: LabTune;
    try {
      tune = LabTune.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    } catch { refuse(response, 400); return; }
    const scratch = `${tuneFile}.tmp`;
    writeFileSync(scratch, `${JSON.stringify(tune, null, 1)}\n`);
    renameSync(scratch, tuneFile);
    refuse(response, 204);
  });
}

export function surfaceLabHandler(labDirectory: string, tuneFile: string) {
  return (request: Request, response: Response, next: () => void): void => {
    const raw = request.url?.split('?')[0] ?? '';
    if (!raw.startsWith(PREFIX)) { next(); return; }
    let name: string;
    try { name = decodeURIComponent(raw.slice(PREFIX.length)); } catch { refuse(response, 400); return; }
    if (name === 'tune') {
      if (request.method === 'POST') save(request, response, tuneFile);
      else if (request.method !== 'GET') refuse(response, 405);
      else if (!existsSync(tuneFile)) refuse(response, 404);
      else {
        response.setHeader('Content-Type', 'application/json');
        response.setHeader('Cache-Control', 'no-store');
        createReadStream(tuneFile).pipe(response);
      }
      return;
    }
    if (request.method !== 'GET') { refuse(response, 405); return; }
    const kind = NAME.exec(name)?.[1]?.toLowerCase();
    if (!kind || name.includes('..')) { refuse(response, 404); return; }
    const file = resolve(labDirectory, name);
    if (!existsSync(file) || !statSync(file).isFile() || !realpathSync(file).startsWith(`${realpathSync(labDirectory)}/`)) {
      refuse(response, 404); return;
    }
    response.setHeader('Content-Type', TYPES[kind] ?? 'application/octet-stream');
    response.setHeader('Cache-Control', 'no-store');
    createReadStream(file).pipe(response);
  };
}

/** Only on the dev server, and only once the lab has been built. */
export function surfaceLabPlugin(repository: string): Plugin | null {
  const directory = resolve(repository, '.dev/surface-lab');
  if (!existsSync(resolve(directory, 'lab.json'))) return null;
  const handler = surfaceLabHandler(directory, resolve(repository, 'assets/pipeline/look-tune.json'));
  return {
    name: 'astera-surface-lab',
    apply: 'serve',
    configureServer(server) { server.middlewares.use(handler); },
  };
}
