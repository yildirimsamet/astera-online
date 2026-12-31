import { describe, expect, it } from 'vitest';
import { BARRIER, BASE_SIDES, MEYDAN, TAUNT_RADIUS, WELL, fieldToWorld, mendFatigue, queueBattleCapsules, sampleKm5Base, sampleKm5Garrisons, sampleShips, type BaseSide, type FleetShip } from '@astera/rules/siege2d';
import { SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { ISO, screenOf, tacticalPose, type Pose } from '../src/v2base/cameraView.js';
import { FOLLOW_STEP, MARK, SHIP_PX, type Frame, askFocus, lineUpFrame, siegeFrame, liftoffFrame, cameraCue, lineUpYaw, scoreShown, battleForce, fieldFollow, fieldFrame, raidPose, battleSprites, battleWells, chosenRings, fieldMarks, fieldMoments, firstStrikes, fieldYaw, battleZones, fieldFrames, stripArmed, homeMiddle, neutralHatch, orderTrail, TRAIL, targetMarks, tauntRings } from '../src/v2base/battleView.js';
import { advanceLive, beginBattle, cancelSide, chooseSide, chooseType, clearChoice, holdOver, confirmSide, orderAt, placeAt, scoutSession, shipsAt, takeFieldEvents, tapShip, type LiveRaid } from '../src/v2base/liveRaid.js';
import type { SiegeMoment } from '../src/v2base/siegeView.js';
import { ROCKET_H, SCALE, liftoffAt, rocketSpotOf } from '../src/v2base/rocket.js';
import { FIELD, FIELD_REACH, lineUpZoom, zoomRange } from '../src/v2base/terrain.js';
import { commitWhole } from './wholeFleet.js';

/**
 * THE MEYDAN ON SCREEN (plan 2026-12-06). Before the battle the fleet hovers where it will line up; on the field
 * every ship of both fleets is drawn where the engine has it, turned onto the chosen side of the base; what they
 * do to each other becomes the same moments the siege's effects draw.
 */
const FLEET: FleetShip[] = [...sampleShips('SWARM', 1, 1), ...sampleShips('SNIPER', 1, 2), ...sampleShips('SHIELD', 1, 1)];
const layout = sampleKm5Base();
const FRONT = MEYDAN.depth - MEYDAN.deploy;
function scouted(): LiveRaid {
  return scoutSession({ raidId: 'r', layout, fleet: FLEET });
}
function live(side: 'S' | 'E' = 'S'): LiveRaid {
  const s = scouted();
  chooseSide(s, side);
  commitWhole(s);
  beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }], formation: 'STANDARD' });
  return s;
}

