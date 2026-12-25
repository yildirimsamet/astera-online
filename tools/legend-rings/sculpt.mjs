/**
 * A SMALL SCULPTOR for the legendary rings' living bodies. A body is lumps of clay (distance formulas) pressed into each
 * other; it is skinned once here, painted, given its creases' shade, thinned to what a phone can draw, and written as a GLB.
 * Sculpt inside the cube -1..1: places are stored in 16 bits of that range.
 */
import { createRequire } from 'node:module';
import { realpathSync } from 'node:fs';
const need = createRequire(`${realpathSync('node_modules/@gltf-transform/cli')}/`);
const { Document, NodeIO } = need('@gltf-transform/core');
const { EXTMeshoptCompression, KHRMeshQuantization } = need('@gltf-transform/extensions');
const { MeshoptEncoder, MeshoptSimplifier } = need('meshoptimizer');

const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const mix = (a, b, t) => a + (b - a) * t;
const unit = v => { const l = len(...v) || 1; return v.map(c => c / l); };

/** Lumps. Each knows a ball that holds it, so far points cost nothing. */
export const ball = (c, r) => ({ c, r: Math.max(...[r].flat()), d: Array.isArray(r)
  ? (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const a = len(x / r[0], y / r[1], z / r[2]), b = len(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return b < 1e-9 ? -Math.min(...r) : a * (a - 1) / b; }
  : (x, y, z) => len(x - c[0], y - c[1], z - c[2]) - r });
/** A rod through points, each `[x, y, z, thickness]`; `flat` = [axis, share] squeezes its section along one axis, like a blade. */
export const rod = (points, flat) => {
  const lo = [0, 1, 2].map(k => Math.min(...points.map(p => p[k] - p[3]))), hi = [0, 1, 2].map(k => Math.max(...points.map(p => p[k] + p[3])));
  const c = lo.map((v, k) => (v + hi[k]) / 2), axis = flat ? unit(flat[0]) : null, more = flat ? 1 / flat[1] - 1 : 0;
  return { c, r: len(...hi.map((v, k) => v - c[k])), d: (x, y, z) => {
    let best = 1e9;
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i], b = points[i + 1];
      const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
      let dx = px - bx * t, dy = py - by * t, dz = pz - bz * t;
      if (axis) { const along = (dx * axis[0] + dy * axis[1] + dz * axis[2]) * more; dx += axis[0] * along; dy += axis[1] * along; dz += axis[2] * along; }
      const d = len(dx, dy, dz) - mix(a[3], b[3], t);
      if (d < best) best = d;
    }
    return axis ? best * Math.max(flat[1], 0.35) : best;
  } };
};
/** A smooth curve through the same kind of points, as many rods. */
export const curve = (points, steps = 5, flat) => {
  const out = [], at = i => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i + 1 < points.length; i++) for (let s = 0; s < steps; s++) {
    const t = s / steps, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
  }
  out.push(points.at(-1));
  // A tip thinner than the net's holes would come out torn.
  return rod(out.map(p => [p[0], p[1], p[2], Math.max(p[3], flat ? 0.0075 / flat[1] : 0.0055)]), flat);
};

