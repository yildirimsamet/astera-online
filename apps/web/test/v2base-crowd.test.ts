import { describe, expect, it } from 'vitest';
import type { ShipType } from '@astera/rules/base2d';
import { Crowd, SHIP_BODY, type CrowdBlock } from '../src/v2base/crowd.js';
import { MOST_OFF, crowdRoom } from '../src/v2base/shipLook.js';

/**
 * NO SHIP INSIDE ANOTHER (owner 2026-12-03, 6: "her biri bir alan kaplıyor… iç içe geçmelerini istemiyorum"). The
 * battle's numbers stay the engine's; where ships are drawn is spread from there so no two bodies overlap, they
 * stay near their place, and a crowd at rest lies still.
 */
const FRAME = 1 / 60;
const unit = (idx: number, ship: ShipType, x: number, y: number) => ({ idx, ship, x, y });
function settle(units: ReturnType<typeof unit>[], blocks: CrowdBlock[] = [], seconds = 2): Crowd {
  const crowd = new Crowd();
  for (let t = 0; t < seconds; t += FRAME) crowd.step(units, blocks, FRAME);
  return crowd;
}
const worst = (crowd: Crowd, units: ReturnType<typeof unit>[]) => {
  let least = Infinity;
  for (const [i, a] of units.entries()) for (const b of units.slice(i + 1)) {
    const p = crowd.at(a.idx)!, q = crowd.at(b.idx)!;
    least = Math.min(least, Math.hypot(p.x - q.x, p.y - q.y) / (crowdRoom(a.ship) + crowdRoom(b.ship)));
  }
  return least;
};

describe('v2 ships side by side', () => {
  it('a ship takes twice the room it took (owner 2026-12-05: 2 katı); a Swarm\'s drones, five to a ship, half again: the drone smallest, the Shield largest', () => {
    expect(SHIP_BODY).toEqual({ SWARM: 0.9, SNIPER: 1.7, SHIELD: 2.2, BOMBER: 1.9, HUNTER: 1.7, REPAIR: 2, GUARDIAN: 2, ASSASSIN: 1.84, LANCER: 1.8, VORTEX: 2, EMP: 2.1 });
  });

  it('two of the largest ships side by side stand apart', () => {
    const units = [unit(0, 'SHIELD', 10.5, 10.5), unit(1, 'SHIELD', 13.5, 10.5), unit(2, 'EMP', 12, 13)];
    expect(worst(settle(units), units)).toBeGreaterThan(0.93);
  });

  it('five drones dropped on one spot stand apart', () => {
    const units = [0, 1, 2, 3, 4].map((i) => unit(i, 'SWARM', 10.5, 10.5));
    expect(worst(settle(units), units)).toBeGreaterThan(0.93);
  });

  it('an army of many kinds on one spot stands apart (as many as fit within MOST_OFF), near where it fights', () => {
    const kinds: ShipType[] = ['SHIELD', 'SNIPER', 'BOMBER', 'HUNTER', 'GUARDIAN', 'LANCER', 'ASSASSIN', 'VORTEX', 'EMP', 'REPAIR', 'SWARM'];
    const units = Array.from({ length: 3 }, (_, i) => unit(i, kinds[i % kinds.length]!, 20.5, 8.5));
    const crowd = settle(units, [], 3);
    expect(worst(crowd, units)).toBeGreaterThan(0.85);
    for (const u of units) expect(Math.hypot(crowd.at(u.idx)!.x - 20.5, crowd.at(u.idx)!.y - 8.5)).toBeLessThan(14);
  });

  it('a drawn ship never strays more than MOST_OFF from where the battle has it', () => {
    const kinds: ShipType[] = ['SHIELD', 'SNIPER', 'BOMBER', 'HUNTER', 'GUARDIAN', 'LANCER', 'ASSASSIN', 'VORTEX', 'EMP', 'REPAIR', 'SWARM'];
    const units = Array.from({ length: 40 }, (_, i) => unit(i, kinds[i % kinds.length]!, 20.5, 8.5));
    const crowd = settle(units, [], 3);
    for (const u of units) expect(Math.hypot(crowd.at(u.idx)!.x - u.x, crowd.at(u.idx)!.y - u.y)).toBeLessThanOrEqual(MOST_OFF + 1e-6);
  });

  it('a lone ship is drawn exactly where the battle has it', () => {
    const crowd = settle([unit(3, 'SNIPER', 5.25, 7.75)]);
    expect(crowd.at(3)!.x).toBeCloseTo(5.25, 3);
    expect(crowd.at(3)!.y).toBeCloseTo(7.75, 3);
  });

  it('a new ship appears where it was dropped, not sliding in from elsewhere', () => {
    const crowd = new Crowd();
    crowd.step([unit(0, 'SHIELD', 4, 4)], [], FRAME);
    crowd.step([unit(0, 'SHIELD', 4, 4), unit(1, 'SHIELD', 30, 30)], [], FRAME);
    expect(Math.hypot(crowd.at(1)!.x - 30, crowd.at(1)!.y - 30)).toBeLessThan(0.01);
  });

  it('a crowd at rest lies still', () => {
    const units = Array.from({ length: 25 }, (_, i) => unit(i, 'SWARM', 12.5, 12.5));
    const crowd = settle(units, [], 3);
    const before = units.map((u) => ({ ...crowd.at(u.idx)! }));
    for (let i = 0; i < 10; i++) crowd.step(units, [], FRAME);
    for (const [i, u] of units.entries()) expect(Math.hypot(crowd.at(u.idx)!.x - before[i]!.x, crowd.at(u.idx)!.y - before[i]!.y)).toBeLessThan(0.04);
  });

  it('moves with the battle: a ship on the way keeps up with its place', () => {
    const crowd = new Crowd();
    for (let t = 0; t < 120; t++) crowd.step([unit(0, 'SWARM', 5 + t * 0.05, 5)], [], FRAME);
    expect(Math.abs(crowd.at(0)!.x - (5 + 119 * 0.05))).toBeLessThan(0.15);
  });

  it('stays outside what still stands', () => {
    const block: CrowdBlock = { x: 10, y: 10, size: 3 };
    const units = Array.from({ length: 12 }, (_, i) => unit(i, 'SHIELD', 9.6, 11.5));
    const crowd = settle(units, [block], 3);
    for (const u of units) {
      const p = crowd.at(u.idx)!;
      const inside = Math.min(p.x - 10, 13 - p.x, p.y - 10, 13 - p.y);
      expect(inside).toBeLessThan(0.05);
    }
  });

  it('forgets ships that are gone', () => {
    const crowd = settle([unit(0, 'SWARM', 1, 1), unit(1, 'SWARM', 2, 2)], [], 0.1);
    crowd.step([unit(1, 'SWARM', 2, 2)], [], FRAME);
    expect(crowd.at(0)).toBeUndefined();
  });

  it('is quick enough for a full army on a phone', () => {
    const units = Array.from({ length: 200 }, (_, i) => unit(i, i % 9 === 0 ? 'SHIELD' : 'SWARM', 15 + (i % 5), 15 + (i % 7)));
    const crowd = new Crowd();
    for (let i = 0; i < 30; i++) crowd.step(units, [], FRAME);
    const t0 = performance.now();
    for (let i = 0; i < 30; i++) crowd.step(units, [], FRAME);
    expect((performance.now() - t0) / 30).toBeLessThan(6);
  });
});
