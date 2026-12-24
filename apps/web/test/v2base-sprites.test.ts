import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type * as BuildingModels from '../src/v2base/buildingModels.js';
import { itemArt } from '../src/v2base/art.js';
import { describe, expect, it, vi } from 'vitest';
import { ASTERA_BUILDINGS, COC_BUILDINGS, COC_TRAPS, isBaseItemType, levelsOf, spanOf, settleDoc, starterBase, storageCapacity, type BaseDoc } from '@astera/rules/base2d';
import * as THREE from 'three';
import { sceneItems, type SceneItem } from '../src/v2base/baseView.js';
import { sheetMaterial } from '../src/v2base/SpriteLayer.js';
import { SPRITES, type SpriteSheet } from '../src/v2base/spriteArt.generated.js';
import { machinesOf } from '../src/v2base/machines.js';
import { spriteLive } from '../src/v2base/spriteLive.js';
// This file is the painted renderer's own: every building is a painting here. The 3D models, which now stand in for
// buildings and traps in the game (savaş kalbi §12 Z2), are tested in v2base-building-models.test.ts.
vi.mock('../src/v2base/buildingModels.js', async (actual) => ({ ...await actual<typeof BuildingModels>(), modelShown: () => false }));
import { chimneysOf, PX_PER_HALF_TILE, bySheet, gunView, lookOf, pickItem, rectOf, roofOf, tierOf, type MaskOf } from '../src/v2base/spriteModel.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * NOTEBOOK §10.9 (owner 2026-12-03). Every thing on the base is a painted picture squared up on its
 * footprint: its tier, its fill, the way its gun points and its wreck are frames of one sheet. A tap
 * picks the thing whose picture is under the finger, the nearest first.
 */
const ART: Readonly<Record<string, SpriteSheet>> = SPRITES;
const item = (over: Partial<SceneItem> & { type: string }): SceneItem => ({
  id: 'a', kind: 'BUILDING', node: '', yaw: 0, level: 1, x: 20, y: 20, w: 3, h: 3, span: 3, wx: 0, wz: 0, ...over,
});