describe('v2 battle view: the fleets on the field', () => {
  /** Owner 2026-12-08: "İlk aşamada bir alan seçince rakibin formasyonu görünsün" — where the battle will start them. */
  it('once a field is touched, the home fleet stands where the battle will start it, numbered as the battle numbers it', () => {
    const held = sampleShips('SNIPER', 1, 2);
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET, defence: { fleet: held, formation: 'PINCER' } });
    expect(battleSprites(s).filter((u) => u.team === 'DEFENSE'), 'no field chosen yet').toEqual([]);
    chooseSide(s, 'E');
    const seen = battleSprites(s).filter((u) => u.team === 'DEFENSE');
    commitWhole(s);
    beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: held }], formation: 'PINCER' });
    const start = battleSprites(s).filter((u) => u.team === 'DEFENSE');
    expect(seen.length).toBe(2);
    expect(seen.map((u) => ({ idx: u.idx, ship: u.ship, x: u.x, y: u.y }))).toEqual(start.map((u) => ({ idx: u.idx, ship: u.ship, x: u.x, y: u.y })));
  });
  it('a home Shield seen in the scout faces the field the attacker comes from', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: [...sampleShips('SHIELD', 1, 1)], defence: { fleet: sampleShips('SHIELD', 1, 1), formation: 'STANDARD' } });
    chooseSide(s, 'S');
    confirmSide(s);
    expect(placeAt(s, 24, 40)).not.toBeNull();
    const rings = tauntRings(s);
    const mine = rings.find((r) => r.team === 'ATTACK')!, theirs = rings.find((r) => r.team === 'DEFENSE')!;
    expect(Math.abs(Math.abs(mine.face - theirs.face) - Math.PI)).toBeLessThan(1e-9);
    // Owner 2026-12-09 (M1, "Effect'e boğmamalıyız"): the home Shields' lure fields piled into one red smear; owner
    // 2026-12-18 ("bir halt anlaşılmıyor"): while lining up no lure shows at all, each Shield only its wall.
    expect(mine.lure).toBe(false);
    expect(theirs.lure).toBe(false);
    expect(mine.guard).toBe(1);
    expect(theirs.guard).toBe(1);
  });
  it('the camera over a touched field looks at the middle of the home fleet', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET, defence: { fleet: sampleShips('SNIPER', 1, 3), formation: 'STANDARD' } });
    expect(homeMiddle(s), 'nothing touched yet').toBeNull();
    chooseSide(s, 'W');
    const home = battleSprites(s).filter((u) => u.team === 'DEFENSE');
    const mid = homeMiddle(s)!;
    expect(mid.x).toBeCloseTo(home.reduce((n, u) => n + u.x, 0) / home.length, 9);
    expect(mid.y).toBeCloseTo(home.reduce((n, u) => n + u.y, 0) / home.length, 9);
  });
  it('an older server that sends no home fleet shows none', () => {
    const s = scouted();
    chooseSide(s, 'S');
    expect(battleSprites(s).some((u) => u.team === 'DEFENSE')).toBe(false);
  });
  it('lining up, only the ships placed by hand are drawn, one sprite per body, each keeping its sprite as more land', () => {
    const s = scouted();
    chooseSide(s, 'E');
    expect(battleSprites(s)).toEqual([]);
    confirmSide(s);
    chooseType(s, 'SNIPER');
    placeAt(s, 20, FRONT + 4);
    const one = battleSprites(s);
    expect(one).toHaveLength(1);
    const at = fieldToWorld('E', 20, FRONT + 4);
    expect(Math.hypot(one[0]!.x - at.x, one[0]!.y - at.y)).toBeLessThan(0.01);
    chooseType(s, 'SWARM');
    placeAt(s, 30, FRONT + 4);
    const four = battleSprites(s);
    expect(four).toHaveLength(4);
    expect(four.find((u) => u.ship === 'SNIPER')!.idx).toBe(one[0]!.idx);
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

describe('v2 battle view: the Lancer lance (K2)', () => {
  it('a lance is one shot to the end of its run, with a strike at each ship it goes through, in order', () => {
    const s = live();
    const b = s.battle!;
    const [a, d] = [b.field.ships.find((u) => u.team === 'ATTACK')!, b.field.ships.find((u) => u.team === 'DEFENSE')!];
    const end = { x: d.x, y: d.y - 3 };
    const [m] = fieldMoments(b, [{ kind: 'LANCE', by: a.idx, to: d.idx, x: end.x, y: end.y, flight: 18, through: [d.idx] }]);
    const w = fieldToWorld(b.side, end.x, end.y);
    expect(m).toMatchObject({ kind: 'BLOW', from: a.idx });
    expect(m!.to, 'drawn to the end of its run, not cut at its mark (R2-F1)').toBeUndefined();
    expect(m!.x1).toBeCloseTo(w.x, 6);
    expect(m!.flight).toBeCloseTo(18 / MEYDAN.tickRate, 6);
    expect(m!.through).toHaveLength(1);
    expect(m!.through![0]!.delay).toBeGreaterThan(0);
    expect(m!.through![0]!.delay).toBeLessThan(m!.flight!);
  });
});

describe('v2 battle view: the Shield barrier is seen (K1b / X4, owner 2026-12-07)', () => {
  it('a field Shield shows its barrier: its front faces its mark, its strength is the share left, nothing while broken', () => {
    const s = live();
    const b = s.battle!;
    const shield = b.field.ships.find((u) => u.ship === 'SHIELD')!;
    const foe = b.field.ships.find((u) => u.team !== shield.team)!;
    shield.target = foe.idx;
    shield.face = Math.atan2(foe.y - shield.y, foe.x - shield.x);
    shield.barrier = shield.barrierMax * 0.4;
    const ring = tauntRings(s).find((r) => r.idx === shield.idx)!;
    const a = fieldToWorld(b.side, shield.x, shield.y), f = fieldToWorld(b.side, foe.x, foe.y);
    expect(ring.face).toBeCloseTo(Math.atan2(-(f.y - a.y), f.x - a.x), 6);
    expect(ring.guard).toBeCloseTo(0.4, 6);
    expect(battleSprites(s).find((u) => u.idx === shield.idx)!.guard).toBeCloseTo(0.4, 6);
    expect(battleSprites(s).find((u) => u.ship !== 'SHIELD')!.guard).toBeUndefined();
    shield.down = 30;
    expect(tauntRings(s).find((r) => r.idx === shield.idx)!.guard).toBe(0);
    // R3: a broken barrier's sprite tells how near its return is, 0 just broken to 1 raised.
    expect(battleSprites(s).find((u) => u.idx === shield.idx)!.back).toBeCloseTo(1 - 30 / (BARRIER.downSeconds * MEYDAN.tickRate), 9);
    shield.down = 0;
    expect(battleSprites(s).find((u) => u.idx === shield.idx)!.back).toBeUndefined();
  });
  it('no lure ring while lining up (owner 2026-12-18); in the fight only round a Shield the player has chosen (savaş kalbi §10.4-4)', () => {
    const before = scouted();
    chooseSide(before, 'S');
    confirmSide(before);
    chooseType(before, 'SHIELD');
    expect(placeAt(before, 24, FRONT + 6)).not.toBeNull();
    expect(tauntRings(before).length).toBeGreaterThan(0);
    expect(tauntRings(before).some((r) => r.lure)).toBe(false);
    const s = live();
    const b = s.battle!;
    expect(tauntRings(s).some((r) => r.lure)).toBe(false);
    const mine = b.field.ships.find((u) => u.ship === 'SHIELD' && u.team === 'ATTACK')!;
    tapShip(s, mine.fleetIdx);
    const shown = tauntRings(s).filter((r) => r.lure);
    expect(shown.map((r) => r.idx)).toEqual([mine.idx]);
    // The barrier front stays on every Shield: it is the wall's state, not a reach.
    tapShip(s, b.field.ships.find((u) => u.ship === 'SWARM' && u.team === 'ATTACK')!.fleetIdx);
    expect(tauntRings(s).some((r) => r.lure)).toBe(false);
    expect(tauntRings(s).filter((r) => r.guard > 0).map((r) => r.idx)).toEqual([mine.idx]);
  });
  it('a ship lost says whose it was (review E3: only my own losses are felt)', () => {
    const s = live();
    const b = s.battle!;
    const mine = b.field.ships.find((u) => u.team === 'ATTACK')!;
    const theirs = b.field.ships.find((u) => u.team === 'DEFENSE')!;
    const out = fieldMoments(b, [{ kind: 'DOWN', to: mine.idx }, { kind: 'DOWN', to: theirs.idx }]);
    expect(out.map((m) => [m.kind, m.foe])).toEqual([['LOSS', false], ['LOSS', true]]);
  });
  it('the barrier breaking and coming back are moments at the Shield, toward its front', () => {
    const s = live();
    const b = s.battle!;
    const shield = b.field.ships.find((u) => u.ship === 'SHIELD')!;
    const out = fieldMoments(b, [{ kind: 'OVERLOAD', to: shield.idx }, { kind: 'RAISE', to: shield.idx }]);
    expect(out.map((m) => m.kind)).toEqual(['SHATTER', 'RAISE']);
    const at = fieldToWorld(b.side, shield.x, shield.y);
    expect(out[0]!.x0).toBeCloseTo(at.x, 6);
    expect(out[0]!.from).toBe(shield.idx);
    expect(Math.hypot(out[0]!.x1 - at.x, out[0]!.y1 - at.y)).toBeGreaterThan(0.5);
  });
});

describe('v2 battle view: the parts’ and armour’s moments (Faz 4)', () => {
  it('a deflected round, torn armour and a death’s shrapnel are moments at the right place; the shrapnel carries its reach', () => {
    const s = live();
    const b = s.battle!;
    const [a, d] = [b.field.ships.find((u) => u.team === 'ATTACK')!, b.field.ships.find((u) => u.team === 'DEFENSE')!];
    const out = fieldMoments(b, [
      { kind: 'DEFLECT', by: a.idx, to: d.idx, absorbed: 9 },
      { kind: 'SHRED', by: a.idx, to: d.idx, amount: 4, ticks: 40 },
      { kind: 'SHRAPNEL', by: d.idx, x: d.x, y: d.y, radius: 6 },
    ]);
    expect(out.map((m) => m.kind)).toEqual(['DEFLECT', 'SHRED', 'SHRAPNEL']);
    const at = fieldToWorld(b.side, d.x, d.y), from = fieldToWorld(b.side, a.x, a.y);
    expect(out[0]).toMatchObject({ from: a.idx, to: d.idx });
    expect(out[0]!.x0).toBeCloseTo(from.x, 6);
    expect(out[0]!.x1).toBeCloseTo(at.x, 6);
    expect(out[1]).toMatchObject({ to: d.idx });
    expect(out[2]!.x0).toBeCloseTo(at.x, 6);
    expect(out[2]!.y0).toBeCloseTo(at.y, 6);
    const edge = fieldToWorld(b.side, d.x + 6, d.y);
    expect(out[2]!.reach).toBeCloseTo(Math.hypot(edge.x - at.x, edge.y - at.y), 6);
  });
});

/**
 * ONE SHOT, ONE OUTCOME (savaş okunabilirliği 2026-12-17 R1, R6). A round that lands on the hull, one the armour turns
 * and one a barrier stops must never look alike: the field's engine says which happened, when the round lands, so the
 * shot draws its flight and each landing draws itself, sized by what it really did.
 */
describe('v2 battle view: one shot, one outcome (savaş okunabilirliği R1, R6)', () => {
  const pair = (b: NonNullable<LiveRaid['battle']>) => [b.field.ships.find((u) => u.team === 'ATTACK')!, b.field.ships.find((u) => u.team === 'DEFENSE')!] as const;

  it('a field shot, lance and shell leave their landing to its own moment', () => {
    const b = live().battle!;
    const [a, d] = pair(b);
    const out = fieldMoments(b, [
      { kind: 'SHOT', by: a.idx, to: d.idx, flight: 15 },
      { kind: 'LANCE', by: a.idx, to: d.idx, x: d.x, y: d.y - 3, flight: 18, through: [d.idx] },
      { kind: 'SHELL', by: a.idx, x: d.x, y: d.y, flight: 20 },
    ]);
    expect(out.map((m) => m.hurtApart)).toEqual([true, true, true]);
    expect(out.some((m) => m.blocked)).toBe(false);
  });

  it('a hit lands on the struck ship as its own moment: how much it took, and what share of its whole health', () => {
    const b = live().battle!;
    const [a, d] = pair(b);
    const [m] = fieldMoments(b, [{ kind: 'HIT', by: a.idx, to: d.idx, amount: 12 }]);
    const at = fieldToWorld(b.side, d.x, d.y);
    expect(m).toMatchObject({ kind: 'HIT', by: a.ship, from: a.idx, to: d.idx, amount: 12 });
    expect(m!.weight).toBeCloseTo(12 / d.maxHp, 9);
    expect(m!.x1).toBeCloseTo(at.x, 6);
    expect(m!.y1).toBeCloseTo(at.y, 6);
    expect(m!.foe, 'my blow on their ship').toBe(false);
  });

  it('a hit the armour turned is one glancing moment that carries the share of the blow that got through', () => {
    const b = live().battle!;
    const [a, d] = pair(b);
    const out = fieldMoments(b, [{ kind: 'HIT', by: a.idx, to: d.idx, amount: 4 }, { kind: 'DEFLECT', by: a.idx, to: d.idx, absorbed: 12 }]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: 'DEFLECT', from: a.idx, to: d.idx, amount: 4 });
    expect(out[0]!.share).toBeCloseTo(4 / 16, 9);
    expect(out[0]!.weight).toBeCloseTo(4 / d.maxHp, 9);
    // Another shooter's glance right after is its own moment, not folded into this hit.
    const two = fieldMoments(b, [{ kind: 'HIT', by: a.idx, to: d.idx, amount: 4 }, { kind: 'DEFLECT', by: d.idx, to: a.idx, absorbed: 12 }]);
    expect(two.map((m) => m.kind)).toEqual(['HIT', 'DEFLECT']);
  });

  it('a shot a dome stops ends at the dome\'s edge, where the rules say, not on the Guardian under it (owner 2026-12-22)', () => {
    const b = live().battle!;
    const [a, g] = pair(b);
    g.dome = 4;
    const edge = fieldToWorld(b.side, g.x + g.dome, g.y);
    const [shot, guard] = fieldMoments(b, [
      { kind: 'SHOT', by: a.idx, to: g.idx, flight: 12 },
      { kind: 'BLOCK', by: a.idx, to: g.idx, meant: g.idx, flight: 12, x: g.x + g.dome, y: g.y },
    ]);
    expect(shot).toMatchObject({ kind: 'BLOW', blocked: true, x1: edge.x, y1: edge.y });
    expect(shot!.to).toBeUndefined();
    expect(guard).toMatchObject({ kind: 'GUARD', x1: edge.x, y1: edge.y });
  });

  it('a shot a barrier stops is marked blocked, and the barrier still lights as the shot lands', () => {
    const b = live().battle!;
    const [a, d] = pair(b);
    const out = fieldMoments(b, [
      { kind: 'SHOT', by: a.idx, to: d.idx, flight: 12 },
      { kind: 'BLOCK', by: a.idx, to: d.idx, meant: d.idx, flight: 12, x: d.x, y: d.y },
      { kind: 'SHOT', by: d.idx, to: a.idx, flight: 12 },
    ]);
    expect(out.map((m) => [m.kind, m.blocked === true])).toEqual([['BLOW', true], ['GUARD', false], ['SHOT', false]]);
  });

  it('a Bulwark\'s blow that cleaves: its first hit carries the ships the blast swept into, where they are', () => {
    const fleet: FleetShip[] = [...sampleShips('BULWARK', 1, 1)];
    const s = scoutSession({ raidId: 'r', layout, fleet });
    chooseSide(s, 'S');
    commitWhole(s);
    beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 3) }], formation: 'STANDARD' });
    const b = s.battle!;
    const bulwark = b.field.ships.find((u) => u.ship === 'BULWARK')!;
    const [d1, d2, d3] = b.field.ships.filter((u) => u.team === 'DEFENSE');
    const out = fieldMoments(b, [
      { kind: 'HIT', by: bulwark.idx, to: d1!.idx, amount: 17 },
      { kind: 'HIT', by: bulwark.idx, to: d2!.idx, amount: 14 },
      { kind: 'DEFLECT', by: bulwark.idx, to: d2!.idx, absorbed: 9 },
      { kind: 'HIT', by: bulwark.idx, to: d3!.idx, amount: 14 },
    ]);
    expect(out.map((m) => m.kind)).toEqual(['HIT', 'DEFLECT', 'HIT']);
    const w2 = fieldToWorld(b.side, d2!.x, d2!.y);
    expect(out[0]!.sweep?.map((p) => p.idx)).toEqual([d2!.idx, d3!.idx]);
    expect(out[0]!.sweep![0]!.x).toBeCloseTo(w2.x, 6);
    expect(out[1]!.sweep).toBeUndefined();
    expect(out[2]!.sweep).toBeUndefined();
  });

  it('hits by other ships one after another never sweep: a Bomber\'s burst is each ship its own hit', () => {
    const b = live().battle!;
    const [a, d] = pair(b);
    const other = b.field.ships.find((u) => u.team === 'ATTACK' && u.idx !== a.idx)!;
    const out = fieldMoments(b, [
      { kind: 'HIT', by: a.idx, to: d.idx, amount: 5 },
      { kind: 'HIT', by: a.idx, to: other.idx, amount: 5 },
    ]);
    expect(out.every((m) => m.sweep === undefined)).toBe(true);
  });
});

