import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import { MEYDAN, createField, formationPlaces, stepField, type FieldShip, type FieldState, type FleetShip } from '../src/siege2d/index.js';

/**
 * FLEET AGAINST FLEET: EVERY SHIP HAS A JOB YOU CAN SEE (owner 2026-12-07: "anti dediğin: şu gemi bu gemiye daha fazla vurur
 * değil! … somut, pratikte işe yarayan, gözle görülür şeyler"). Notebook §11: each ship's job, its counter and its look.
 */
const one = (ship: ShipType): FleetShip => ({ ship, level: 1, hpLost: 0 });
/** The ships stand where they are put and do not move: each job is seen alone. */
function stage(attack: readonly ShipType[], defence: readonly ShipType[]): { s: FieldState; a: FieldShip[]; d: FieldShip[] } {
  const af = attack.map(one), df = defence.map(one);
  const s = createField({ seed: 1, attack: { fleet: af, places: formationPlaces(af, 'STANDARD', 'ATTACK') }, defence: { fleet: df, formation: 'STANDARD' } });
  for (const u of s.ships) u.speed = 0;
  s.marching.ATTACK = s.marching.DEFENSE = false;
  return { s, a: s.ships.filter((u) => u.team === 'ATTACK'), d: s.ships.filter((u) => u.team === 'DEFENSE') };
}
const put = (u: FieldShip, x: number, y: number): void => { u.x = x; u.y = y; };
const hitsOn = (s: FieldState, seconds: number): Map<number, number> => {
  const n = new Map<number, number>();
  for (let t = 0; t < seconds * MEYDAN.tickRate; t++) {
    stepField(s);
    for (const e of s.events) if (e.kind === 'HIT') n.set(e.to, (n.get(e.to) ?? 0) + 1);
  }
  return n;
};
const X = MEYDAN.width / 2;

describe('K1 the Shield stops the shots that cross its front (owner 2026-12-07: "bazı gemiler önde tanklıyor")', () => {
  it('a shot at a ship behind a Shield lands on the Shield, and the field says it was stopped', () => {
    const { s, a: [sniper], d: [shield, mark] } = stage(['SNIPER'], ['SHIELD', 'SNIPER']);
    put(mark!, X, 8); put(shield!, X, 12); put(sniper!, X, 22);
    sniper!.pick = 'BACKLINE'; // It wants the gun behind the Shield, not the Shield.
    const blocks: number[] = [];
    const hits = new Map<number, number>();
    for (let t = 0; t < 8 * MEYDAN.tickRate; t++) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'BLOCK') blocks.push(e.to);
        if (e.kind === 'HIT' && e.by === sniper!.idx) hits.set(e.to, (hits.get(e.to) ?? 0) + 1);
      }
    }
    expect(hits.get(shield!.idx) ?? 0).toBeGreaterThan(0);
    expect(hits.get(mark!.idx) ?? 0).toBe(0);
    expect(blocks).toContain(shield!.idx);
  });
  it('a shot from behind the Shield, while it faces another foe, goes past it', () => {
    const { s, a: [sniper, drone], d: [shield, mark] } = stage(['SNIPER', 'SWARM'], ['SHIELD', 'SNIPER']);
    put(drone!, X + 0.4, 18); put(mark!, X, 20.5); put(shield!, X, 14); put(sniper!, X, 2);
    sniper!.pick = 'BACKLINE';
    s.ships.filter((u) => u.team === 'ATTACK' && u.ship === 'SWARM').forEach((u, i) => { put(u, X + 0.4 + (i % 3) * 0.3, 17.4 + Math.floor(i / 3) * 0.3); });
    const hits = hitsOn(s, 8);
    expect(hits.get(mark!.idx) ?? 0).toBeGreaterThan(0);
  });
  it('a ship beside the line, not on it, does not stop the shot', () => {
    const { s, d: [shield, mark], a: [sniper] } = stage(['SNIPER'], ['SHIELD', 'SNIPER']);
    put(mark!, X, 8); put(shield!, X + 5, 12); put(sniper!, X, 22);
    sniper!.pick = 'BACKLINE';
    expect(hitsOn(s, 8).get(mark!.idx) ?? 0).toBeGreaterThan(0);
  });
});
