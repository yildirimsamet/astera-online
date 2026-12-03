/**
 * v2 BASE ICONS (notebook §10.7, step 4.4c). Each building, wall and trap as the shop shows it: its
 * kit model at its first level, lit and angled as on the base (isometric), on a clear background,
 * 128 px WebP in `apps/web/public/assets/v2base/icons/<TYPE>.webp`. Run after `v2-base-assets.mjs`:
 *
 *   pnpm exec tsx tools/v2-base-icons.mjs [prefix]
 */
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { KIT_MODELS, modelNode } from '../apps/web/src/v2base/kitModels.ts';

const require = createRequire(new URL('../package.json', import.meta.url));
const { chromium } = require('playwright');
const sharp = createRequire(new URL('../packages/ui-audit/package.json', import.meta.url))('sharp');

const web = resolve('apps/web');
const out = resolve(web, 'public/assets/v2base/icons');
const SIZE = 256;
const nodes = [
  ...Object.keys(KIT_MODELS).map((type) => [type, modelNode(type, 1), 'base-kit']),
];

const page = `<!doctype html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body style="margin:0;background:transparent"><script type="module">
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const kits = { 'base-kit': await loader.loadAsync('/kit/base-kit.glb') };
const tex = (url) => new Promise((ok) => new T.TextureLoader().load(url, (t) => { t.colorSpace = T.SRGBColorSpace; ok(t); }));
const atlas = { worlds: await tex('/kit/atlas-worlds.webp'), space: await tex('/kit/atlas-space.webp') };
const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(${SIZE}, ${SIZE}); r.setClearColor(0x000000, 0);
window.shot = ([name, kit]) => {
  const src = kits[kit].scene.getObjectByName(name);
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight('#d3def5', '#9aa0ab', 1.35));
  const sun = new T.DirectionalLight('#fff6e8', 2.6); sun.position.set(-16, 34, 24); scene.add(sun);
  const map = atlas[src.material.name] ?? atlas.worlds;
  const skin = new T.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0.25 });
  const mesh = new T.Mesh(src.geometry, skin);
  src.updateMatrixWorld(true); mesh.applyMatrix4(src.matrixWorld); scene.add(mesh);
  const box = new T.Box3().setFromObject(mesh); const c = box.getCenter(new T.Vector3()); const s = box.getSize(new T.Vector3());
  const half = Math.max(s.x, s.y, s.z) * 0.78;
  const cam = new T.OrthographicCamera(-half, half, half, -half, 0.1, 200);
  const yaw = Math.PI / 4, pitch = Math.atan(1 / Math.SQRT2);
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * 50, c.y + Math.sin(pitch) * 50, c.z + Math.cos(yaw) * Math.cos(pitch) * 50);
  cam.lookAt(c);
  r.render(scene, cam);
  return r.domElement.toDataURL('image/png');
};
document.body.dataset.ready = '1';
</script></body></html>`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage();
await tab.route('http://icons.local/**', async (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path === '/') return route.fulfill({ body: page, contentType: 'text/html' });
  const file = path.startsWith('/three/') ? resolve(web, 'node_modules', path.slice(1))
    : path.startsWith('/kit/') ? resolve(web, 'public/assets/v2base', path.slice(5)) : '';
  try {
    await route.fulfill({ body: await readFile(file), contentType: file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' });
  } catch { await route.fulfill({ status: 404, body: '' }); }
});
await tab.goto('http://icons.local/');
await tab.waitForSelector('body[data-ready="1"]', { state: 'attached', timeout: 120000 });
await mkdir(out, { recursive: true });
// A prefix limits the run; the painted buildings' icons come from the cutter.
const only = process.argv[2];
for (const [type, node, kit] of nodes.filter((n) => only === undefined || n[0].startsWith(only))) {
  const url = await tab.evaluate((a) => window.shot(a), [node, kit]);
  const png = Buffer.from(url.split(',')[1], 'base64');
  await writeFile(resolve(out, `${type}.webp`), await sharp(png).trim().resize(128, 128, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 88 }).toBuffer());
  console.log(type, node);
}
await browser.close();
