import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GRID } from '@astera/rules/base2d';
import { scoutSession } from '../src/v2base/liveRaid.js';
import {
  DESCENT_S, DROP_H, IGNITION_S, ROCKET_H, SCALE, SKIRT_H,
  buildRocket, descentAt, iconAt, liftoffAt, lootGrowth, rocketBlock, rocketSpot, setLegs,
} from '../src/v2base/rocket.js';
import { rocketMotes } from '../src/v2base/siegeFx.js';

/**
 * THE CARGO ROCKET IN THE RAID (owner 2026-12-04 L10 / C4, 2026-12-05): where it lands, how it falls and climbs, which
 * hit sends an icon into it, what it is built of. Client visuals only.
 */
const inStrip = (v: number): boolean => v >= 1.5 - 1e-9 && v <= GRID.size - 1.5 + 1e-9;

describe('where the rocket lands', () => {
  it('stands in the middle of the nearest edge strip', () => {
    expect(rocketSpot({ x: 2, y: 20 })).toEqual({ x: 1.5, y: 20 });
    expect(rocketSpot({ x: 41, y: 10 })).toEqual({ x: 40.5, y: 10 });
    expect(rocketSpot({ x: 20, y: 0.5 })).toEqual({ x: 20, y: 1.5 });
    expect(rocketSpot({ x: 12, y: 41.5 })).toEqual({ x: 12, y: 40.5 });
  });

  it('a corner drop keeps the other axis inside 4..38, and a far one is clamped', () => {
    const c = rocketSpot({ x: 1, y: 1 });
    expect(c.x === 1.5 || c.y === 1.5).toBe(true);
    for (const v of [c.x === 1.5 ? c.y : c.x]) { expect(v).toBeGreaterThanOrEqual(4); expect(v).toBeLessThanOrEqual(38); }
    expect(rocketSpot({ x: 0.5, y: 40 })).toEqual({ x: 1.5, y: 38 });
  });

  it('is always in the outer strip, never inside the build box', () => {
    for (let x = 0.5; x < 42; x += 1.7) {
      for (let y = 0.5; y < 42; y += 1.9) {
        const s = rocketSpot({ x, y });
        expect(inStrip(s.x) && inStrip(s.y), `${String(x)},${String(y)}`).toBe(true);
        expect(s.x >= 3 && s.x <= 39 && s.y >= 3 && s.y <= 39, `${String(x)},${String(y)} in box`).toBe(false);
      }
    }
  });
});

describe('the descent', () => {
  it('falls from DROP_H to the ground and never rises', () => {
    expect(descentAt(0).h).toBe(DROP_H);
    expect(descentAt(DESCENT_S).h).toBe(0);
    let last = Infinity;
    for (let t = 0; t <= DESCENT_S + 1; t += 0.05) { const h = descentAt(t).h; expect(h).toBeLessThanOrEqual(last + 1e-12); last = h; }
  });

  it('burns for the last second and a bit, opens its legs before touchdown, lands at DESCENT_S', () => {
    expect(descentAt(0.5).burn).toBe(false);
    expect(descentAt(DESCENT_S - 0.3).burn).toBe(true);
    expect(descentAt(DESCENT_S - 0.8).legs).toBe(0);
    expect(descentAt(DESCENT_S - 0.15).legs).toBeCloseTo(1, 0);
    expect(descentAt(DESCENT_S - 0.001).landed).toBe(false);
    expect(descentAt(DESCENT_S).landed).toBe(true);
  });

  it('past the landing everything holds', () => {
    const a = descentAt(DESCENT_S + 5);
    expect(a).toMatchObject({ h: 0, legs: 1, burn: false, landed: true });
  });
});

describe('the liftoff', () => {
  it('lights the engine on the ground, then climbs faster and faster', () => {
    expect(liftoffAt(0.3)).toMatchObject({ h: 0, burn: true, legs: 1 });
    expect(liftoffAt(1).h).toBeGreaterThan(0);
    let last = 0;
    for (let t = IGNITION_S + 0.05; t < IGNITION_S + 3; t += 0.05) { const h = liftoffAt(t).h; expect(h).toBeGreaterThan(last); last = h; }
  });

  it('folds its legs after ignition and is gone once high enough', () => {
    expect(liftoffAt(IGNITION_S + 0.6).legs).toBe(0);
    expect(liftoffAt(1).gone).toBe(false);
    expect(liftoffAt(IGNITION_S + 4).gone).toBe(true);
  });
});