describe('v2 sprites: which frame', () => {
  it('shows a building’s tier from its level, the Command Center sooner', () => {
    expect([0, 1, 3, 4, 7, 8, 14].map((l) => tierOf('ALLOY_REFINERY', l))).toEqual([1, 1, 1, 2, 2, 3, 3]);
    expect([1, 2, 3, 5, 6, 12].map((l) => tierOf('COMMAND_CENTER', l))).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it('turns a heading into the painted directions, the right side mirrored', () => {
    // Yaw 0 points down +z, which runs to the lower left of the screen; +x to the lower right.
    const at = (yaw: number) => gunView(yaw, ['DL', 'UL']);
    expect(at(0)).toEqual({ dir: 'DL', flip: false });
    expect(at(Math.PI / 2)).toEqual({ dir: 'DL', flip: true });
    expect(at(-Math.PI / 2)).toEqual({ dir: 'UL', flip: false });
    expect(at(Math.PI)).toEqual({ dir: 'UL', flip: true });
    expect(at(Math.PI * 4 + 0.1)).toEqual({ dir: 'DL', flip: false });
    const eight = (yaw: number) => gunView(yaw, ['D', 'DL', 'L', 'UL', 'U']);
    expect(eight(Math.PI / 4)).toEqual({ dir: 'D', flip: false });
    expect(eight(-Math.PI / 4)).toEqual({ dir: 'L', flip: false });
    expect(eight((3 * Math.PI) / 4)).toEqual({ dir: 'L', flip: true });
    expect(eight((-3 * Math.PI) / 4)).toEqual({ dir: 'U', flip: false });
    expect(eight(0.05)).toEqual({ dir: 'DL', flip: false });
  });

  it('reads tier, wreck and fill', () => {
    expect(lookOf(item({ type: 'ALLOY_REFINERY', level: 5 }))).toMatchObject({ sheet: 'ALLOY_REFINERY', frame: 'T2', flip: false, scale: 1 });
    expect(lookOf(item({ type: 'ALLOY_REFINERY', level: 5, ruin: true }))).toMatchObject({ frame: 'RUIN' });
    expect(lookOf(item({ type: 'COMMAND_CENTER', level: 6, w: 4, h: 4, span: 4 }))).toMatchObject({ frame: 'T3' });
  });

  it('a thing with no painting yet has no look', () => {
    expect(lookOf(item({ type: 'NOT_A_THING' }))).toBeNull();
  });

  it('every frame any building can show exists in its sheet, and its file ships', () => {
    for (const [name, sheet] of Object.entries(ART)) {
      expect(existsSync(`public/assets/v2base/art/${name}.webp`), name).toBe(true);
      for (const [frame, [x, y]] of Object.entries(sheet.frames)) {
        expect(x + sheet.cell[0], `${name} ${frame}`).toBeLessThanOrEqual(sheet.sheet[0]);
        expect(y + sheet.cell[1], `${name} ${frame}`).toBeLessThanOrEqual(sheet.sheet[1]);
      }
      if (!isBaseItemType(name)) continue;
      const kind = name === 'ENERGY_WALL' ? 'WALL' as const : 'BUILDING' as const;
      for (const level of [0, 1, 4, 8, 20]) for (const ruin of [false, true]) for (const fill of [0, 0.5, 1]) for (const heading of [0, 1, 2, 3, 4, 5, 6]) {
        const look = lookOf(item({ type: name, kind, level, w: spanOf(name).w, h: spanOf(name).h, span: Math.max(spanOf(name).w, spanOf(name).h), ruin }), { fill, heading });
        expect(look, name).not.toBeNull();
        if (look) expect(Object.keys(ART[look.sheet]?.frames ?? {}), `${name} ${look.frame}`).toContain(look.frame);
      }
    }
  });

  it('a plated building’s painting is as wide as its footprint on screen', () => {
    for (const [name, sheet] of Object.entries(ART)) {
      if (!isBaseItemType(name)) continue;
      expect(sheet.half, name).toBe(Math.max(spanOf(name).w, spanOf(name).h) * PX_PER_HALF_TILE);
      // The plate's corners stay inside the cell, the ground centre in its middle.
      expect(sheet.foot[0], name).toBe(sheet.cell[0] / 2);
      expect(sheet.cell[0] / 2, name).toBeGreaterThanOrEqual(sheet.half * 0.95);
    }
  });
});

describe('v2 sprites: a wall post stands on its own one-tile plate (owner 2026-12-06)', () => {
  it('is drawn at the plate’s own size, whatever its strength, so a chain of posts joins into one wall base', () => {
    for (const level of [1, 4, 8, 20]) {
      expect(lookOf(item({ type: 'ENERGY_WALL', kind: 'WALL', level, w: 1, h: 1, span: 1 })), `level ${String(level)}`).toMatchObject({ sheet: 'ENERGY_WALL', scale: 1 });
    }
    expect(lookOf(item({ type: 'ENERGY_WALL', kind: 'WALL', level: 1, w: 1, h: 1, span: 1, ruin: true }))).toMatchObject({ frame: 'RUIN', scale: 1 });
  });
});

describe('v2 sprites: a mirrored painting is drawn', () => {
  // A gun facing right is its left-facing painting mirrored: the quad's corners run the other way round,
  // so a material that drops back faces would drop every right-facing gun (found 2026-12-03: Zıpkın, Tabya).
  it('draws both faces of its quad', () => {
    expect(sheetMaterial(new THREE.Texture(), ART.HARPOON, { value: 0 }).side).toBe(THREE.DoubleSide);
  });
});

describe('v2 sprites: the roof', () => {
  it('a painted thing’s roof is where its own frame ends: a wreck lower than what it was', () => {
    const cc = item({ type: 'COMMAND_CENTER', w: 4, h: 4, span: 4, level: 8 });
    expect(roofOf(cc)).toBeGreaterThan(2);
    expect(roofOf({ ...cc, ruin: true })).toBeLessThan(roofOf(cc));
    expect(roofOf(item({ type: 'NOT_PAINTED', w: 3, h: 3, span: 3 }))).toBeCloseTo(3.1);
  });
});

describe('v2 sprites: the tap', () => {
  const solid: MaskOf = () => 1;
  it('finds a tall building by its roof, above its own tiles', () => {
    const cc = item({ id: 'cc', type: 'COMMAND_CENTER', w: 4, h: 4, span: 4, wx: 0, wz: 0, x: 19, y: 19 });
    const r = rectOf(cc);
    expect(r).not.toBeNull();
    if (!r) return;
    // A ground point behind the building whose screen place is the building's roof.
    const roof = r.top - 0.2;
    const back = -roof * Math.sqrt(3) / Math.SQRT2;
    expect(pickItem([cc], back, back, solid)?.id).toBe('cc');
    expect(pickItem([cc], -9, -9, solid)).toBeNull();
  });

  it('the one in front wins; a see-through pixel lets the one behind through; bare ground falls back to the tile', () => {
    const behind = item({ id: 'behind', type: 'ALLOY_REFINERY', wx: -2, wz: -2, x: 17, y: 17 });
    const front = item({ id: 'front', type: 'COMMAND_CENTER', w: 4, h: 4, span: 4, wx: 1, wz: 1, x: 20, y: 20 });
    expect(pickItem([behind, front], -0.5, -0.5, solid)?.id).toBe('front');
    expect(pickItem([behind, front], -2, -2, (sheet) => (sheet === 'COMMAND_CENTER' ? 0 : 1))?.id).toBe('behind');
    expect(pickItem([behind, front], 0, 0, () => 0)?.id).toBe('front');
    expect(pickItem([behind, front], 15, 15, () => 0)).toBeNull();
  });

  it('flipped things are tested mirrored', () => {
    const seen: [number, number][] = [];
    const gun = item({ id: 'g', type: 'ALLOY_REFINERY' });
    pickItem([gun], 0.5, -0.5, (_s, _f, u, v) => { seen.push([u, v]); return 1; });
    expect(seen[0]?.[0]).toBeGreaterThan(0.5);
  });
});

describe('v2 sprites: the scene', () => {
  it('items carry no 3D model: their type, level and place are enough', () => {
    const [wall] = sceneItems([{ id: 'w', kind: 'WALL', type: 'ENERGY_WALL', level: 1, x: 5, y: 5 }]);
    expect(wall).toMatchObject({ type: 'ENERGY_WALL', w: 1, h: 1, wx: -15.5, wz: -15.5 });
  });
});

describe('v2 sprites: what a picture shows of its work (owner 2026-12-03: every state readable)', () => {
  const T0 = Date.UTC(2026, 11, 3);
  const doc = settleDoc(withStarterCollectors(starterBase(T0)), T0);
  const of = (d: BaseDoc, id: string) => spriteLive(d, machinesOf(d, T0), T0).get(id);
  it('a running collector’s lit parts breathe; a full one’s go dark; one being raised is dark', () => {
    expect(of(doc, 'ref1')).toMatchObject({ mode: 'on' });
    const most = levelsOf('ALLOY_REFINERY')[0]!.collectorMax!;
    const full: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.id === 'ref1' ? { ...b, stockUnits: most * 3_600_000 } : b)) } };
    expect(of(full, 'ref1')).toMatchObject({ mode: 'off' });
    const raised: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.id === 'ref1' ? { ...b, upgradeEndsAt: T0 + 60_000 } : b)) } };
    expect(of(raised, 'ref1')).toMatchObject({ mode: 'off' });
  });

  it('a yard or lab with nothing to do and a collector stopped for want of a collect go dark too; a working one lights (owner 2026-12-15)', () => {
    const more: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'ry', type: 'REPAIR_YARD', level: 1 }, { id: 'sy', type: 'SHIPYARD', level: 1 }] } };
    expect(of(more, 'ry')).toMatchObject({ mode: 'off' });
    expect(of(more, 'sy')).toMatchObject({ mode: 'off' });
    expect(of({ ...more, repair: { endsAt: T0 + 5000, ships: [] } }, 'ry')).toMatchObject({ mode: 'on' });
    const lapsed = settleDoc(withStarterCollectors(starterBase(T0)), T0 + 25 * 3_600_000);
    const later = (d: BaseDoc, id: string) => spriteLive(d, machinesOf(d, T0 + 25 * 3_600_000), T0 + 25 * 3_600_000).get(id);
    expect(machinesOf(lapsed, T0 + 25 * 3_600_000).find((m) => m.id === 'ref1')?.state).toMatch(/STOPPED|FULL/);
    expect(later(lapsed, 'ref1')).toMatchObject({ mode: 'off' });
  });

  it('a storage shows how full its resource is', () => {
    const cap = storageCapacity(doc.econ).ALLOY;
    const at = (amount: number): number | undefined => {
      const d: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'st', type: 'ALLOY_STORAGE', level: 0 }], resources: { ...doc.econ.resources, ALLOY: amount } } };
      return of(d, 'st')?.fill;
    };
    expect(at(0)).toBe(0);
    expect(at(cap / 2)).toBeCloseTo(0.5, 2);
    expect(at(cap)).toBe(1);
  });

  it('a new building is a site: its foundation for the first half of the build, its frame after', () => {
    const seconds = levelsOf('ALLOY_STORAGE')[0]!.seconds;
    const site = (left: number) => {
      const d: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'new', type: 'ALLOY_STORAGE', level: 0, upgradeEndsAt: T0 + left }] } };
      return of(d, 'new')?.site;
    };
    expect(site(seconds * 1000)).toBe('START');
    expect(site(seconds * 600)).toBe('START');
    expect(site(seconds * 400)).toBe('FRAME');
    expect(site(1000)).toBe('FRAME');
    const raised: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.id === 'ref1' ? { ...b, upgradeEndsAt: T0 + 60_000 } : b)) } };
    expect(of(raised, 'ref1')?.site).toBeUndefined();
  });

  it('draws each painted thing from its own sheet, a site from the site sheet', () => {
    const a = item({ id: 'a', type: 'ALLOY_REFINERY' });
    const b = item({ id: 'b', type: 'ALLOY_REFINERY', level: 0 });
    const none = item({ id: 'n', type: 'NOT_A_THING' });
    const plain = bySheet([a, b, none], new Map());
    expect([...plain.keys()]).toEqual(['ALLOY_REFINERY']);
    expect(plain.get('ALLOY_REFINERY')?.map((i) => i.id)).toEqual(['a', 'b']);
    const building = bySheet([a, b], new Map([['b', { site: 'FRAME' as const }]]));
    expect(building.get('ALLOY_REFINERY')?.map((i) => i.id)).toEqual(Object.hasOwn(ART, 'SITE') ? ['a'] : ['a', 'b']);
    if (Object.hasOwn(ART, 'SITE')) expect(building.get('SITE')?.map((i) => i.id)).toEqual(['b']);
  });

  it.runIf(Object.hasOwn(ART, 'SITE'))('a site wears the painted site squared to its footprint', () => {
    expect(lookOf(item({ type: 'ALLOY_STORAGE', level: 0, w: 3, h: 3, span: 3 }), { site: 'FRAME' })).toMatchObject({ sheet: 'SITE', frame: 'FRAME', scale: 1 });
    expect(lookOf(item({ type: 'COMMAND_CENTER', level: 0, w: 4, h: 4, span: 4 }), { site: 'START' })).toMatchObject({ sheet: 'SITE', frame: 'START', scale: 4 / 3 });
  });

  it('as many docks stand empty as drones are out working', () => {
    const docks = doc.econ.buildings.filter((b) => b.type === 'BUILDER_DOCK').map((b) => b.id);
    const away = (d: BaseDoc) => docks.filter((id) => of(d, id)?.away === true).length;
    expect(away(doc)).toBe(0);
    const busy: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.id === 'ref1' ? { ...b, upgradeEndsAt: T0 + 60_000 } : b)) } };
    expect(away(busy)).toBe(Math.min(1, docks.length));
  });
});

