import { describe, expect, it } from 'vitest';
import { fieldToWorld, sampleKm5Base, sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { battleForce, battleSprites, fieldMoments, fieldYaw } from '../src/v2base/battleView.js';
import { advanceLive, beginBattle, chooseSide, commitPlan, scoutSession, takeFieldEvents, type LiveRaid } from '../src/v2base/liveRaid.js';

/**
 * THE MEYDAN ON SCREEN (plan 2026-12-06). Before the battle the fleet hovers where it will line up; on the field
 * every ship of both fleets is drawn where the engine has it, turned onto the chosen side of the base; what they
 * do to each other becomes the same moments the siege's effects draw.
 */
const FLEET: FleetShip[] = [...sampleShips('SWARM', 1, 1), ...sampleShips('SNIPER', 1, 2), ...sampleShips('SHIELD', 1, 1)];
const layout = sampleKm5Base();
function scouted(): LiveRaid {
  return scoutSession({ raidId: 'r', layout, fleet: FLEET });
}
function live(side: 'S' | 'E' = 'S'): LiveRaid {
  const s = scouted();
  chooseSide(s, side);
  commitPlan(s);
  beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }], formation: 'STANDARD' });
  return s;
}

describe('v2 battle view: the fleets on the field', () => {
  it('while scouting the fleet hovers on the chosen field, one sprite per body, near each ship\'s place', () => {
    const s = scouted();
    chooseSide(s, 'E');
    const sprites = battleSprites(s);
    expect(sprites).toHaveLength(5 + 2 + 1);
    expect(sprites.every((u) => u.team === 'ATTACK')).toBe(true);
    const sniper = sprites.find((u) => u.ship === 'SNIPER')!;
    const near = s.places.map((p) => fieldToWorld('E', p.x, p.y));
    expect(Math.min(...near.map((p) => Math.hypot(p.x - sniper.x, p.y - sniper.y)))).toBeLessThan(1.5);
  });
  it('in the battle both fleets are drawn where the engine has them, the defenders too', () => {
    const s = live('E');
    const sprites = battleSprites(s);
    expect(sprites.filter((u) => u.team === 'DEFENSE')).toHaveLength(2);
    const u = s.battle!.field.ships[0]!;
    const at = fieldToWorld('E', u.x, u.y);
    const drawn = sprites.find((x) => x.idx === 0)!;
    expect(drawn.x).toBeCloseTo(at.x, 9);
    expect(drawn.y).toBeCloseTo(at.y, 9);
  });
  it('a ship faces on screen the way its nose points on the field', () => {
    const s = live('S');
    const u = s.battle!.field.ships[0]!;
    u.face = Math.PI / 2; // +y on the south field: away from the base, down the screen's y
    expect(fieldYaw(s.battle!, u)).toBeCloseTo(0, 9);
    u.face = 0; // +x
    expect(fieldYaw(s.battle!, u)).toBeCloseTo(Math.PI / 2, 9);
  });
  it('blows, shots, heals and losses on the field become the siege\'s moments, in base tiles', () => {
    const s = live();
    const seen = new Set<string>();
    for (let i = 0; i < 40 * 30 && s.battle!.phase === 'FIELD'; i++) {
      advanceLive(s, 1000 / 30);
      for (const m of fieldMoments(s.battle!, takeFieldEvents(s))) {
        seen.add(m.kind);
        expect(Number.isFinite(m.x0) && Number.isFinite(m.y1)).toBe(true);
        expect(m.y0, 'south field lies below the base').toBeGreaterThan(40);
        if (m.kind === 'BLOW') expect(s.battle!.field.ships[m.from!]!.team).toBe('ATTACK');
        if (m.kind === 'SHOT') expect(s.battle!.field.ships[m.from!]!.team).toBe('DEFENSE');
      }
    }
    expect([...seen].sort()).toEqual(expect.arrayContaining(['BLOW', 'LOSS', 'SHOT']));
  });
});

describe('v2 battle view: who is winning', () => {
  it('counts both fleets on the field and the defences of the base; a lost ship takes from its side', () => {
    const s = live();
    const b = s.battle!;
    const start = battleForce(b);
    expect(start.ours).toBeGreaterThan(0);
    expect(start.theirs).toBeGreaterThan(b.field.ships.filter((u) => u.team === 'DEFENSE').reduce((n, u) => n + u.hp, 0));
    const mine = b.field.ships.find((u) => u.team === 'ATTACK')!;
    mine.hp = 0; mine.alive = false;
    expect(battleForce(b).ours).toBeLessThan(start.ours);
  });
});
