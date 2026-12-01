#!/usr/bin/env node
// v2 plan §4.1: the same battles must end bit for bit alike in Node, Chromium, WebKit (Safari's
// engine) and Firefox. Usage: node tools/combat2d-cross-engine.mjs  (exit 1 on any difference).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fromWeb = createRequire(path.join(root, 'apps/web/package.json'));
const esbuild = createRequire(fromWeb.resolve('vite'))('esbuild');
const { chromium, webkit, firefox } = createRequire(path.join(root, 'package.json'))('playwright');

const { outputFiles } = await esbuild.build({
  entryPoints: [path.join(root, 'tools/combat2d-cross-engine/entry.ts')],
  bundle: true, format: 'iife', target: 'es2022', write: false, minify: false,
});
const bundle = outputFiles[0].text;

new Function(bundle)();
const results = { node: globalThis.__combat2dTrace() };
for (const [name, type] of [['chromium', chromium], ['webkit', webkit], ['firefox', firefox]]) {
  const browser = await type.launch();
  try {
    const page = await browser.newPage();
    results[name] = await page.evaluate(`${bundle};globalThis.__combat2dTrace()`);
  } finally { await browser.close(); }
}
const engines = Object.keys(results);
let same = true;
for (const scenario of Object.keys(results.node)) {
  const row = engines.map((e) => results[e][scenario]);
  const ok = row.every((v) => v === row[0]);
  same &&= ok;
  console.log(`${ok ? 'OK  ' : 'DIFF'} ${scenario.padEnd(18)} ${engines.map((e, i) => `${e}=${row[i]}`).join(' ')}`);
}
console.log(same ? 'ALL ENGINES AGREE' : 'ENGINES DISAGREE');
process.exit(same ? 0 : 1);