describe('v2 item pictures (shop, cards, lists)', () => {
  /** Owner 2026-12-24: the upgrade sheet still showed the old paintings of what a level needs and opens. */
  it('every building and trap a base can stand is pictured as its 3D model, and the picture is on disk', () => {
    for (const type of Object.keys({ ...COC_BUILDINGS, ...COC_TRAPS, ...ASTERA_BUILDINGS })) {
      expect(itemArt(type)).toBe(`/assets/v2base/icons/model/${type}.webp`);
      expect(existsSync(resolve(import.meta.dirname, '../public', itemArt(type).slice(1))), type).toBe(true);
    }
  });
});

describe('a refinery’s smoke', () => {
  const refinery = (level: number) => sceneItems([{ id: 'r', kind: 'BUILDING', type: 'ALLOY_REFINERY', level, x: 10, y: 10 }])[0]!;
  it('leaves each painted chimney’s mouth: to the right of the furnace, under the roof’s top (owner 2026-12-03, 1.3)', () => {
    for (const [level, count] of [[1, 1], [5, 2], [9, 3]] as const) {
      const item = refinery(level);
      const mouths = chimneysOf(item);
      expect(mouths).toHaveLength(count);
      for (const [x, y, z] of mouths) {
        expect(x).toBeGreaterThan(item.wx);
        expect(z).toBeLessThan(item.wz);
        expect(y).toBeGreaterThan(roofOf(item) * 0.6);
        expect(y).toBeLessThanOrEqual(roofOf(item));
      }
    }
  });
  it('a building without a painted chimney has none', () => {
    expect(chimneysOf(sceneItems([{ id: 'c', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 1, x: 10, y: 10 }])[0]!)).toEqual([]);
  });
});