describe('v2 battle view: the big moments, and an Assassin\'s first strike (savaş okunabilirliği R4, R8)', () => {
  it('a hit is marked as a big moment by what made it: a Lancer\'s pierce, a Bomber\'s burst, a wreck\'s shrapnel', () => {
    const fleet: FleetShip[] = [...sampleShips('LANCER', 1, 1), ...sampleShips('BOMBER', 1, 1), ...sampleShips('HUNTER', 1, 1)];
    const s = scoutSession({ raidId: 'r', layout, fleet });
    chooseSide(s, 'S');
    commitWhole(s);
    beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 3) }], formation: 'STANDARD' });
    const b = s.battle!;
    const of = (ship: string) => b.field.ships.find((u) => u.ship === ship)!;
    const d = b.field.ships.find((u) => u.team === 'DEFENSE')!;
    const an = (by: number) => fieldMoments(b, [{ kind: 'HIT', by, to: d.idx, amount: 30 }])[0]!.an;
    expect(an(of('LANCER').idx)).toBe('LANCE');
    expect(an(of('BOMBER').idx)).toBe('BOMB');
    expect(an(of('HUNTER').idx)).toBeUndefined();
    of('HUNTER').alive = false;
    expect(an(of('HUNTER').idx), 'its wreck\'s shrapnel').toBe('WRECK');
  });

  it('a mend carries the share of the mended hull\'s whole health it gave back', () => {
    const b = live().battle!;
    const [a] = b.field.ships.filter((u) => u.team === 'ATTACK');
    expect(fieldMoments(b, [{ kind: 'HEAL', by: a!.idx, to: a!.idx, amount: 6 }])[0]!.weight).toBeCloseTo(6 / a!.maxHp, 9);
  });

  it('an Assassin\'s first round that lands is its first strike; the next ones are not, nor one a barrier stopped', () => {
    const seen = new Set<number>(), armed = new Set<number>();
    const blow = (from: number, over: Partial<SiegeMoment> = {}): SiegeMoment => ({ kind: 'BLOW', by: 'ASSASSIN', from, x0: 0, y0: 0, x1: 1, y1: 1, ...over });
    const hit = (from: number): SiegeMoment => ({ kind: 'HIT', by: 'ASSASSIN', from, to: 9, x0: 0, y0: 0, x1: 1, y1: 1, amount: 73, weight: 0.3 });
    expect(firstStrikes(seen, armed, [blow(1)]).some((m) => m.first)).toBe(false);
    expect(firstStrikes(seen, armed, [hit(1)])[0]!.first).toBe(true);
    expect(firstStrikes(seen, armed, [blow(1), hit(1)]).some((m) => m.first)).toBe(false);
    firstStrikes(seen, armed, [blow(2, { blocked: true })]);
    expect(firstStrikes(seen, armed, [hit(2)])[0]!.first).toBeUndefined();
    // A defending Assassin's first shot counts the same; other ships never.
    expect(firstStrikes(seen, armed, [{ ...blow(3), kind: 'SHOT' }, hit(3)])[1]!.first).toBe(true);
    expect(firstStrikes(seen, armed, [{ ...blow(4), by: 'HUNTER' }, { ...hit(4), by: 'HUNTER' }])[1]!.first).toBeUndefined();
  });
});

