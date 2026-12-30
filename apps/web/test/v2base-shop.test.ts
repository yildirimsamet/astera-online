import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { V2_WALLS_ENABLED, applyCommand, layoutOf, limitAt, settleDoc, starterBase, validateLayout, commandCenterLevel, spanOf, type BaseDoc, type PlacedItem } from '@astera/rules/base2d';
import { SHOP_TABS, shelfOf, fitsAt, freeSpot, clampOrigin, ghostItem, hasSpot, nextWallSpot, shopEntries } from '../src/v2base/shopModel.js';

/**
 * v2 STEP 4.4c (notebook §10.7). The shop lists what the Command Center allows: how many are up
 * of how many, the first level's price and time, and for a thing not yet allowed the Command
 * Center level that brings it (CoC). Choosing one finds it a free spot near the centre; the
 * ghost then fits or not by the same layout rule the server checks.
 */
const T0 = Date.UTC(2026, 11, 2);
const base = (): BaseDoc => settleDoc(starterBase(T0), T0);

describe('v2 shop', () => {
  it('sorts every building and trap into exactly one tab', () => {
    const all = Object.values(SHOP_TABS).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain('ALLOY_STORAGE');
    expect(all).toContain('PLASMA_MINE');
    expect(all).not.toContain('COMMAND_CENTER');
  });

  it('sells the Launch Pad with the army: no raid flies without its cargo rocket (owner 2026-12-04, L10)', () => {
    expect(SHOP_TABS.ARMY).toContain('LAUNCH_PAD');
    expect(shopEntries(base(), 'ARMY').find((e) => e.type === 'LAUNCH_PAD')).toMatchObject({ built: 0, limit: 1, unlockKm: null });
  });

  it('counts what stands against the limit, and prices the first level', () => {
    const storage = shopEntries(base(), 'RESOURCES').find((e) => e.type === 'ALLOY_STORAGE');
    expect(storage).toMatchObject({ built: 0, limit: limitAt('ALLOY_STORAGE', 1), unlockKm: null });
    expect(storage?.cost).toBeGreaterThan(0);
    const refinery = shopEntries(base(), 'RESOURCES').find((e) => e.type === 'ALLOY_REFINERY');
    expect(refinery?.built).toBe(0);
    const dock = shopEntries(base(), 'RESOURCES').find((e) => e.type === 'BUILDER_DOCK');
    expect(dock?.built).toBe(1);
  });

  it('names the Command Center level that unlocks a locked thing', () => {
    const mortar = shopEntries(base(), 'DEFENSE').find((e) => e.type === 'MORTAR');
    expect(mortar?.limit).toBe(0);
    expect(mortar?.unlockKm).toBe(3);
  });

  it('prices the first guns in alloy, traps in crystal (G6; owner 2026-12-22)', () => {
    const bastion = shopEntries(base(), 'DEFENSE').find((e) => e.type === 'BASTION');
    const mine = shopEntries(base(), 'TRAPS').find((e) => e.type === 'PLASMA_MINE');
    expect(bastion?.resource).toBe('ALLOY');
    expect(mine?.resource).toBe('CRYSTAL');
  });

  it('prices the next builder drone dock in gems', () => {
    const dock = shopEntries(base(), 'RESOURCES').find((e) => e.type === 'BUILDER_DOCK');
    expect(dock).toMatchObject({ built: 1, resource: 'GEMS', cost: 250 });
  });

  it('finds a legal free spot near the centre, and checks a ghost with the layout rule', () => {
    const doc = base();
    const spot = freeSpot(doc, 'ALLOY_STORAGE');
    expect(spot).not.toBeNull();
    if (!spot) return;
    expect(fitsAt(doc, 'ALLOY_STORAGE', spot.x, spot.y)).toBe(true);
    expect(fitsAt(doc, 'ALLOY_STORAGE', 19, 19)).toBe(false);
    const item: PlacedItem = { id: 'x', kind: 'BUILDING', type: 'ALLOY_STORAGE', x: spot.x, y: spot.y };
    expect(validateLayout([...layoutOf(doc), item], commandCenterLevel(doc.econ)).ok).toBe(true);
    expect(Math.hypot(spot.x + spanOf('ALLOY_STORAGE').w / 2 - 21, spot.y + spanOf('ALLOY_STORAGE').h / 2 - 21)).toBeLessThan(10);
    expect(applyCommand(doc, { kind: 'PLACE', type: 'ALLOY_STORAGE', ...spot }, T0).ok).toBe(true);
  });

  it('knows whether a new building fits anywhere: on an open field, and not on one full of scrap', () => {
    const doc = base();
    expect(hasSpot(doc, 'ALLOY_STORAGE')).toBe(true);
    const full: BaseDoc = { ...doc, obstacles: Array.from({ length: 21 * 21 }, (_, i) => ({ id: `f${String(i)}`, type: 'DEBRIS', x: 1 + 2 * (i % 21), y: 1 + 2 * Math.floor(i / 21), size: 1 })) };
    expect(hasSpot(full, 'ALLOY_STORAGE')).toBe(false);
    expect(freeSpot(full, 'ALLOY_STORAGE')).toBeNull();
  });

  it('a moved thing does not collide with itself', () => {
    expect(fitsAt(base(), 'ALLOY_REFINERY', 25, 16, 'ref1')).toBe(true);
  });

  it('centres a dragged ghost on the finger, kept inside the build area', () => {
    expect(clampOrigin(20, 20, 3)).toEqual({ x: 20, y: 20 });
    expect(clampOrigin(-4, 60, 3)).toEqual({ x: 3, y: 36 });
    expect(clampOrigin(60, 1, 1)).toEqual({ x: 38, y: 3 });
    expect(clampOrigin(60, 60, 4, 3)).toEqual({ x: 35, y: 36 });
  });

  // Owner 2026-12-11, "Dikdörtgen yerleşim … istiyorum": a new rectangle is shown, fitted and checked turned or not.
  it('a new rectangle is drawn, fitted and checked turned or not', () => {
    expect(ghostItem('FLEET_HANGAR', 1, 10, 10)).toMatchObject({ w: 4, h: 3, yaw: 0 });
    expect(ghostItem('FLEET_HANGAR', 1, 10, 10, true)).toMatchObject({ w: 3, h: 4, yaw: Math.PI / 2 });
    expect(fitsAt(base(), 'FLEET_HANGAR', 12, 36)).toBe(true);                   // 4 × 3: rows 36..38
    expect(fitsAt(base(), 'FLEET_HANGAR', 12, 36, undefined, true)).toBe(false);  // 3 × 4: row 39 is off the land
    const spot = freeSpot(base(), 'FLEET_HANGAR', true);
    expect(spot && fitsAt(base(), 'FLEET_HANGAR', spot.x, spot.y, undefined, true)).toBe(true);
  });
});