export class Sculpt {
  #lumps = [];
  /** `paint` is `{ rgb, gloss, glow, sway }` or a function of the place that gives one; `soft` is how far it melts into what is there. `twin` repeats it on the other side of x = 0. */
  add(shape, paint, soft = 0.03, twin = false) { this.#lumps.push({ shape, paint, soft, twin, cut: false }); return this; }
  cut(shape, paint, soft = 0.02, twin = false) { this.#lumps.push({ shape, paint, soft, twin, cut: true }); return this; }
  distance(x, y, z, wanted) {
    let d = 1e3, paint = null;
    for (const lump of this.#lumps) {
      const px = lump.twin ? Math.abs(x) : x, { shape, soft } = lump;
      const near = len(px - shape.c[0], y - shape.c[1], z - shape.c[2]) - shape.r;
      if (lump.cut ? near > -d + soft + 0.02 && near > 0 : near > d + soft) continue;
      let e = shape.d(px, y, z), h;
      if (lump.cut) {
        e = -e;
        h = soft > 0 ? Math.max(0, Math.min(1, 0.5 + 0.5 * (e - d) / soft)) : Number(e > d);
        d = mix(d, e, h) + soft * h * (1 - h);
      } else {
        h = soft > 0 ? Math.max(0, Math.min(1, 0.5 + 0.5 * (d - e) / soft)) : Number(e < d);
        d = mix(d, e, h) - soft * h * (1 - h);
      }
      if (wanted && h > 0) {
        const own = typeof lump.paint === 'function' ? lump.paint(x, y, z) : lump.paint;
        const full = [...own.rgb, own.gloss ?? 0.4, own.glow ?? 0, own.sway ?? 0, own.scale ?? 0];
        paint = paint ? paint.map((v, i) => mix(v, full[i], h)) : full;
      }
    }
    return wanted ? [d, paint ?? [1, 1, 1, 0.4, 0, 0, 0]] : d;
  }

  /** Skins the clay (surface nets) inside `lo..hi` with cells of `cell`, then thins it to about each of `triangles`. */
  async mesh({ lo, hi, cell, triangles }) {
    const n = lo.map((v, k) => Math.ceil((hi[k] - v) / cell) + 1), [nx, ny, nz] = n;
    const field = new Float32Array(nx * ny * nz);
    // A coarse look first: blocks far from any skin are filled without asking.
    const block = 4;
    for (let k = 0; k < nz; k += block) for (let j = 0; j < ny; j += block) for (let i = 0; i < nx; i += block) {
      const half = (block - 1) / 2, d = this.distance(lo[0] + (i + half) * cell, lo[1] + (j + half) * cell, lo[2] + (k + half) * cell);
      const far = Math.abs(d) > block * cell * 2.2;
      for (let c = k; c < Math.min(nz, k + block); c++) for (let b = j; b < Math.min(ny, j + block); b++) for (let a = i; a < Math.min(nx, i + block); a++)
        field[a + nx * (b + ny * c)] = far ? d : this.distance(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
    }
    const index = new Int32Array(nx * ny * nz).fill(-1), places = [], faces = [];
    const step = [1, nx, nx * ny];
    for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      const at = i + nx * (j + ny * k);
      let sx = 0, sy = 0, sz = 0, hits = 0;
      for (let axis = 0; axis < 3; axis++) for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
        const c = [0, 0, 0]; c[(axis + 1) % 3] = u; c[(axis + 2) % 3] = v;
        const p = at + c[0] * step[0] + c[1] * step[1] + c[2] * step[2], q = p + step[axis];
        const a = field[p], b = field[q];
        if (a < 0 === b < 0) continue;
        c[axis] = a / (a - b);
        sx += c[0]; sy += c[1]; sz += c[2]; hits++;
      }
      if (hits === 0) continue;
      index[at] = places.length / 3;
      places.push(lo[0] + (i + sx / hits) * cell, lo[1] + (j + sy / hits) * cell, lo[2] + (k + sz / hits) * cell);
    }
    for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
      const at = i + nx * (j + ny * k);
      for (let axis = 0; axis < 3; axis++) {
        const inside = field[at] < 0;
        if (inside === field[at + step[axis]] < 0) continue;
        const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3];
        const [a, b, c, d] = [index[at], index[at - u], index[at - u - v], index[at - v]];
        if (inside) faces.push(a, b, c, a, c, d); else faces.push(a, c, b, a, d, c);
      }
    }
    const count = places.length / 3, normals = new Float32Array(count * 3), looks = new Float32Array(count * 8);
    const e = cell * 0.6;
    for (let i = 0; i < count; i++) {
      const [x, y, z] = places.slice(i * 3, i * 3 + 3);
      const g = unit([this.distance(x + e, y, z) - this.distance(x - e, y, z), this.distance(x, y + e, z) - this.distance(x, y - e, z), this.distance(x, y, z + e) - this.distance(x, y, z - e)]);
      normals.set(g, i * 3);
      // Shade in the creases: how much of the room in front of the skin is filled.
      let shut = 0;
      for (const [reach, weight] of [[0.02, 0.9], [0.05, 0.7], [0.10, 0.45], [0.18, 0.25]]) shut += Math.max(0, reach - this.distance(x + g[0] * reach, y + g[1] * reach, z + g[2] * reach)) / reach * weight;
      const [, look] = this.distance(x, y, z, true);
      looks.set([look[0], look[1], look[2], Math.max(0, 1 - shut * 0.62), look[3], look[4], look[5], look[6]], i * 8);
    }
    await MeshoptSimplifier.ready;
    const all = new Uint32Array(faces), position = new Float32Array(places);
    const attributes = new Float32Array(count * 7);
    for (let i = 0; i < count; i++) attributes.set([...normals.subarray(i * 3, i * 3 + 3), ...looks.subarray(i * 8, i * 8 + 4)], i * 7);
    return triangles.map(wanted => {
      const [thin] = MeshoptSimplifier.simplifyWithAttributes(all, position, 3, attributes, 7, [0.35, 0.35, 0.35, 0.6, 0.6, 0.6, 0.3], null, wanted * 3, 0.2, []);
      const remap = new Map(), kept = [];
      const order = thin.map(v => { let to = remap.get(v); if (to === undefined) { to = kept.length; remap.set(v, to); kept.push(v); } return to; });
      const pick = (from, size) => { const out = new Float32Array(kept.length * size); kept.forEach((v, i) => out.set(from.subarray(v * size, v * size + size), i * size)); return out; };
      console.log(`  skinned ${String(all.length / 3)} -> ${String(order.length / 3)} triangles, ${String(kept.length)} points`);
      return { index: order, position: pick(position, 3), normal: pick(normals, 3), looks: pick(looks, 8) };
    });
  }
}