describe('v2 battle view: what lasts on the field (savaş okunabilirliği R5)', () => {
  it('a ship whose armour is torn says so for as long as it is torn', () => {
    const s = live();
    const d = s.battle!.field.ships.find((u) => u.team === 'DEFENSE')!;
    expect(battleSprites(s).find((u) => u.idx === d.idx)!.shredded).toBeUndefined();
    d.shredTicks = 40;
    expect(battleSprites(s).find((u) => u.idx === d.idx)!.shredded).toBe(true);
  });

  it('an attacking ship inside a Rage capsule\'s reach is driven by it; one jammed or torn shows that instead; a defender never', () => {
    const s = live();
    const b = s.battle!;
    const a = b.field.ships.find((u) => u.team === 'ATTACK')!;
    const d = b.field.ships.find((u) => u.team === 'DEFENSE')!;
    const raged = (idx: number) => battleSprites(s).find((u) => u.idx === idx)!.raged;
    expect(raged(a.idx)).toBeUndefined();
    for (const u of [a, d]) b.field.zones.push({ capsule: 'RAGE', x: u.x, y: u.y, radius: 2, from: b.field.tick, until: b.field.tick + 90, nextBolt: 0, boltsLeft: 0 });
    expect(raged(a.idx)).toBe(true);
    expect(raged(d.idx)).toBeUndefined();
    a.shredTicks = 10;
    expect(raged(a.idx)).toBeUndefined();
  });

  it('each Vortex well still open, where it is on the base, how wide, and how long it has left', () => {
    const s = live();
    const b = s.battle!;
    expect(battleWells(s)).toEqual([]);
    b.field.wells.push({ x: 20, y: 30, sy: 0, until: b.field.tick + 45, team: 'ATTACK', by: 0, crush: 0 });
    b.field.wells.push({ x: 20, y: 30, sy: 0, until: b.field.tick, team: 'ATTACK', by: 0, crush: 0 });
    const at = fieldToWorld(b.side, 20, 30);
    const [w, ...rest] = battleWells(s);
    expect(rest).toEqual([]);
    expect(w!.x).toBeCloseTo(at.x, 6);
    expect(w!.y).toBeCloseTo(at.y, 6);
    expect(w!.radius).toBe(WELL.radius);
    expect(w!.left).toBeCloseTo(1.5, 9);
  });
});

describe('v2 battle view: a mend tells how strong it still is (savaş okunabilirliği R2)', () => {
  it('a mend carries the rules\' mend fatigue at the battle\'s time: whole in the charge, tired by 100 s', () => {
    const b = live().battle!;
    const [a] = b.field.ships.filter((u) => u.team === 'ATTACK');
    const heal = () => fieldMoments(b, [{ kind: 'HEAL', by: a!.idx, to: a!.idx, amount: 19.5 }])[0]!;
    expect(heal().pace).toBe(1);
    b.field.tick = 100 * MEYDAN.tickRate;
    expect(heal().pace).toBeCloseTo(mendFatigue(100), 9);
  });

  it('a mend\'s splash on the hulls beside its mark is told as splash: one flow a healer, not a fan (GF-15)', () => {
    const b = live().battle!;
    const [a, c] = b.field.ships.filter((u) => u.team === 'ATTACK');
    const out = fieldMoments(b, [
      { kind: 'HEAL', by: a!.idx, to: c!.idx, amount: 19.5 }, { kind: 'HEAL', by: a!.idx, to: a!.idx, amount: 6 }, { kind: 'HEAL', by: c!.idx, to: a!.idx, amount: 6 },
    ]);
    expect(out.map((m) => m.splash === true)).toEqual([false, true, false]);
  });
});

describe('v2 battle view: a shot in three beats (owner 2026-12-07)', () => {
  it('an aim is drawn as an aim, a shot leaves with its flight time, and its landing is a moment of its own', () => {
    const s = live();
    const b = s.battle!;
    const [a, d] = [b.field.ships.find((u) => u.team === 'ATTACK')!, b.field.ships.find((u) => u.team === 'DEFENSE')!];
    const out = fieldMoments(b, [
      { kind: 'AIM', by: a.idx, to: d.idx, ticks: 12 },
      { kind: 'SHOT', by: a.idx, to: d.idx, flight: 15 },
      { kind: 'HIT', by: a.idx, to: d.idx, amount: 10 },
    ]);
    // Savaş okunabilirliği R1 (2026-12-17): the hull's hurt is drawn when the round lands, from what it really did.
    expect(out.map((m) => m.kind)).toEqual(['AIM', 'BLOW', 'HIT']);
    expect(out[0]!.aim).toBeCloseTo(12 / MEYDAN.tickRate, 6);
    expect(out[1]!.flight).toBeCloseTo(15 / MEYDAN.tickRate, 6);
  });
  it('a shot a Shield stopped draws the Shield barrier lighting up toward the shooter as the shot lands (K1)', () => {
    const s = live();
    const b = s.battle!;
    const [a, d] = [b.field.ships.find((u) => u.team === 'ATTACK')!, b.field.ships.find((u) => u.team === 'DEFENSE')!];
    const [g] = fieldMoments(b, [{ kind: 'BLOCK', by: a.idx, to: d.idx, meant: d.idx, flight: 12, x: d.x, y: d.y }]);
    expect(g).toMatchObject({ kind: 'GUARD', from: a.idx, to: d.idx });
    expect(g!.flight).toBeCloseTo(12 / MEYDAN.tickRate, 6);
  });
});

/**
 * Owner 2026-12-09 R5: "Savaş esnasında kamera kendi kendine hareket ediyor, odak falan değiştiriyor. Yapmasın. Ben başka
 * bir yere çekiyorum, kamera geri başka yere odaklıyor." Through the field the camera is the player's alone; it moves by
 * itself once, when the winners fly into the base (the scene itself changes there).
 */
describe('v2 battle view: the camera is the player\'s through the fight (owner 2026-12-09 R5)', () => {
  it('asks for no move while the field is fought; once, as the winners fly into the base, it goes there; then it is free', () => {
    // Owner 2026-12-15: following the fleet all the way in was slow and held the camera; the old single move was enough.
    const s = live();
    let entered = false;
    const cues: string[] = [];
    for (let i = 0; i < 400 && !s.battle!.finished; i++) {
      const cue = cameraCue(s.battle!, entered);
      if (s.battle!.phase === 'FIELD') expect(cue).toBeNull();
      if (cue) { cues.push(cue); entered = true; }
      advanceLive(s, 250);
    }
    expect(cues).toEqual(['SIEGE']);
  });
});

describe('v2 battle view: the camera keeps the fight in view (owner 2026-12-07)', () => {
  it('goes to the middle of the ships still flying, and only when the fight has moved a step', () => {
    const s = live();
    const b = s.battle!;
    const first = fieldFollow(b, null)!;
    const alive = b.field.ships.filter((u) => u.alive).map((u) => fieldToWorld(b.side, u.x, u.y));
    expect(first.x).toBeCloseTo(alive.reduce((n, p) => n + p.x, 0) / alive.length, 6);
    expect(first.y).toBeCloseTo(alive.reduce((n, p) => n + p.y, 0) / alive.length, 6);
    expect(fieldFollow(b, { x: first.x + FOLLOW_STEP * 0.5, y: first.y })).toBeNull();
    expect(fieldFollow(b, { x: first.x + FOLLOW_STEP * 1.5, y: first.y })).not.toBeNull();
  });
  it('leaves the camera alone once the field is over', () => {
    const s = live();
    while (s.battle!.phase === 'FIELD') advanceLive(s, 1000);
    expect(fieldFollow(s.battle!, null)).toBeNull();
  });
});

