/**
 * THE LEGENDARY WORLDS' SURFACES, PAINTED ONCE (docs/efsanevi-dunyalar-2026-12-24.md). Each is a formula too heavy for a
 * phone (hundreds of noise reads a pixel), run here on the desk's GPU and kept as a picture. Needs a GPU, no server.
 *
 *   node tools/legend-worlds-bake.mjs [name ...]
 */
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { realpathSync } from 'node:fs';
import { chromium } from 'playwright';
const sharp = createRequire(`${realpathSync('node_modules/@gltf-transform/cli')}/`)('sharp');

const OUT = 'apps/web/public/assets/images/legend';
const SOURCE = new URL('./legend-worlds/', import.meta.url);
/** The legendary rings' own pictures (docs/efsanevi-halkalar-2026-12-25.md). */
const RINGS = new URL('./legend-rings/', import.meta.url);
/** Each picture: painted large, kept smaller, so its edges are clean. */
const PICTURES = {
  'horizon-disc': { width: 4096, height: 1024, keep: [2048, 512], quality: 86 },
  'tempest-colour': { shader: 'tempest', pass: 0, width: 4096, height: 2048, keep: [2048, 1024], quality: 80 },
  'tempest-form': { shader: 'tempest', pass: 1, width: 2048, height: 1024, keep: [1024, 512], quality: 86 },
  'tempest-wind': { shader: 'tempest', pass: 2, width: 512, height: 256, keep: [256, 128], quality: 95 },
  'sovereign-colour': { shader: 'sovereign', pass: 0, width: 4096, height: 2048, keep: [2048, 1024], quality: 70 },
  'sovereign-form': { shader: 'sovereign', pass: 1, width: 4096, height: 2048, keep: [1536, 768], quality: 74 },
  'helios-star': { shader: 'helios', pass: 0, width: 2048, height: 1024, keep: [1024, 512], quality: 84 },
  'arcadia-colour': { from: RINGS, shader: 'arcadia', pass: 0, width: 8192, height: 512, keep: [4096, 256], quality: 86 },
  'arcadia-form': { from: RINGS, shader: 'arcadia', pass: 1, width: 8192, height: 1024, keep: [4096, 512], quality: 86 },
  'arcadia-hull': { from: RINGS, shader: 'arcadia', pass: 2, width: 4096, height: 1024, keep: [1024, 256], quality: 88 },
  'whales-water': { from: RINGS, shader: 'whales', pass: 0, width: 4096, height: 1024, keep: [1024, 256], quality: 90 },
  'voideye-iris': { shader: 'voideye', pass: 0, width: 4096, height: 1024, keep: [1024, 512], quality: 88 },
};
const names = process.argv.slice(2).length > 0 ? process.argv.slice(2) : Object.keys(PICTURES);
const common = await readFile(new URL('common.glsl', SOURCE), 'utf8');
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan'] });
try {
  const page = await browser.newPage();
  page.on('console', message => { console.log(message.text()); });
  for (const name of names) {
    const picture = PICTURES[name];
    if (!picture) throw new Error(`unknown picture ${name}`);
    const body = await readFile(new URL(`${picture.shader ?? name}.glsl`, picture.from ?? SOURCE), 'utf8');
    const { width, height } = picture;
    const base64 = await page.evaluate(async ({ source, width, height, pass }) => {
      const canvas = new OffscreenCanvas(width, height);
      const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: false });
      const compile = (type, text) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, text); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        return shader;
      };
      const program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }'));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, source));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(gl.getUniformLocation(program, 'uSize'), width, height);
      gl.uniform1i(gl.getUniformLocation(program, 'uPass'), pass);
      gl.enable(gl.SCISSOR_TEST);
      // Small tiles: a heavy formula over a whole picture in one draw is stopped by the driver's watchdog.
      const tile = 256;
      for (let y = 0; y < height; y += tile) for (let x = 0; x < width; x += tile) {
        gl.scissor(x, y, tile, tile); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
        await new Promise(done => setTimeout(done, 0));
      }
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let text = '';
      for (let i = 0; i < pixels.length; i += 0x8000) text += String.fromCharCode(...pixels.subarray(i, i + 0x8000));
      return btoa(text);
    }, { source: `#version 300 es\nprecision highp float;\nprecision highp int;\n${common}\n${body}`, width, height, pass: picture.pass ?? 0 });
    const image = () => sharp(Buffer.from(base64, 'base64'), { raw: { width, height, channels: 4 } }).flip().removeAlpha();
    const info = await image().resize(...picture.keep, { kernel: 'lanczos3' }).webp({ quality: picture.quality, effort: 6, smartSubsample: true }).toFile(`${OUT}/${name}.webp`);
    console.log(`${name}: ${String(info.width)}×${String(info.height)}, ${String(Math.round(info.size / 1024))} KB`);
  }
} finally {
  await browser.close();
}