/** Writes named meshes: COLOR_0 is paint and crease shade, _FX is gloss, glow, sway and scales. */
export async function writeModel(path, meshes) {
  await MeshoptEncoder.ready;
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene();
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  for (const [name, mesh] of Object.entries(meshes)) {
    const count = mesh.position.length / 3;
    const pack = (type, array, normalized = true) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
    const padded = (from, scale, make, extra = 0) => { const out = make(count * 4); for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, from[i * 3 + k])) * scale); out[i * 4 + 3] = extra; } return out; };
    const position = new Int16Array(count * 3);
    mesh.position.forEach((v, i) => { if (Math.abs(v) > 1) throw new Error(`${name} leaves the cube: ${String(v)}`); position[i] = Math.round(v * 32767); });
    const byte = (offset) => { const out = new Uint8Array(count * 4); for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = Math.round(Math.max(0, Math.min(1, mesh.looks[i * 8 + offset + k])) * 255); return out; };
    const normal = padded(mesh.normal, 127, size => new Int8Array(size));
    const three = new Int8Array(count * 3);
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) three[i * 3 + k] = normal[i * 4 + k];
    const primitive = doc.createPrimitive().setIndices(pack('SCALAR', count > 65535 ? mesh.index : new Uint16Array(mesh.index), false))
      .setAttribute('POSITION', pack('VEC3', position)).setAttribute('NORMAL', pack('VEC3', three)).setAttribute('COLOR_0', pack('VEC4', byte(0))).setAttribute('_FX', pack('VEC4', byte(4)));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
  }
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const bytes = await io.writeBinary(doc);
  const { mkdir, writeFile } = await import('node:fs/promises');
  await mkdir(path.replace(/\/[^/]*$/, ''), { recursive: true });
  await writeFile(path, bytes);
  console.log(`${path}: ${String(Math.round(bytes.length / 1024))} KB`);
}