/** Savaş kalbi §10.3 A: the field is seen square on (attacker below, home above) whenever it is what the player works on. */
describe('v2 battle view: the tactical camera', () => {
  // Savaş kalbi §12 Z1: the side is chosen looking at the base (its painted art reads only isometric), so asking stays isometric.
  it('looks at the base isometric while a field is chosen and asked about, square on through the line-up', () => {
    const s = scouted();
    expect(raidPose(s)).toEqual(ISO);
    chooseSide(s, 'E');
    expect(raidPose(s)).toEqual(ISO);
    cancelSide(s);
    expect(raidPose(s)).toEqual(ISO);
    chooseSide(s, 'W');
    confirmSide(s);
    expect(s.step).toBe('FORM');
    expect(raidPose(s)).toEqual(tacticalPose('W'));
    expect(raidPose(null)).toEqual(ISO);
  });

  it('keeps the field square on through the fight, and turns back to the base for the siege', () => {
    const s = live('E');
    expect(raidPose(s)).toEqual(tacticalPose('E'));
    while (s.battle!.phase === 'FIELD') advanceLive(s, 1000);
    expect(raidPose(s)).toEqual(ISO);
  });

  it('opens the fight framing both fleets whole and tight (owner 2026-12-06: both fleets first, then free)', () => {
    for (const side of ['S', 'E'] as const) {
      const b = live(side).battle!;
      const size = { width: 350, height: 740 };
      const frame = fieldFrame(b, size)!;
      const pose = tacticalPose(side);
      const ships = b.field.ships.filter((u) => u.alive);
      const xs = ships.map((u) => u.x), ys = ships.map((u) => u.y);
      const mid = fieldToWorld(side, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
      // 85° down (owner 2026-12-22): the far half is a touch smaller, so the middle sits a third of a tile off the look.
      expect(Math.hypot(frame.x - mid.x, frame.y - mid.y), side).toBeLessThan(0.5);
      // Every corner of the fleets' box, 2 tiles of room round it, is on the screen (a true 3D camera: by projection).
      const corners = (k: number) => [[Math.min(...xs) - k, Math.min(...ys) - k], [Math.max(...xs) + k, Math.min(...ys) - k], [Math.max(...xs) + k, Math.max(...ys) + k], [Math.min(...xs) - k, Math.max(...ys) + k]] as const;
      const inside = (zoom: number, k: number) => corners(k).every(([x, y]) => {
        const w = fieldToWorld(side, x, y);
        const p = screenOf({ x: frame.x - FIELD, z: frame.y - FIELD, zoom, pose }, size, { x: w.x - FIELD, y: 0, z: w.y - FIELD });
        return p.x >= 0 && p.x <= size.width && p.y >= 0 && p.y <= size.height;
      });
      expect(inside(frame.zoom, 2), side).toBe(true);
      // As near as fits (a little nearer and a corner leaves the screen), but never nearer than 16 tiles across.
      const atNearest = Math.abs(frame.zoom - size.width / 16) < 1e-6;
      expect(atNearest || !inside(frame.zoom * 1.25, 2), side).toBe(true);
      expect(frame.zoom).toBeGreaterThanOrEqual(size.width / (MEYDAN.width + 4) - 1e-9);
    }
    const s = live();
    while (s.battle!.phase === 'FIELD') advanceLive(s, 1000);
    expect(fieldFrame(s.battle!, { width: 350, height: 740 })).toBeNull();
  });
});

/**
 * THE HUD NEVER HIDES THE FIGHT (owner 2026-12-22; GF-13 frame every target, UI-14). The camera framed the whole window,
 * so the rear half of the fleet opened the fight under the cards while the top of the screen stood empty, and the
 * siege opened on a base with no fleet in sight. Each opening now frames the part of the screen the HUD leaves free.
 */
describe('v2 battle view: each opening is framed in the part of the screen the HUD leaves free', () => {
  const size = { width: 350, height: 812 };
  const hud = { top: 32, bottom: 209 };
  /** Every kind of ship a side: the largest fleet a battle holds, what four hangars of the last level carry (4 × 84 = 336; this is 331). */
  const LATE: readonly ShipType[] = ['HOOK', 'MIRROR', 'COLOSSUS'];
  const BIG = SHIP_TYPES.flatMap((s) => sampleShips(s, 1, s === 'SWARM' ? 12 : LATE.includes(s) ? 3 : 4));
  const HOME = [...sampleKm5Garrisons(), { buildingId: 'fh1', ships: SHIP_TYPES.flatMap((s) => sampleShips(s, 1, s === 'SWARM' ? 8 : 3)) }];
  const fight = (side: BaseSide, fleet = FLEET, held = [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }]): LiveRaid => {
    const s = scoutSession({ raidId: 'r', layout, fleet });
    chooseSide(s, side);
    commitWhole(s);
    beginBattle(s, { seed: 7, layout, garrisons: held, formation: 'STANDARD' });
    return s;
  };
  const onScreen = (f: Frame, pose: Pose, at: { x: number; y: number }, of = size) =>
    screenOf({ x: f.x - FIELD, z: f.y - FIELD, zoom: f.zoom, pose }, of, { x: at.x - FIELD, y: 0, z: at.y - FIELD });
  const fieldPoints = (s: LiveRaid) => s.battle!.field.ships.filter((u) => u.alive).map((u) => fieldToWorld(s.side, u.x, u.y));
  const spread = (list: number[]) => ({ lo: Math.min(...list), hi: Math.max(...list) });

  it('the fight: every ship of both fleets stands clear of the cards and the top bar', () => {
    for (const side of BASE_SIDES) {
      const s = fight(side);
      const frame = fieldFrame(s.battle!, size, hud)!;
      for (const p of fieldPoints(s)) {
        const at = onScreen(frame, tacticalPose(side), p);
        expect(at.y, side).toBeGreaterThanOrEqual(hud.top);
        expect(at.y, side).toBeLessThanOrEqual(size.height - hud.bottom);
        expect(at.x, side).toBeGreaterThanOrEqual(0);
        expect(at.x, side).toBeLessThanOrEqual(size.width);
      }
    }
  });

  it('the largest fleets keep their ships readable: in the middle of the free part, never under ten pixels a tile', () => {
    const s = fight('E', BIG, HOME);
    const frame = fieldFrame(s.battle!, size, hud)!;
    // Their depth never takes them under SHIP_PX (10.3); the largest fleet's own width, 31 tiles, asks for 10.07.
    expect(frame.zoom).toBeGreaterThanOrEqual(10);
    const y = spread(fieldPoints(s).map((p) => onScreen(frame, tacticalPose('E'), p).y));
    expect(Math.abs((y.lo + y.hi) / 2 - (hud.top + size.height - hud.bottom) / 2), 'within a pixel, seen from 85°').toBeLessThan(1);
    // What does not fit is less than a ship's row at each end, not half a fleet (a row of the largest, the Colossus: 3 tiles).
    expect(y.hi - (size.height - hud.bottom)).toBeLessThan(3 * frame.zoom);
  });

  /** Owner 2026-12-31: "kamera meydanı dikeyde ortalasın". The keys take only the left corner: the fight stood high on the screen for them. */
  it('stands in the middle between the top bar and the cards, as near as when it kept clear of the keys too', () => {
    const between = { top: 32, bottom: 96 };
    for (const side of BASE_SIDES) {
      const s = fight(side);
      const frame = fieldFrame(s.battle!, size, hud, between)!;
      expect(frame.zoom, side).toBeCloseTo(fieldFrame(s.battle!, size, hud)!.zoom, 9);
      const y = spread(fieldPoints(s).map((p) => onScreen(frame, tacticalPose(side), p).y));
      expect(Math.abs((y.lo + y.hi) / 2 - (between.top + size.height - between.bottom) / 2), side).toBeLessThan(6);
    }
  });

  it('a desk, wide and low, still sees both fleets whole', () => {
    const desk = { width: 1400, height: 900 };
    const s = fight('S', BIG, HOME);
    const frame = fieldFrame(s.battle!, desk, hud)!;
    const y = spread(fieldPoints(s).map((p) => onScreen(frame, tacticalPose('S'), p, desk).y));
    expect(y.lo).toBeGreaterThanOrEqual(hud.top);
    expect(y.hi).toBeLessThanOrEqual(desk.height - hud.bottom);
  });

  it('the line-up: my strip\'s rear stands just over the buttons, at its one nearness, so more of the enemy shows above', () => {
    for (const side of BASE_SIDES) {
      const frame = lineUpFrame(side, size, { top: 70, bottom: 162 });
      expect(frame.zoom).toBeCloseTo(lineUpZoom(size.width), 9);
      const rear = onScreen(frame, tacticalPose(side), fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth));
      expect(rear.x, side).toBeCloseTo(size.width / 2, 6);
      expect(rear.y, side).toBeLessThan(size.height - 162);
      expect(rear.y, side).toBeGreaterThan(size.height - 162 - 20);
      // The front half of the home strip is in sight below the clock.
      expect(onScreen(frame, tacticalPose(side), fieldToWorld(side, MEYDAN.width / 2, MEYDAN.deploy / 2)).y, side).toBeGreaterThan(0);
    }
  });

  /** G-01 (visual audit 2026-12-22): the haul and the clock lay over the very fleet the line-up answers. */
  it('the line-up: the home fleet waits under the clock, not behind it, and the ships stay big enough to tap', () => {
    const clear = { top: 42, bottom: 209 };
    const usual = sampleKm5Garrisons().flatMap((h) => h.ships), largest = HOME.flatMap((h) => h.ships);
    for (const side of BASE_SIDES) for (const formation of ['STANDARD', 'PINCER'] as const) for (const fleet of [usual, largest]) {
      const s = scoutSession({ raidId: 'r', layout, fleet: FLEET, defence: { fleet, formation } });
      chooseSide(s, side);
      confirmSide(s);
      const home = battleSprites(s).filter((u) => u.team === 'DEFENSE');
      const frame = lineUpFrame(side, size, clear, home);
      const ys = home.map((u) => onScreen(frame, tacticalPose(side), u).y);
      expect(frame.zoom).toBeGreaterThanOrEqual(SHIP_PX - 1e-9);
      expect(frame.zoom).toBeLessThanOrEqual(lineUpZoom(size.width) + 1e-9);
      // Whole under the clock, or as far out as a ship may go and the front of it in sight.
      const under = ys.filter((y) => y >= clear.top).length / ys.length;
      expect(under === 1 || Math.abs(frame.zoom - SHIP_PX) < 1e-6, `${side} ${formation} ${String(under)}`).toBe(true);
      expect(under, `${side} ${formation}`).toBeGreaterThan(fleet === usual ? 0.8 : 0.6);
    }
  });

  it('the line-up where the strip is taller than the screen: its middle in the middle of the free part', () => {
    const desk = { width: 1400, height: 900 };
    const frame = lineUpFrame('S', desk, { top: 70, bottom: 170 });
    const mid = onScreen(frame, tacticalPose('S'), fieldToWorld('S', MEYDAN.width / 2, MEYDAN.depth - MEYDAN.deploy / 2), desk);
    expect(Math.abs(mid.y - (70 + 900 - 170) / 2), 'within a pixel, seen from 85°').toBeLessThan(1);
  });

  it('the siege: the fleet that won and the heart of the base it flies at are both in sight, whatever the side', () => {
    const clear = { top: 75, bottom: 235 };
    // Fleets that end their field near enough for both; those that end it farther out are the next test's.
    const early = <T extends { ship: ShipType }>(ships: readonly T[]) => ships.filter((x) => !LATE.includes(x.ship));
    for (const side of BASE_SIDES) {
      const s = fight(side, early(BIG), HOME.map((h) => ({ ...h, ships: early(h.ships) })));
      for (let i = 0; i < 6000 && s.battle!.phase === 'FIELD' && !s.battle!.finished; i++) advanceLive(s, 1000 / 30);
      expect(s.battle!.phase, side).toBe('SIEGE');
      const frame = siegeFrame(s.battle!, size, clear)!;
      const fleet = s.battle!.siege.units.filter((u) => u.alive && u.team === 'ATTACK');
      const middle = { x: fleet.reduce((n, u) => n + u.x, 0) / fleet.length, y: fleet.reduce((n, u) => n + u.y, 0) / fleet.length };
      for (const p of [middle, { x: FIELD, y: FIELD }]) {
        const at = onScreen(frame, ISO, p);
        // The fleet may start nearer the edge than the base's heart: it flies in, the camera stays. Its middle 25 px in
        // (30 before engine v4.2.1, 2026-12-23: this fleet ends its field 2 px nearer the edge).
        expect(at.x, side).toBeGreaterThanOrEqual(p === middle ? 25 : size.width / 5 - 1);
        expect(at.x, side).toBeLessThanOrEqual(size.width - (p === middle ? 25 : size.width / 5 - 1));
        expect(at.y, side).toBeGreaterThanOrEqual(clear.top + 30);
        expect(at.y, side).toBeLessThanOrEqual(size.height - clear.bottom - 30);
      }
      // The base is what the siege is about: its near half fills the picture, the fleet comes in from an edge of it.
      const shown = [0.25, 0.5, 0.75].flatMap((u) => [0.25, 0.5, 0.75].map((v) => onScreen(frame, ISO, { x: u * 2 * FIELD, y: v * 2 * FIELD })))
        .filter((at) => at.x >= 0 && at.x <= size.width && at.y >= clear.top && at.y <= size.height - clear.bottom);
      expect(shown.length, side).toBeGreaterThanOrEqual(6);
      // No farther out than it must, so the buildings stay readable.
      const near = zoomRange(size.width, size.height).min;
      expect(frame.zoom).toBeLessThanOrEqual(near + 1e-9);
      // 0.8 before engine v4.5 (2026-12-25): this fleet ends its field 3 tiles farther back.
      expect(frame.zoom).toBeGreaterThanOrEqual(near * 0.7);
    }
  });

  it('a fleet still too far out for both: the heart of the base stays in sight, the fleet flies in from the edge', () => {
    const clear = { top: 75, bottom: 235 };
    for (const side of BASE_SIDES) {
      const s = fight(side, BIG, HOME);
      for (let i = 0; i < 6000 && s.battle!.phase === 'FIELD' && !s.battle!.finished; i++) advanceLive(s, 1000 / 30);
      for (const u of s.battle!.siege.units) if (u.team === 'ATTACK') { u.x = FIELD + (u.x - FIELD) * 1.35; u.y = FIELD + (u.y - FIELD) * 1.35; }
      const at = onScreen(siegeFrame(s.battle!, size, clear)!, ISO, { x: FIELD, y: FIELD });
      // Not on the edge: the camera stays there for the whole siege, half of it over empty ground (seen 2026-12-22).
      expect(at.x, side).toBeGreaterThanOrEqual(size.width / 5 - 1);
      expect(at.x, side).toBeLessThanOrEqual((size.width * 4) / 5 + 1);
      expect(at.y, side).toBeGreaterThanOrEqual(clear.top + 30);
      expect(at.y, side).toBeLessThanOrEqual(size.height - clear.bottom - 30);
    }
  });

  it('no siege yet, no siege frame', () => {
    expect(siegeFrame(fight('S').battle!, size, hud)).toBeNull();
  });

  /** Owner 2026-12-22: "kamera kapsül füzesine otomatik odaklansın … Füzeye odaklansın ve dursun." */
  it('the liftoff: the cargo rocket stands in the middle of the screen, nearer than the siege, with room over it to climb', () => {
    for (const of of [size, { width: 1400, height: 900 }]) for (const side of BASE_SIDES) {
      const s = fight(side);
      expect(liftoffFrame(s.battle!, of), 'on the field no rocket has come down').toBeNull();
      for (let i = 0; i < 6000 && s.battle!.phase === 'FIELD' && !s.battle!.finished; i++) advanceLive(s, 1000 / 30);
      const frame = liftoffFrame(s.battle!, of)!;
      const spot = rocketSpotOf(side);
      const at = (h: number) => screenOf({ x: frame.x - FIELD, z: frame.y - FIELD, zoom: frame.zoom, pose: ISO }, of, { x: spot.x - FIELD, y: h, z: spot.y - FIELD });
      expect(at(0).x, side).toBeCloseTo(of.width / 2, 6);
      expect(at(0).y, side).toBeCloseTo(of.height / 2, 6);
      expect(frame.zoom).toBeGreaterThan(zoomRange(of.width, of.height).min * 1.3);
      // Whole on the screen on the ground and for the first second and more of its climb, the camera still.
      expect(at(ROCKET_H * SCALE + liftoffAt(1.6).h).y, side).toBeGreaterThan(0);
    }
  });
});

