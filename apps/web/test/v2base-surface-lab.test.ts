import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { decodeCorners, hexOf, linearOf, readLabMeta, restoreTune, slotsOf, tuneDetail, tuneNormal, tuneOf, writeCorners,
  type LabMeta } from '../src/v2base/surfaceLab.js';
import { LabTune } from '../src/v2base/surfaceLabTune.js';

/**
 * Owner 2026-12-10: "bir model koysan ve ben bu panelde farklı dokular, farklı parlaklıklar seçebilsem". The surface
 * lab finds which library material each face of a pipeline model wears, and re-dresses the faces from the panel.
 */
const mat = (tint: [number, number, number], surface: string, metallic: number, roughness: number, emission = 0, wear = 1) =>
  ({ tint, metallic, roughness, emission, surface, wear });
const META: LabMeta = readLabMeta({
  size: 2,
  order: ['flat', 'brushed', 'paint'],
  layers: {
    flat: { metres: 2, contrast: 1, bump: 1, source: null },
    brushed: { metres: 2, contrast: 1.6, bump: 1, source: 'ambientcg-metal009' },
    paint: { metres: 4, contrast: 1.4, bump: 1, source: 'ambientcg-metal049a' },
  },
  candidates: [{ id: 'layer:brushed', name: 'brushed', detail: 'layer-brushed_detail.webp', normal: 'layer-brushed_normal.webp' }],
  materials: { alloy: { alu: mat([0.55, 0.58, 0.62], 'brushed', 0.95, 0.26), paint: mat([0.55, 0.12, 0.014], 'paint', 0.55, 0.3),
    amber: mat([1, 0.5, 0.05], 'flat', 0, 0.3, 3, 0) } },
  groupKeys: ['paint', 'accent'],
  models: ['alloy_refinery'],
  groups: { alloy_refinery: 'alloy' },
  skies: [],
});

/** Corners as the game loads them: `_surf` √tint in bytes with the layer in alpha, `_mat` floats, uv over ±1. */
function part(corners: { tint: [number, number, number]; layer: number; mat: [number, number, number, number]; uv: [number, number] }[]) {
  const surf = new Uint8Array(corners.length * 4);
  const m = new Float32Array(corners.length * 4);
  const uv = new Float32Array(corners.length * 2);
  corners.forEach((c, i) => {
    surf.set([...c.tint.map(t => Math.round(Math.sqrt(t) * 255)), c.layer], i * 4);
    m.set(c.mat, i * 4);
    uv.set(c.uv, i * 2);
  });
  return decodeCorners(new THREE.BufferAttribute(surf, 4, true), new THREE.BufferAttribute(m, 4), new THREE.BufferAttribute(uv, 2));
}

const ALU = { tint: [0.55, 0.58, 0.62] as [number, number, number], layer: 1 };
const PAINT = { tint: [0.55, 0.12, 0.014] as [number, number, number], layer: 2 };

