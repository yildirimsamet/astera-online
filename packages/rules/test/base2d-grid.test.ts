import { describe, expect, it } from 'vitest';
import { GRID, canDeployAt, canLeave, canTurn, deployMask, gateLimit, isBaseItemType, limitAt, spanOf, validateLayout, type PlacedItem } from '../src/base2d/grid.js';
import { COC_COUNTS_PER_KM } from '../src/base2d/cocData.generated.js';

/**
 * v2 STEP 1.3 (plan §3.1, §10.4). The 42×42 field: a 36×36 build area inside a 3-tile deploy strip.
 * Nothing overlaps or leaves the build area, a Command Center level allows only so many of each
 * thing, and the attacker may not drop a ship within one tile of a building or a wall.
 */
const cc = (x = 19, y = 19): PlacedItem => ({ id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x, y });

describe('base2d grid', () => {
  it('has a 42-tile field with a 3-tile strip, so building runs over tiles 3..38', () => {
    expect(GRID).toEqual({ size: 42, strip: 3, buildMin: 3, buildMax: 38 });
  });

  it('takes square footprints from the CoC data and the plan', () => {
    expect(spanOf('COMMAND_CENTER')).toEqual({ w: 4, h: 4 });
    expect(spanOf('BASTION')).toEqual({ w: 3, h: 3 });
    expect(spanOf('BUILDER_DOCK')).toEqual({ w: 2, h: 2 });
    expect(spanOf('ENERGY_WALL')).toEqual({ w: 1, h: 1 });
    expect(spanOf('PLASMA_MINE')).toEqual({ w: 1, h: 1 });
    expect(spanOf('EMP_TRAP')).toEqual({ w: 2, h: 2 });
    expect(spanOf('REPAIR_YARD')).toEqual({ w: 3, h: 3 });
  });

  // Owner 2026-12-11: "Dikdörtgen yerleşim (2x1, 3x2, 4x2, 4x3… vs.) istiyorum", "Fleet hangar … dikdörtgen kalabilir. Pist gibi".
  it('a rectangular building runs its long side along x and turns a quarter; a square one does not turn', () => {
    expect(spanOf('FLEET_HANGAR')).toEqual({ w: 4, h: 3 });
    expect(spanOf('FLEET_HANGAR', true)).toEqual({ w: 3, h: 4 });
    expect(canTurn('FLEET_HANGAR')).toBe(true);
    expect(spanOf('BASTION', true)).toEqual({ w: 3, h: 3 });
    for (const t of ['COMMAND_CENTER', 'BASTION', 'ENERGY_WALL', 'PLASMA_MINE'] as const) expect(canTurn(t)).toBe(false);
  });

  it('checks a rectangle’s own tiles for overlap and bounds, turned or not', () => {
    const fh = (x: number, y: number, turned?: true): PlacedItem => ({ id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', x, y, ...(turned ? { turned } : {}) });
    const mine: PlacedItem = { id: 't1', kind: 'TRAP', type: 'PLASMA_MINE', x: 10, y: 13 };
    expect(validateLayout([cc(), fh(10, 10), mine], 3)).toEqual({ ok: true });
    expect(validateLayout([cc(), fh(10, 10, true), mine], 3)).toEqual({ ok: false, errors: [{ code: 'OVERLAP', id: 't1', with: 'fh' }] });
    const side: PlacedItem = { id: 't2', kind: 'TRAP', type: 'PLASMA_MINE', x: 13, y: 10 };
    expect(validateLayout([cc(), fh(10, 10, true), side], 3)).toEqual({ ok: true });
    expect(validateLayout([cc(), fh(35, 36)], 3)).toEqual({ ok: true });
    expect(validateLayout([cc(), fh(35, 36, true)], 3)).toEqual({ ok: false, errors: [{ code: 'OUT_OF_BOUNDS', id: 'fh' }] });
    expect(validateLayout([cc(), fh(36, 35, true)], 3)).toEqual({ ok: true });
  });

  it('tells a known building, wall or trap type from any other string (for parsing what the wire brings)', () => {
    for (const t of ['COMMAND_CENTER', 'ENERGY_WALL', 'PLASMA_MINE', 'REPAIR_YARD']) expect(isBaseItemType(t)).toBe(true);
    for (const t of ['', 'DEBRIS', 'command_center', 'toString', '__proto__']) expect(isBaseItemType(t)).toBe(false);
  });

  it('accepts a legal layout', () => {
    const layout: PlacedItem[] = [cc(), { id: 'c1', kind: 'BUILDING', type: 'BASTION', x: 3, y: 3 },
      { id: 'w1', kind: 'WALL', type: 'ENERGY_WALL', x: 23, y: 19 }, { id: 't1', kind: 'TRAP', type: 'PLASMA_MINE', x: 10, y: 10 }];
    expect(validateLayout(layout, 3)).toEqual({ ok: true });
  });

  it('refuses anything outside the build area or off the whole-tile grid', () => {
    for (const [x, y] of [[2, 10], [10, 2], [37, 10], [10, 37], [3.5, 10]] as const) {
      const r = validateLayout([cc(), { id: 'c1', kind: 'BUILDING', type: 'BASTION', x, y }], 1);
      expect(r.ok, `${String(x)},${String(y)}`).toBe(false);
      if (!r.ok) expect(r.errors[0]).toMatchObject({ code: 'OUT_OF_BOUNDS', id: 'c1' });
    }
    expect(validateLayout([cc(35, 35)], 1)).toEqual({ ok: true });   // 35..38: the last tiles of the build area
    expect(validateLayout([cc(), { id: 'c1', kind: 'BUILDING', type: 'BASTION', x: 36, y: 36 }], 1)).toEqual({ ok: true });
    expect(validateLayout([cc(36, 36)], 1).ok).toBe(false);
  });

  it('refuses overlaps between any two things, traps and walls included', () => {
    const r = validateLayout([cc(), { id: 'w1', kind: 'WALL', type: 'ENERGY_WALL', x: 22, y: 22 },
      { id: 't1', kind: 'TRAP', type: 'PLASMA_MINE', x: 22, y: 22 }], 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.code)).toEqual(['OVERLAP', 'OVERLAP']);
  });

  it('refuses more of a type than the Command Center level allows, and a type it has not unlocked', () => {
    const cannons = (n: number): PlacedItem[] => Array.from({ length: n }, (_, i) => ({ id: `c${String(i)}`, kind: 'BUILDING', type: 'BASTION', x: 3 + i * 3, y: 3 }));
    expect(validateLayout([cc(), ...cannons(2)], 2)).toEqual({ ok: true });
    const r = validateLayout([cc(), ...cannons(3)], 2);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual([{ code: 'OVER_LIMIT', id: 'c2', type: 'BASTION', limit: 2 }]);
    const mortar = validateLayout([cc(), { id: 'm', kind: 'BUILDING', type: 'MORTAR', x: 3, y: 3 }], 2);
    expect(mortar.ok).toBe(false);
    expect(validateLayout([{ id: 'c0', kind: 'BUILDING', type: 'BASTION', x: 3, y: 3 }], 1)).toMatchObject({ ok: false, errors: [{ code: 'NO_COMMAND_CENTER' }] });
  });

  it('marks one tile around buildings and walls as no-deploy, but not around traps or obstacles', () => {
    const mask = deployMask([cc(19, 19), { id: 'w1', kind: 'WALL', type: 'ENERGY_WALL', x: 5, y: 5 },
      { id: 't1', kind: 'TRAP', type: 'PLASMA_MINE', x: 30, y: 30 }, { id: 'o1', kind: 'OBSTACLE', type: 'DEBRIS', x: 10, y: 30, size: 2 }]);
    expect(canDeployAt(mask, 18.5, 18.5)).toBe(false);   // the ring around the 4×4 at 19..22
    expect(canDeployAt(mask, 23.9, 20)).toBe(false);
    expect(canDeployAt(mask, 24.0, 20)).toBe(true);
    expect(canDeployAt(mask, 20, 20)).toBe(false);       // on the building itself
    expect(canDeployAt(mask, 4, 4)).toBe(false);         // ring around the wall
    expect(canDeployAt(mask, 30.5, 30.5)).toBe(true);    // a hidden trap gives nothing away
    expect(canDeployAt(mask, 10.5, 30.5)).toBe(true);    // nor does an obstacle
    expect(canDeployAt(mask, 0, 0)).toBe(true);
    expect(canDeployAt(mask, -0.1, 5)).toBe(false);      // off the field
    expect(canDeployAt(mask, 42, 5)).toBe(false);
  });

  it('marks the ring round a rectangle by its own sides', () => {
    const mask = deployMask([{ id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', x: 10, y: 10 }]);
    expect(canDeployAt(mask, 14.5, 13.5)).toBe(false);   // the corner of its ring
    expect(canDeployAt(mask, 15.5, 10.5)).toBe(true);
    expect(canDeployAt(mask, 10.5, 14.5)).toBe(true);
    const turned = deployMask([{ id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', x: 10, y: 10, turned: true }]);
    expect(canDeployAt(turned, 10.5, 14.5)).toBe(false);
    expect(canDeployAt(turned, 14.5, 10.5)).toBe(true);
  });

  it('lets a ring reach into the deploy strip, and leaves a 2×2 gap inside a walled base open', () => {
    const edge = deployMask([{ id: 'c', kind: 'BUILDING', type: 'BASTION', x: 3, y: 3 }]);
    expect(canDeployAt(edge, 2.5, 4)).toBe(false);
    expect(canDeployAt(edge, 1.5, 4)).toBe(true);
    // Cannons on 3..5 and 11..13: their rings end at 6 and start at 10, so 7..9 stays open.
    const gap = deployMask([{ id: 'a', kind: 'BUILDING', type: 'BASTION', x: 3, y: 10 }, { id: 'b', kind: 'BUILDING', type: 'BASTION', x: 11, y: 10 }]);
    expect(canDeployAt(gap, 8, 11)).toBe(true);
    expect(canDeployAt(gap, 6.5, 11)).toBe(false);
  });

  it('allows 0 gates at KM 1 and 2 per further unlocked wall level from KM 2', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((km) => gateLimit(km))).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
  });

  it('checks whether a hangar can reach the field edge (0,0) through gates or gaps (canLeave)', () => {
    const ring = (opts?: { gate?: [number, number]; gap?: [number, number] }): PlacedItem[] => {
      const out: PlacedItem[] = [cc(4, 4), { id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', x: 18, y: 18 }];
      for (let i = 16; i <= 23; i++) {
        for (const [x, y] of [[i, 16], [i, 23], ...(i > 16 && i < 23 ? [[16, i], [23, i]] as const : [])] as const) {
          if (opts?.gap?.[0] === x && opts.gap[1] === y) continue;
          const gate = opts?.gate?.[0] === x && opts.gate[1] === y;
          out.push({ id: `w${String(x)}_${String(y)}`, kind: 'WALL', type: 'ENERGY_WALL', x, y, ...(gate ? { gate: true as const } : {}) });
        }
      }
      return out;
    };
    expect(canLeave(ring(), 'fh')).toBe(false);
    expect(canLeave(ring({ gate: [20, 16] }), 'fh')).toBe(true);
    expect(canLeave(ring({ gap: [20, 23] }), 'fh')).toBe(true);
  });

  it('starts a hangar’s ships from all of its own tiles, turned or not (canLeave)', () => {
    // A box of walls round tiles 10..13 × 10..13, its bottom row 13 walled too, one gap under it at (11, 14).
    const box = (turned: boolean): PlacedItem[] => {
      const out: PlacedItem[] = [cc(30, 30), { id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', x: 10, y: 10, ...(turned ? { turned: true as const } : {}) }];
      const wall = (x: number, y: number) => out.push({ id: `w${String(x)}_${String(y)}`, kind: 'WALL', type: 'ENERGY_WALL', x, y });
      for (let i = 9; i <= 14; i++) { wall(i, 9); wall(9, i); wall(14, i); if (i !== 11) wall(i, 14); }
      for (let x = 10; x <= 13; x++) wall(x, 13);
      return out;
    };
    expect(canLeave(box(false), 'fh')).toBe(false);   // 4×3: rows 10..12, walled in
    expect(canLeave(box(true), 'fh')).toBe(true);     // 3×4: its row 13 sits over the gap
  });
});

/**
 * MORE WALL THAN CLASH OF CLANS (owner 2026-12-04, L9): "Sur miktarımızı CoC'dekinden birazcık daha fazla yapalım.
 * Saçma ara sayılar olmasın. Kabaca %25-%50 arası daha fazla." Each Command Center level allows a round number of
 * wall pieces, a quarter to a half more than CoC's Town Hall of the same level.
 */
describe('wall pieces per Command Center level', () => {
  it('a quarter to a half more than CoC, in round numbers, and none before walls unlock', () => {
    expect(limitAt('ENERGY_WALL', 1)).toBe(0);
    for (let km = 2; km <= 10; km++) {
      const coc = COC_COUNTS_PER_KM[km]?.ENERGY_WALL ?? 0;
      const ours = limitAt('ENERGY_WALL', km);
      expect(ours, `KM ${String(km)}`).toBeGreaterThanOrEqual(coc * 1.25);
      expect(ours, `KM ${String(km)}`).toBeLessThanOrEqual(coc * 1.5);
      expect(ours % 5, `KM ${String(km)}`).toBe(0);
      expect(ours, `KM ${String(km)} grows`).toBeGreaterThan(limitAt('ENERGY_WALL', km - 1));
    }
  });
});