describe('v2 battle view: a jammed ship is marked as jammed', () => {
  it('a ship under an EMP pulse is drawn jammed until it clears', () => {
    const s = live();
    const u = s.battle!.field.ships.find((o) => o.team === 'DEFENSE')!;
    expect(battleSprites(s).find((o) => o.idx === u.idx)!.jammed).toBeFalsy();
    u.jammed = 12;
    expect(battleSprites(s).find((o) => o.idx === u.idx)!.jammed).toBe(true);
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

describe('v2 battle view: what a Shield does, on the ground (owner 2026-12-06: tactics must read by eye)', () => {
  const SHIELDED: FleetShip[] = [...sampleShips('SHIELD', 1, 2), ...sampleShips('SNIPER', 1, 2)];
  it('lining up, each of my placed Shields shows the ground whose fire it draws', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: SHIELDED });
    chooseSide(s, 'S');
    confirmSide(s);
    expect(tauntRings(s)).toEqual([]);
    chooseType(s, 'SHIELD');
    placeAt(s, 10, FRONT + 4);
    placeAt(s, 30, FRONT + 4);
    const rings = tauntRings(s);
    expect(rings).toHaveLength(2);
    for (const r of rings) { expect(r.radius).toBe(TAUNT_RADIUS); expect(r.team).toBe('ATTACK'); }
  });
  it('on the field both sides\' Shields show it; a jammed one does not; in the siege none do', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: SHIELDED });
    commitWhole(s);
    beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SHIELD', 1, 1) }], formation: 'STANDARD' });
    expect(tauntRings(s).map((r) => r.team).sort()).toEqual(['ATTACK', 'ATTACK', 'DEFENSE']);
    const first = s.battle!.field.ships.find((u) => u.ship === 'SHIELD' && u.team === 'ATTACK')!;
    first.jammed = 10;
    expect(tauntRings(s)).toHaveLength(2);
    const at = fieldToWorld('S', first.x, first.y);
    expect(tauntRings(s).some((r) => Math.hypot(r.x - at.x, r.y - at.y) < 1e-9)).toBe(false);
    s.battle!.phase = 'SIEGE';
    expect(tauntRings(s)).toEqual([]);
  });
});

