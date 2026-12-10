import * as THREE from 'three';
import { z } from 'zod';
import type { LabSetting, LabTune } from './surfaceLabTune.js';

/**
 * THE SURFACE LAB'S LOGIC (owner 2026-12-10: "bir model koysan ve ben bu panelde farklı dokular, farklı parlaklıklar
 * seçebilsem"). A pipeline model's corners say what each face wears (surfaceMaterial.ts): tint and surface layer,
 * metal, roughness, light and worn edge. The lab names each set of faces by the library material it matches
 * (assets/pipeline/astera_pipe/look.py, sent in .dev/surface-lab/lab.json) and writes them again from the panel, each
 * material on its own layer of the lab's texture arrays so its pattern can be any library surface.
 */
const Vec3 = z.tuple([z.number(), z.number(), z.number()]);
const LabMaterial = z.object({ tint: Vec3, metallic: z.number(), roughness: z.number(), emission: z.number(), surface: z.string(), wear: z.number() });
const LabMetaSchema = z.object({
  size: z.number().int().positive(),
  order: z.array(z.string()).min(1),
  layers: z.record(z.string(), z.object({ metres: z.number().positive(), contrast: z.number(), bump: z.number(), source: z.string().nullable() })),
  candidates: z.array(z.object({ id: z.string(), name: z.string(), detail: z.string(), normal: z.string() })),
  materials: z.record(z.string(), z.record(z.string(), LabMaterial)),
  groupKeys: z.array(z.string()),
  models: z.array(z.string()),
  groups: z.record(z.string(), z.string()),
  skies: z.array(z.object({ id: z.string(), name: z.string(), file: z.string() })),
});
export type LabMeta = z.infer<typeof LabMetaSchema>;
export const readLabMeta = (raw: unknown): LabMeta => LabMetaSchema.parse(raw);

/** One mesh's corners, decoded: linear tint, layer, `_mat`, tile uv (as loaded: ±1 over SURF_UV_SPAN). */
export interface Decoded { tint: Float32Array; layer: Uint8Array; mat: Float32Array; uv: Float32Array; count: number }
export interface Slot { name: string; layer: number; metres: number; setting: LabSetting }
/** Which slot each corner belongs to, and whether it is on a worn edge. */
export interface SlotCorners { slot: Uint8Array; edge: Uint8Array }
export interface Written { surf: Float32Array; mat: Float32Array; uv: Float32Array }

export function decodeCorners(surf: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, mat: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Decoded {
  const count = surf.count;
  const out: Decoded = { tint: new Float32Array(count * 3), layer: new Uint8Array(count), mat: new Float32Array(count * 4), uv: new Float32Array(count * 2), count };
  for (let i = 0; i < count; i++) {
    out.tint[i * 3] = surf.getX(i) ** 2;
    out.tint[i * 3 + 1] = surf.getY(i) ** 2;
    out.tint[i * 3 + 2] = surf.getZ(i) ** 2;
    out.layer[i] = Math.round(surf.getW(i) * (surf.normalized ? 255 : 1));
    out.mat.set([mat.getX(i), mat.getY(i), mat.getZ(i), mat.getW(i)], i * 4);
    out.uv.set([uv.getX(i), uv.getY(i)], i * 2);
  }
  return out;
}

export const linearOf = (hex: string): [number, number, number] => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
export const hexOf = (rgb: readonly [number, number, number]): string =>
  `#${new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace).getHexString()}`;

const NEAR = 0.012;
const near = (a: number, b: number): boolean => Math.abs(a - b) <= NEAR;

/** Names every set of faces by the library material it wears; a set no material matches keeps what it wears. */
export function slotsOf(parts: readonly Decoded[], meta: LabMeta, group: string): { slots: Slot[]; corners: SlotCorners[] } {
  const table = Object.entries(meta.materials[group] ?? {});
  const slots: Slot[] = [];
  const index = new Map<string, number>();
  let custom = 0;
  const corners = parts.map((p) => {
    const slot = new Uint8Array(p.count);
    const edge = new Uint8Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const tint: [number, number, number] = [p.tint[i * 3] ?? 0, p.tint[i * 3 + 1] ?? 0, p.tint[i * 3 + 2] ?? 0];
      const [metallic = 0, roughness = 0, emission = 0, worn = 0] = p.mat.subarray(i * 4, i * 4 + 4);
      const layer = p.layer[i] ?? 0;
      const found = table.find(([, m]) => meta.order.indexOf(m.surface) === layer && near(m.metallic, metallic)
        && near(m.roughness, roughness) && near(m.emission, emission) && m.tint.every((t, k) => near(t, tint[k] ?? 0)));
      const key = found ? (meta.groupKeys.includes(found[0]) ? `${found[0]}.${group}` : found[0])
        : `?${tint.map(t => t.toFixed(2)).join()}|${String(layer)}|${[metallic, roughness, emission].map(v => v.toFixed(2)).join()}`;
      let at = index.get(key);
      if (at === undefined) {
        const surface = found ? found[1].surface : meta.order[layer] ?? 'flat';
        const look = meta.layers[surface] ?? { metres: 2, contrast: 1, bump: 1 };
        at = slots.length;
        index.set(key, at);
        slots.push({
          name: found ? key : `özel-${String(++custom)}`,
          layer: meta.order.indexOf(surface),
          metres: look.metres,
          setting: {
            pattern: `layer:${surface}`, metres: look.metres, contrast: look.contrast, bump: look.bump,
            colour: hexOf(found ? found[1].tint : tint), metallic: found ? found[1].metallic : metallic,
            roughness: found ? found[1].roughness : roughness, emission: found ? found[1].emission : emission,
            wear: found ? found[1].wear : worn,
          },
        });
      }
      const s = slots[at];
      if (s && !found) s.setting.wear = Math.max(s.setting.wear, worn);
      slot[i] = at;
      edge[i] = worn > 0 ? 1 : 0;
    }
    return { slot, edge };
  });
  return { slots, corners };
}