describe('the surface lab', () => {
  it("reads a model's corners as the game draws them", () => {
    const c = part([{ ...ALU, mat: [0.95, 0.26, 0, 1], uv: [0.5, -0.25] }]);
    expect(c.layer[0]).toBe(1);
    expect(c.tint[0]).toBeCloseTo(0.55, 2);
    expect(c.uv[1]).toBeCloseTo(-0.25, 3);
  });

  it('names each face by the library material it wears, group materials with their group', () => {
    const a = part([{ ...ALU, mat: [0.95, 0.26, 0, 1], uv: [0, 0] }, { ...ALU, mat: [0.95, 0.26, 0, 0], uv: [0, 0] }]);
    const b = part([{ ...PAINT, mat: [0.55, 0.3, 0, 1], uv: [0, 0] }, { tint: [0.2, 0.9, 0.2], layer: 0, mat: [0, 0.5, 0, 0], uv: [0, 0] }]);
    const { slots, corners } = slotsOf([a, b], META, 'alloy');
    expect(slots.map(s => s.name)).toEqual(['alu', 'paint.alloy', 'özel-1']);
    expect([...(corners[0]?.slot ?? [])]).toEqual([0, 0]);
    expect([...(corners[1]?.slot ?? [])]).toEqual([1, 2]);
    expect([...(corners[0]?.edge ?? [])]).toEqual([1, 0]);
    const alu = slots[0]?.setting;
    expect(alu).toMatchObject({ pattern: 'layer:brushed', metres: 2, contrast: 1.6, bump: 1, metallic: 0.95, roughness: 0.26, wear: 1 });
    expect(alu?.colour).toBe(hexOf([0.55, 0.58, 0.62]));
    // A face no table material matches keeps what it wears.
    expect(slots[2]?.setting).toMatchObject({ pattern: 'layer:flat', metallic: 0, roughness: 0.5 });
  });

  it('re-dresses the faces: colour, own pattern layer, shine, worn edges and pattern size', () => {
    const a = part([{ ...ALU, mat: [0.95, 0.26, 0, 1], uv: [0.5, 0.25] }, { ...PAINT, mat: [0.55, 0.3, 0, 0], uv: [0.5, 0.25] }]);
    const { slots, corners } = slotsOf([a], META, 'alloy');
    const settings = slots.map(s => s.setting);
    settings[0] = { ...settings[0]!, colour: '#ffffff', metallic: 0.5, roughness: 0.1, emission: 2, wear: 0.5, metres: 1 };
    const out = writeCorners(a, corners[0]!, slots, settings, -1);
    expect([...out.surf.slice(0, 4)].map(v => +v.toFixed(3))).toEqual([1, 1, 1, +(0 / 255).toFixed(3)]);
    expect(out.surf[7]).toBeCloseTo(1 / 255, 6);
    expect(out.surf[4]).toBeCloseTo(Math.sqrt(linearOf(settings[1]!.colour)[0]), 6);
    expect([...out.mat.slice(0, 4)].map(v => +v.toFixed(4))).toEqual([0.5, 0.1, 2, 0.5]);
    expect(out.mat[7]).toBe(0); // no worn edge where there was none
    // Half the metres: the pattern twice as dense.
    expect(out.uv[0]).toBeCloseTo(1, 6);
    expect(out.uv[2]).toBeCloseTo(0.5, 6);
  });

  it('shows which faces a material is on', () => {
    const a = part([{ ...ALU, mat: [0.95, 0.26, 0, 1], uv: [0, 0] }, { ...PAINT, mat: [0.55, 0.3, 0, 0], uv: [0, 0] }]);
    const { slots, corners } = slotsOf([a], META, 'alloy');
    const out = writeCorners(a, corners[0]!, slots, slots.map(s => s.setting), 1);
    expect([...out.surf.slice(4, 7)]).toEqual([1, 0, 1]);
    expect(out.surf[0]).toBeCloseTo(Math.sqrt(0.55), 2);
  });

  it("tunes a pattern's contrast around its middle grey and its bumps' depth", () => {
    expect([...tuneDetail(new Uint8Array([128, 192, 64, 255]), 2)]).toEqual([129, 255, 1, 255]);
    expect([...tuneDetail(new Uint8Array([128, 192, 64]), 0)]).toEqual([128, 128, 128]);
    // A normal tilted right: no bump stands it up, more bump tilts it further.
    const tilted = new Uint8Array([200, 128, 220, 255]);
    expect([...tuneNormal(tilted, 0)]).toEqual([128, 128]);
    const more = tuneNormal(tilted, 2);
    expect(more[0]).toBeGreaterThan(200);
    expect(more[1]).toBe(128);
  });

  it('colours go back and forth as the panel shows them', () => {
    expect(hexOf(linearOf('#c3c8cf'))).toBe('#c3c8cf');
    expect(linearOf('#ffffff')).toEqual([1, 1, 1]);
  });

  it('saves the settings by material name and brings them back to the same model', () => {
    const a = part([{ ...ALU, mat: [0.95, 0.26, 0, 1], uv: [0, 0] }, { ...PAINT, mat: [0.55, 0.3, 0, 0], uv: [0, 0] }]);
    const { slots } = slotsOf([a], META, 'alloy');
    const settings = slots.map(s => s.setting);
    settings[1] = { ...settings[1]!, roughness: 0.9 };
    const tune = tuneOf({ model: 'alloy_refinery', sky: 'studio', reflection: 1.2, exposure: 0.9 }, slots, settings);
    expect(LabTune.parse(tune)).toEqual(tune);
    expect(Object.keys(tune.materials)).toEqual(['alu', 'paint.alloy']);
    expect(restoreTune(tune, 'alloy_refinery', slots)?.settings[1]?.roughness).toBe(0.9);
    expect(restoreTune(tune, 'command_center', slots)).toBeNull();
  });
});