describe('v2 battle view: capsules thrown on the field are seen there', () => {
  it('a field zone is drawn where it lies, in base tiles, with its own start and end', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET, capsules: { RAGE: 1 } });
    commitWhole(s);
    beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 2) }], formation: 'STANDARD' });
    const at = fieldToWorld('S', 20, 25);
    queueBattleCapsules(s.battle!, [{ tick: 0, capsule: 'RAGE', x: at.x, y: at.y }]);
    advanceLive(s, 1000 / 30);
    const zones = battleZones(s);
    expect(zones).toHaveLength(1);
    expect(zones[0]!.x).toBeCloseTo(at.x, 9);
    expect(zones[0]!.y).toBeCloseTo(at.y, 9);
    expect(zones[0]!.endTick).toBeGreaterThan(s.battle!.tick);
  });
});

describe('v2 battle view: the fields drawn on the ground (lab: the arena frame)', () => {
  it('choosing the side: the chosen field and the three other fields to tap', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
    chooseSide(s, 'E');
    expect(fieldFrames(s).map((f) => f.kind).sort()).toEqual(['CHOSEN', 'NEUTRAL', 'OTHER', 'OTHER', 'OTHER']);
  });
  /** Owner 2026-12-09: "Tam ortaya iki bölümü ayıran … bir alan ekle. Buraya kimse filo koyamasın." Seen, hatched. */
  it('the neutral strip between the two sides is drawn on the touched field and while lining up, hatched, the field wide', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
    chooseSide(s, 'E');
    const neutral = fieldFrames(s).find((f) => f.kind === 'NEUTRAL')!;
    const want = [[0, MEYDAN.deploy], [MEYDAN.width, MEYDAN.deploy], [MEYDAN.width, MEYDAN.deploy + MEYDAN.neutral], [0, MEYDAN.deploy + MEYDAN.neutral]]
      .map(([x, y]) => fieldToWorld('E', x!, y!));
    neutral.corners.forEach((c, i) => { expect(c.x).toBeCloseTo(want[i]!.x, 6); expect(c.y).toBeCloseTo(want[i]!.y, 6); });
    confirmSide(s);
    expect(fieldFrames(s).filter((f) => f.kind === 'NEUTRAL')).toHaveLength(1);
    expect(neutralHatch(neutral, 2).length).toBeGreaterThan(10);
    for (const [a, b] of neutralHatch(neutral, 2)) for (const p of [a, b]) {
      const xs = neutral.corners.map((c) => c.x), ys = neutral.corners.map((c) => c.y);
      expect(p.x).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-6);
      expect(p.x).toBeLessThanOrEqual(Math.max(...xs) + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-6);
      expect(p.y).toBeLessThanOrEqual(Math.max(...ys) + 1e-6);
    }
  });
  it('lining up: the chosen field, the neutral strip and my strip on it, nothing else', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
    chooseSide(s, 'E');
    confirmSide(s);
    const frames = fieldFrames(s);
    expect(frames.map((f) => f.kind).sort()).toEqual(['CHOSEN', 'NEUTRAL', 'STRIP']);
    const strip = frames.find((f) => f.kind === 'STRIP')!;
    placeAt(s, 6, FRONT + 2);
    placeAt(s, 40, MEYDAN.depth - 2);
    for (const p of s.places.flatMap((x) => (x ? [x] : []))) {
      const at = fieldToWorld('E', p.x, p.y);
      const xs = strip.corners.map((c) => c.x), ys = strip.corners.map((c) => c.y);
      expect(at.x).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-9);
      expect(at.x).toBeLessThanOrEqual(Math.max(...xs) + 1e-9);
      expect(at.y).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-9);
      expect(at.y).toBeLessThanOrEqual(Math.max(...ys) + 1e-9);
    }
  });
  /** Design audit A8: with a ship in hand its ground stands out; the hatched strip did, and it is where nothing goes. */
  it('my strip stands out while a card or its ship is in hand', () => {
    const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
    expect(stripArmed(s)).toBe(false);
    chooseSide(s, 'E');
    confirmSide(s);
    expect(stripArmed(s)).toBe(true);
    clearChoice(s);
    expect(stripArmed(s)).toBe(false);
    holdOver(s, FLEET[0]!.ship, { x: 20, y: 4 });
    expect(stripArmed(s)).toBe(true);
    expect(stripArmed(live('E'))).toBe(false);
  });
  it('while the fleets fight only their field; in the siege none', () => {
    const s = live('E');
    expect(fieldFrames(s).map((f) => f.kind)).toEqual(['CHOSEN']);
    s.battle!.phase = 'SIEGE';
    expect(fieldFrames(s)).toEqual([]);
  });
});

describe('v2 battle view: choosing the field by touch (owner 2026-12-07)', () => {
  it('choosing, every field is drawn alike with a mark in its very middle (owner 2026-12-07: "alanda ortalanmalı"); touched, it stands out', () => {
    const s = scouted();
    expect(fieldFrames(s).map((f) => f.kind)).toEqual(['OTHER', 'OTHER', 'OTHER', 'OTHER']);
    const marks = fieldMarks(s);
    expect(marks.map((m) => m.side).sort()).toEqual(['E', 'N', 'S', 'W']);
    for (const m of marks) {
      const mid = fieldToWorld(m.side, MEYDAN.width / 2, MEYDAN.depth / 2);
      expect(Math.hypot(m.x - mid.x, m.y - mid.y)).toBeLessThan(0.01);
      expect(m.hot).toBe(false);
    }
    chooseSide(s, 'W');
    expect(fieldFrames(s).map((f) => f.kind).sort()).toEqual(['CHOSEN', 'NEUTRAL', 'OTHER', 'OTHER', 'OTHER']);
    expect(fieldMarks(s).filter((m) => m.hot).map((m) => m.side)).toEqual(['W']);
    confirmSide(s);
    expect(fieldMarks(s)).toEqual([]);
  });
  /** Owner 2026-12-09: the arrows and the foe's fleet ran into one another. */
  it('the arrows lie in the neutral strip, at most 2 tiles into either side\'s, 4 or more clear of a lined-up foe', () => {
    expect(MARK.reach).toBeLessThanOrEqual(MEYDAN.neutral / 2 + 2);
    expect(MEYDAN.neutral / 2 + MEYDAN.setback - MARK.reach).toBeGreaterThanOrEqual(4);
    expect(MARK.reach).toBeCloseTo(MARK.gap + MARK.size * 0.3, 9);
  });
  it('over the battle ground the camera pulls back far enough that a phone sees all four marks; the base alone does not', () => {
    for (const [w, h] of [[350, 740], [390, 844], [412, 915]] as const) {
      const wide = { x: 0, z: 0, zoom: zoomRange(w, h, FIELD_REACH).min, pose: ISO };
      for (const m of fieldMarks(scouted())) {
        // Both ends of the row of chevrons, which runs from the field's middle toward the base.
        const d = Math.hypot(m.x - FIELD, m.y - FIELD);
        for (const k of [-1, 1]) {
          const px = (m.x - FIELD) * (1 + (k * MARK.reach) / d), pz = (m.y - FIELD) * (1 + (k * MARK.reach) / d);
          const p = screenOf(wide, { width: w, height: h }, { x: px, y: 0, z: pz });
          expect(p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h, `${m.side} on ${String(w)}`).toBe(true);
        }
      }
      expect(zoomRange(w, h, FIELD_REACH).min).toBeLessThan(zoomRange(w, h).min);
    }
  });
  it('the line-up camera comes to one fixed nearness, between the widest and the closest view', () => {
    const range = zoomRange(350, 740);
    expect(lineUpZoom(350)).toBeGreaterThan(range.min);
    expect(lineUpZoom(350)).toBeLessThan(range.max);
  });
});