const SHOW: readonly [number, number, number] = [1, 0, 1];

/** The corners again from the panel: slot k on the lab's layer k; `highlight` paints one slot magenta. */
export function writeCorners(part: Decoded, corners: SlotCorners, slots: readonly Slot[], settings: readonly LabSetting[], highlight: number): Written {
  const surf = new Float32Array(part.count * 4);
  const mat = new Float32Array(part.count * 4);
  const uv = new Float32Array(part.count * 2);
  const tints = settings.map((s): [number, number, number] => { const [r, g, b] = linearOf(s.colour); return [Math.sqrt(r), Math.sqrt(g), Math.sqrt(b)]; });
  for (let i = 0; i < part.count; i++) {
    const k = corners.slot[i] ?? 0;
    const s = settings[k];
    const slot = slots[k];
    if (!s || !slot) continue;
    const tint = k === highlight ? SHOW : tints[k] ?? SHOW;
    surf.set([tint[0], tint[1], tint[2], k / 255], i * 4);
    mat.set([s.metallic, s.roughness, k === highlight ? 0 : s.emission, (corners.edge[i] ?? 0) * s.wear], i * 4);
    const scale = slot.metres / s.metres;
    uv[i * 2] = (part.uv[i * 2] ?? 0) * scale;
    uv[i * 2 + 1] = (part.uv[i * 2 + 1] ?? 0) * scale;
  }
  return { surf, mat, uv };
}

const byte = (v: number): number => Math.min(255, Math.max(0, Math.round(v)));

/** A pattern's light and dark spread around its middle grey (the pipeline's contrast, surfaces.py). */
export function tuneDetail(grey: Uint8Array, contrast: number): Uint8Array {
  return grey.map(v => byte(127.5 + (v - 127.5) * contrast));
}

/** A pattern's bumps made deeper or flatter (the pipeline's bump): from an RGBA normal picture to red and green. */
export function tuneNormal(rgba: Uint8Array, bump: number): Uint8Array {
  const n = rgba.length / 4;
  const out = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = ((rgba[i * 4] ?? 128) / 255 * 2 - 1) * bump;
    const y = ((rgba[i * 4 + 1] ?? 128) / 255 * 2 - 1) * bump;
    const z = (rgba[i * 4 + 2] ?? 255) / 255 * 2 - 1;
    const length = Math.hypot(x, y, z) || 1;
    out[i * 2] = byte((x / length + 1) / 2 * 255);
    out[i * 2 + 1] = byte((y / length + 1) / 2 * 255);
  }
  return out;
}

export interface LabScene { model: string; sky: string; reflection: number; exposure: number }

export function tuneOf(scene: LabScene, slots: readonly Slot[], settings: readonly LabSetting[]): LabTune {
  const materials: Record<string, LabSetting> = {};
  slots.forEach((s, k) => { const setting = settings[k]; if (setting) materials[s.name] = setting; });
  return { ...scene, materials };
}

/** A saved tune back onto the same model; null for another model. */
export function restoreTune(tune: LabTune, model: string, slots: readonly Slot[]): (LabScene & { settings: LabSetting[] }) | null {
  if (tune.model !== model) return null;
  return {
    model, sky: tune.sky, reflection: tune.reflection, exposure: tune.exposure,
    settings: slots.map(s => tune.materials[s.name] ?? s.setting),
  };
}