describe('the loot icons', () => {
  it('fly from the building to the rocket with an arc', () => {
    const from = { x: 10, y: 12, h: 1.2 }, to = { x: 1.5, y: 20, h: 3 };
    const a = iconAt(from, to, 0), b = iconAt(from, to, 1), mid = iconAt(from, to, 0.5);
    for (const k of ['x', 'y', 'h'] as const) { expect(a[k]).toBeCloseTo(from[k], 9); expect(b[k]).toBeCloseTo(to[k], 9); }
    expect(mid.h).toBeGreaterThan(Math.max(from.h, to.h));
  });

  it('are sent for what grew, never for what shrank or stood still', () => {
    expect(lootGrowth({ a: { ALLOY: 5 } }, { a: { ALLOY: 5 } })).toEqual([]);
    expect(lootGrowth({ a: { ALLOY: 5 } }, { a: { ALLOY: 9 } })).toEqual([{ id: 'a', resource: 'ALLOY' }]);
    expect(lootGrowth({}, { b: { CRYSTAL: 1 } })).toEqual([{ id: 'b', resource: 'CRYSTAL' }]);
    expect(lootGrowth({ a: { ALLOY: 9 } }, { a: { ALLOY: 4 } })).toEqual([]);
    expect(lootGrowth({ a: { ALLOY: 1, CRYSTAL: 1 } }, { a: { ALLOY: 1, CRYSTAL: 2 } })).toEqual([{ id: 'a', resource: 'CRYSTAL' }]);
  });
});

describe('the crowd block', () => {
  it('is none before the first drop, then a square centred on the landing spot, as big as the rocket stands', () => {
    const live = scoutSession({ raidId: 'r', layout: [], fleet: [] });
    expect(rocketBlock(live)).toBeNull();
    live.drops.push({ tick: 4, ship: 'SWARM', x: 2, y: 20 });
    const spot = rocketSpot({ x: 2, y: 20 });
    const block = rocketBlock(live)!;
    expect(block.size).toBeCloseTo(2 * SCALE, 9);
    expect(block.x + block.size / 2).toBeCloseTo(spot.x, 9);
    expect(block.y + block.size / 2).toBeCloseTo(spot.y, 9);
  });
});

describe('what it is built of', () => {
  const lowest = (o: THREE.Object3D): number => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o).min.y; };

  it('stands ROCKET_H tall with four legs stowed along the body', () => {
    const r = buildRocket();
    setLegs(r, 0);
    r.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(r.root);
    expect(box.max.y - box.min.y).toBeGreaterThan(ROCKET_H - 0.2);
    expect(box.max.y - box.min.y).toBeLessThan(ROCKET_H + 0.2);
    expect(r.legs).toHaveLength(4);
    for (const leg of r.legs) expect(lowest(leg)).toBeGreaterThanOrEqual(SKIRT_H - 1e-6);
  });

  it('deployed legs put their feet on the ground; the engine bells hang under the skirt', () => {
    const r = buildRocket();
    setLegs(r, 1);
    for (const leg of r.legs) expect(Math.abs(lowest(leg))).toBeLessThan(0.05);
    r.body.computeBoundingBox();
    expect(Math.abs(r.body.boundingBox!.min.y - (SKIRT_H - 0.22))).toBeLessThan(0.05);
  });

  it('has a flame that is not part of the hull, and the hull has three material groups', () => {
    const r = buildRocket();
    expect(r.root.getObjectById(r.flame.id)).toBeUndefined();
    expect(new Set(r.body.groups.map((g) => g.materialIndex))).toEqual(new Set([0, 1, 2]));
  });
});

describe('the dust and smoke', () => {
  it('a touchdown blasts dust along the ground and smoke outward, with no twinkle', () => {
    const motes = rocketMotes('TOUCHDOWN', 5, 7);
    expect(motes.some((m) => m.art === 'DUST' && m.ground)).toBe(true);
    const smoke = motes.filter((m) => m.art === 'SMOKE' && m.glow === 0);
    expect(smoke.length).toBeGreaterThanOrEqual(3);
    for (const m of smoke) expect(Math.hypot(m.to[0] - 5, m.to[1] - 7)).toBeGreaterThan(Math.hypot(m.from[0] - 5, m.from[1] - 7));
    expect(motes.some((m) => ['STAR', 'PETALS', 'GLINT'].includes(m.art))).toBe(false);
  });

  it('a liftoff flashes hard and throws more smoke', () => {
    const motes = rocketMotes('LIFTOFF', 5, 7);
    expect(motes.some((m) => m.art === 'SPIKES')).toBe(true);
    expect(motes.filter((m) => m.art === 'SMOKE').length).toBeGreaterThanOrEqual(4);
    expect(motes.some((m) => ['STAR', 'PETALS', 'GLINT'].includes(m.art))).toBe(false);
  });

  it('is sized to the rocket as it stands (SCALE)', () => {
    const smoke = rocketMotes('TOUCHDOWN', 5, 7).filter((m) => m.art === 'SMOKE');
    for (const m of smoke) expect(Math.hypot(m.to[0] - 5, m.to[1] - 7)).toBeCloseTo(1.8 * SCALE, 6);
    const dust = rocketMotes('TOUCHDOWN', 5, 7).find((m) => m.art === 'DUST')!;
    expect(dust.size[1]).toBeCloseTo(5 * SCALE, 6);
  });
});