describe('v2 battle view: what is chosen, what is ordered (owner 2026-12-07)', () => {
  it('lining up, a thin ring lies under each chosen ship, a Swarm\'s wider than a Sniper\'s', () => {
    const s = scouted();
    chooseSide(s, 'S');
    confirmSide(s);
    placeAt(s, 10, FRONT + 4);
    chooseType(s, 'SNIPER');
    placeAt(s, 30, FRONT + 4);
    placeAt(s, 36, FRONT + 4);
    expect(chosenRings(s)).toEqual([]);
    tapShip(s, 1);
    tapShip(s, 1);
    tapShip(s, 0);
    const swarm = chosenRings(s);
    expect(swarm).toHaveLength(1);
    const at = fieldToWorld('S', 10, FRONT + 4);
    expect(Math.hypot(swarm[0]!.x - at.x, swarm[0]!.y - at.y)).toBeLessThan(0.01);
    tapShip(s, 1);
    tapShip(s, 1);
    const snipers = chosenRings(s);
    expect(snipers.map((r) => r.k)).toEqual([1, 2]);
    expect(swarm[0]!.radius).toBeGreaterThan(snipers[0]!.radius);
  });
  it('on the base the ring goes with its ship; a lost ship has none', () => {
    const s = live();
    for (let i = 0; i < 6000 && s.battle!.phase !== 'SIEGE'; i++) advanceLive(s, 1000 / 30);
    tapShip(s, 1);
    const ring = chosenRings(s)[0]!;
    const body = s.battle!.siege.units.find((u) => u.alive && u.team === 'ATTACK' && u.drop === 1)!;
    const at = shipsAt(s.battle!).get(body.idx)!;
    expect(Math.hypot(ring.x - at.x, ring.y - at.y)).toBeLessThan(0.01);
    for (const u of s.battle!.siege.units) if (u.drop === 1) u.alive = false;
    expect(chosenRings(s)).toEqual([]);
  });
  it('an order marks its building for 2.5 s, with lines from the ships sent for the first 0.8 s', () => {
    const s = live();
    for (let i = 0; i < 6000 && s.battle!.phase !== 'SIEGE'; i++) advanceLive(s, 1000 / 30);
    tapShip(s, 1);
    const cc = s.battle!.siege.buildings.find((u) => u.id === 'cc')!;
    expect(targetMarks(s)).toEqual([]);
    orderAt(s, 'cc');
    const [mark] = targetMarks(s);
    expect(mark).toMatchObject({ building: 'cc', x: cc.cx, y: cc.cy, age: 0 });
    expect(mark!.from).toHaveLength(1);
    for (let i = 0; i < 30; i++) advanceLive(s, 1000 / 30);
    expect(targetMarks(s)[0]!.from).toEqual([]);
    for (let i = 0; i < 46; i++) advanceLive(s, 1000 / 30);
    expect(targetMarks(s)).toEqual([]);
  });
  it('an order draws one trail of chevrons from the middle of the ships sent to short of the target (owner 2026-12-18: no web of red lines)', () => {
    const mark = { building: 'cc', x: 30, y: 10, height: 3, size: 4, age: 0, from: [{ x: 0, y: 8 }, { x: 0, y: 12 }] };
    const trail = orderTrail(mark);
    expect(trail.dir.x).toBeCloseTo(1);
    expect(trail.dir.y).toBeCloseTo(0);
    expect(trail.points.length).toBeGreaterThan(3);
    expect(trail.points.length).toBeLessThanOrEqual(TRAIL.most);
    for (const p of trail.points) expect(p.y).toBeCloseTo(10);
    // Nearest the target last, short of its edge; evenly spaced.
    const xs = trail.points.map((p) => p.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(xs.at(-1)!).toBeLessThanOrEqual(30 - mark.size * 0.6 + 1e-9);
    expect(xs[1]! - xs[0]!).toBeCloseTo(TRAIL.gap);
    // A target too near, or no ships to start from, has no trail.
    expect(orderTrail({ ...mark, from: [] }).points).toEqual([]);
    expect(orderTrail({ ...mark, from: [{ x: 28, y: 10 }] }).points).toEqual([]);
    // A long way holds no more than the most it draws, packed toward the target.
    expect(orderTrail({ ...mark, x: 400 }).points).toHaveLength(TRAIL.most);
  });
});

/** Savaş kalbi §12 Z1 (owner's phone 2026-12-08: a touched field showed its home fleet as a 10 px heap). */
describe('v2 battle view: a touched field is asked about up close', () => {
  it('frames the home fleet on the touched field, close enough to read it', () => {
    const s = scouted();
    chooseSide(s, 'E');
    const size = { width: 350, height: 760 };
    const f = askFocus(s, size)!;
    const mid = homeMiddle(s) ?? fieldToWorld('E', MEYDAN.width / 2, MEYDAN.depth / 2);
    expect(f.x).toBeCloseTo(mid.x - FIELD, 6);
    expect(f.z).toBeCloseTo(mid.y - FIELD, 6);
    // The owner's phone saw the touched field from the widest view (a 10 px heap); asked about, it is the line-up's nearness.
    expect(f.zoom).toBeGreaterThan(zoomRange(size.width, size.height, FIELD_REACH).min * 2.5);
    expect(f.zoom).toBeCloseTo(lineUpZoom(size.width), 6);
    expect(askFocus(scouted(), size)).toBeNull();
  });
});

/** Savaş kalbi §12 C14: the base's "destroyed %" helps no choice while the fleets fight on the field. */
describe('v2 battle view: the siege score waits for the siege', () => {
  it('is hidden on the field and shown once the siege begins', () => {
    const s = live('E');
    expect(scoreShown(s)).toBe(false);
    while (s.battle!.phase === 'FIELD') advanceLive(s, 1000);
    expect(scoreShown(s)).toBe(true);
    expect(scoreShown(scouted())).toBe(false);
  });
});

/** Owner 2026-12-08: "savaş alanı seçtiğimde düşman filo ters duruyor, bana doğru dönük değil, arkası dönük". */
describe('v2 battle view: the two fleets face each other before the battle', () => {
  it('ours faces the base from its field; theirs faces us, away from the base', () => {
    for (const side of ['N', 'E', 'S', 'W'] as const) {
      const field = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth / 2);
      const toBase = { x: FIELD - field.x, y: FIELD - field.y };
      const nose = (team: 'ATTACK' | 'DEFENSE') => { const yaw = lineUpYaw(side, team); return { x: Math.sin(yaw), y: Math.cos(yaw) }; };
      const ours = nose('ATTACK'), theirs = nose('DEFENSE');
      expect(ours.x * toBase.x + ours.y * toBase.y, side).toBeGreaterThan(0);
      expect(theirs.x * toBase.x + theirs.y * toBase.y, side).toBeLessThan(0);
    }
  });
});