// Walls are hidden for the first release (owner 2026-12-17): the chain is kept, and tested again once they are back.
describe.runIf(V2_WALLS_ENABLED)('v2 wall chain (CoC)', () => {
  /** Command Center 2 (walls open), rich, with walls placed at the given tiles. */
  function walled(tiles: readonly [number, number][]): BaseDoc {
    const d = base();
    let doc: BaseDoc = { ...d, econ: { ...d.econ, resources: { ALLOY: 1e6, CRYSTAL: 1e6, DEUTERIUM: 0 },
      buildings: d.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b)) } };
    for (const [x, y] of tiles) {
      const r = applyCommand(doc, { kind: 'PLACE', type: 'ENERGY_WALL', x, y }, T0);
      if (!r.ok) throw new Error(r.code);
      doc = r.doc;
    }
    return doc;
  }

  it('offers the next wall on in the direction the last two went', () => {
    expect(nextWallSpot(walled([[9, 10], [10, 10]]), { x: 10, y: 10 }, { x: 9, y: 10 })).toEqual({ x: 11, y: 10 });
    expect(nextWallSpot(walled([[10, 9], [10, 10]]), { x: 10, y: 10 }, { x: 10, y: 9 })).toEqual({ x: 10, y: 11 });
  });

  it('turns to a free side when the way on is taken, and starts east after a first wall', () => {
    expect(nextWallSpot(walled([[10, 10]]), { x: 10, y: 10 })).toEqual({ x: 11, y: 10 });
    expect(nextWallSpot(walled([[9, 10], [10, 10], [11, 10]]), { x: 10, y: 10 }, { x: 9, y: 10 })).toEqual({ x: 10, y: 11 });
  });

  it('stops when no more walls are allowed', () => {
    const tiles = Array.from({ length: limitAt('ENERGY_WALL', 2) }, (_, i): [number, number] => [4 + i, 10]);
    expect(nextWallSpot(walled(tiles), { x: 4 + tiles.length - 1, y: 10 }, { x: 4 + tiles.length - 2, y: 10 })).toBeNull();
  });
});


describe('v2 shop pictures (owner 2026-12-16: the build menu showed old paintings, not the models the base stands)', () => {
  it('shows every thing it sells as a photograph of its own 3D model', () => {
    for (const tab of Object.keys(SHOP_TABS) as (keyof typeof SHOP_TABS)[]) {
      for (const entry of shopEntries(base(), tab)) {
        expect(entry.art).toBe(`/assets/v2base/icons/model/${entry.type}.webp`);
        expect(existsSync(resolve('public', `.${entry.art}`)), entry.type).toBe(true);
      }
    }
  });
});

describe('the shelf a building is sold on (owner 2026-12-15: a missing building opens the shop at it)', () => {
  it('names the shelf that sells it', () => {
    expect(shelfOf('ALLOY_STORAGE')).toBe('RESOURCES');
    expect(shelfOf('BASTION')).toBe('DEFENSE');
    expect(shelfOf('SHIPYARD')).toBe('ARMY');
    expect(shelfOf('PLASMA_MINE')).toBe('TRAPS');
  });
});
