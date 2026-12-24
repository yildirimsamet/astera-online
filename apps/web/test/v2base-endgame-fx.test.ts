import { describe, expect, it } from 'vitest';
import {
  AVENGE, CABLE, FIELD_ROLE, MEYDAN, RUN_UP, SIEGE, SWEEP, createSiege, deployShip, fieldToWorld, sampleKm5Base, sampleShips, type FieldEvent, type FleetShip,
} from '@astera/rules/siege2d';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { battleCables, battleCharges, battleSprites, fieldMoments } from '../src/v2base/battleView.js';
import { battleCues } from '../src/v2base/battleSound.js';
import { jetsOf } from '../src/v2base/exhaust.js';
import { beginBattle, chooseSide, commitPlan, scoutSession, type LiveRaid } from '../src/v2base/liveRaid.js';
import { SHIP_H, cableMotes, chargeMotes, motesOf, shakeOf, type Place } from '../src/v2base/siegeFx.js';
import { SiegeWatcher, unitSprites, type SiegeMoment } from '../src/v2base/siegeView.js';

/**
 * THE MID AND END GAME IN SIGHT (docs/orta-son-oyun-savas-plani-2026-12-24.md §6): whatever the Hook, the Mirror, the
 * Colossus and the six parts do in the rules is told by a moment of its own, on the field and at the base, so the player
 * sees why the fight turned.
 */
const FLEET: FleetShip[] = [...sampleShips('HOOK', 1, 1), ...sampleShips('MIRROR', 1, 1), ...sampleShips('COLOSSUS', 1, 1), ...sampleShips('SNIPER', 1, 1)];
const layout = sampleKm5Base();

function live(): LiveRaid {
  const s = scoutSession({ raidId: 'r', layout, fleet: FLEET });
  chooseSide(s, 'E');
  commitPlan(s);
  beginBattle(s, { seed: 4, layout, garrisons: [{ buildingId: 'fh1', ships: [...sampleShips('SNIPER', 1, 2), ...sampleShips('COLOSSUS', 1, 1)] }], formation: 'STANDARD' });
  return s;
}
const told = (s: LiveRaid, ...events: FieldEvent[]): SiegeMoment[] => fieldMoments(s.battle!, events);
const at = (s: LiveRaid, idx: number): { x: number; y: number } => { const u = s.battle!.field.ships[idx]!; return fieldToWorld('E', u.x, u.y); };
const idxOf = (s: LiveRaid, ship: string, team: 'ATTACK' | 'DEFENSE' = 'ATTACK'): number => s.battle!.field.ships.find((u) => u.ship === ship && u.team === team)!.idx;
const place = (x: number, y: number): Place => ({ x, y, h: SHIP_H, yaw: 0, width: 2 });
const near = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

describe('the field tells each new act', () => {
  it('a cable biting, a ricochet, a shot sent back, a plate spent, a leap: each between the ships it is between', () => {
    const s = live();
    const hook = idxOf(s, 'HOOK'), mirror = idxOf(s, 'MIRROR'), sniper = idxOf(s, 'SNIPER'), foe = idxOf(s, 'SNIPER', 'DEFENSE'), big = idxOf(s, 'COLOSSUS', 'DEFENSE');
    const [bite, bounce, back, plate, leap, share, rage] = told(s,
      { kind: 'HOOKED', by: hook, to: foe, ticks: 90 },
      { kind: 'RICOCHET', by: sniper, from: foe, to: big, flight: 6 },
      { kind: 'REFLECT', by: mirror, to: foe, flight: 15 },
      { kind: 'PLATE', by: sniper, to: foe, left: 1 },
      { kind: 'EVADE', by: sniper },
      { kind: 'TETHER', from: foe, to: big, amount: 9 },
      { kind: 'AVENGE', by: sniper, to: foe });
    expect(bite).toMatchObject({ kind: 'HOOKED', by: 'HOOK', from: hook, to: foe });
    // it leaves the hull it struck, not the gun
    expect(bounce).toMatchObject({ kind: 'BOUNCE', by: 'SNIPER', from: foe, to: big, flight: 6 / MEYDAN.tickRate, foe: false });
    expect(near({ x: bounce!.x0, y: bounce!.y0 }, at(s, foe))).toBeLessThan(1e-9);
    expect(back).toMatchObject({ kind: 'REFLECT', by: 'MIRROR', from: mirror, to: foe, flight: 0.5, foe: false });
    expect(plate).toMatchObject({ kind: 'PLATE', to: foe });
    expect(leap).toMatchObject({ kind: 'EVADE', by: 'SNIPER', from: sniper });
    expect(share).toMatchObject({ kind: 'SHARE', from: foe, to: big });
    expect(rage).toMatchObject({ kind: 'AVENGE', by: 'SNIPER', from: sniper, to: foe });
  });

  it('a hurt ship tells each partner once a look, however many blows it shared', () => {
    const s = live();
    const foe = idxOf(s, 'SNIPER', 'DEFENSE'), big = idxOf(s, 'COLOSSUS', 'DEFENSE');
    expect(told(s, { kind: 'TETHER', from: foe, to: big, amount: 3 }, { kind: 'TETHER', from: foe, to: big, amount: 4 })).toHaveLength(1);
  });

  it('a sweep runs the arc the rules struck, from the end they strike first, on either side of the field', () => {
    const s = live();
    for (const team of ['ATTACK', 'DEFENSE'] as const) {
      const by = idxOf(s, 'COLOSSUS', team), u = s.battle!.field.ships[by]!;
      const [m] = told(s, { kind: 'SWEEP', by, face: u.face, reach: 20, ticks: 24 });
      expect(m).toMatchObject({ kind: 'SWEEP', by: 'COLOSSUS', from: by, reach: 20, flight: 0.8, foe: team === 'DEFENSE' });
      const way = team === 'ATTACK' ? 1 : -1;
      const first = fieldToWorld('E', u.x + Math.cos(u.face - (way * SWEEP.arc) / 2) * 20, u.y + Math.sin(u.face - (way * SWEEP.arc) / 2) * 20);
      const from = m!.arc![0];
      expect(near({ x: m!.x0 + Math.cos(from) * 20, y: m!.y0 + Math.sin(from) * 20 }, first)).toBeLessThan(1e-6);
      expect(Math.abs(m!.arc![1] - from)).toBeCloseTo(SWEEP.arc, 9);
    }
  });

  it('a well closing strikes where it lay', () => {
    const s = live();
    const by = idxOf(s, 'SNIPER'), p = fieldToWorld('E', 20, 30);
    expect(told(s, { kind: 'CRUSH', by, x: 20, y: 30 })[0]).toMatchObject({ kind: 'CRUSH', x0: p.x, y0: p.y });
  });
});

describe('what lasts is drawn for as long as it lasts', () => {
  it('a cable runs from the Hook to the ship on it, and is gone with it', () => {
    const s = live(), f = s.battle!.field;
    const hook = idxOf(s, 'HOOK'), foe = idxOf(s, 'SNIPER', 'DEFENSE');
    expect(battleCables(s)).toEqual([]);
    f.cables.push({ by: hook, to: foe, until: f.tick + 30 });
    expect(battleCables(s)).toEqual([{ by: hook, to: foe, foe: false }]);
  });

  it('a Colossus shows the arc it is about to sweep while it charges, filling as it does', () => {
    const s = live(), u = s.battle!.field.ships[idxOf(s, 'COLOSSUS', 'DEFENSE')]!;
    expect(battleCharges(s)).toEqual([]);
    const whole = (FIELD_ROLE.COLOSSUS.aim ?? 0) * MEYDAN.tickRate;
    u.aiming = whole / 2;
    const [c] = battleCharges(s);
    expect(c).toMatchObject({ idx: u.idx, foe: true });
    expect(c!.done).toBeCloseTo(0.5, 1);
    expect(Math.abs(c!.arc[1] - c!.arc[0])).toBeCloseTo(SWEEP.arc, 9);
    // the wedge is drawn on the deck, its two edges out to the reach, and more of it lit later on
    const lit = (done: number): number => chargeMotes([{ ...c!, done }], 0).length;
    expect(lit(0.9)).toBeGreaterThan(lit(0.1));
    expect(chargeMotes([c!], 0).every((h) => h.mote.ground)).toBe(true);
  });

  it('a cable is drawn taut between the two hulls, its links shorter in number the nearer they are', () => {
    const run = (gap: number): number => cableMotes([{ by: 0, to: 1, foe: false }], (i) => (i === 0 ? place(10, 10) : place(10 + gap, 10)), 0).length;
    expect(run(12)).toBeGreaterThan(run(6));
    expect(cableMotes([{ by: 0, to: 1, foe: false }], () => undefined, 0)).toEqual([]);
  });

  it('a loaded blow shows in the engines: a full run-up, or enough of its side fallen', () => {
    const s = live(), u = s.battle!.field.ships[idxOf(s, 'SNIPER')]!;
    const drawn = () => battleSprites(s).find((x) => x.idx === u.idx)!;
    expect(drawn().charged).toBeUndefined();
    u.runUpPct = 80; u.run = RUN_UP.tiles;
    expect(drawn().charged).toBe(true);
    u.run = RUN_UP.tiles / 2;
    expect(drawn().charged).toBeUndefined();
    u.avengePct = 100; u.grief = AVENGE.pips;
    expect(drawn().charged).toBe(true);
    const length = (charged: boolean): number => jetsOf({ idx: 0, ship: 'HUNTER', x: 0, y: 0, team: 'ATTACK', ...(charged ? { charged: true } : {}) }, 0, 2, 0)[0]!.length;
    expect(length(true)).toBeGreaterThan(length(false) * 1.3);
  });
});

describe('the base tells them too', () => {
  const siege = () => {
    const s = createSiege({ layout: sampleKm5Base(), seed: 1 });
    FLEET.forEach((f, k) => { deployShip(s, { ship: f.ship, level: 1, x: 4 + k * 3, y: 2 }); });
    const w = new SiegeWatcher();
    w.observe(s);
    s.tick++;
    return { s, w };
  };

  it('a blow hopping on, a shot sent back into its gun, a sweep over the buildings', () => {
    const { s, w } = siege();
    const [hook, mirror, colossus, sniper] = s.units;
    const [a, b] = s.buildings;
    const gun = s.buildings.find((x) => x.isDefense)!;
    sniper!.hop = { tick: s.tick, from: a!.idx, to: b!.idx };
    mirror!.sentBack = { tick: s.tick, to: gun.idx };
    colossus!.swept = { tick: s.tick, face: 1 };
    colossus!.cooldown = 10;
    colossus!.target = { kind: 'BUILDING', idx: a!.idx };
    s.tick++;
    const seen = w.observe(s);
    expect(seen).toContainEqual(expect.objectContaining({ kind: 'BOUNCE', by: 'SNIPER', x0: a!.cx, y0: a!.cy, x1: b!.cx, y1: b!.cy }));
    expect(seen).toContainEqual(expect.objectContaining({ kind: 'REFLECT', by: 'MIRROR', from: mirror!.idx, x1: gun.cx, y1: gun.cy }));
    expect(seen.filter((m) => m.kind === 'SWEEP')).toHaveLength(1);
    // the beam is the blow: no second shot is drawn under it
    expect(seen.some((m) => m.kind === 'BLOW' && m.by === 'COLOSSUS')).toBe(false);
    // told once
    s.tick++;
    expect(w.observe(s).some((m) => m.kind === 'BOUNCE' || m.kind === 'REFLECT' || m.kind === 'SWEEP')).toBe(false);
    expect(hook!.ship).toBe('HOOK');
  });

  it('a plate spent, a leap, a gun held on the cable, a Colossus charging', () => {
    const { s, w } = siege();
    const [hook, , colossus, sniper] = s.units;
    sniper!.plates = 2; sniper!.evadeAt = 35;
    w.observe(s);
    sniper!.plates = 1; sniper!.dash = 10; sniper!.evadeAt = 0;
    const seen = w.observe(s);
    expect(seen).toContainEqual(expect.objectContaining({ kind: 'PLATE', to: sniper!.idx }));
    expect(seen).toContainEqual(expect.objectContaining({ kind: 'EVADE', from: sniper!.idx }));
    const live0 = live(), battle = live0.battle!;
    battle.phase = 'SIEGE';
    battle.siege = s;
    const gun = s.buildings.find((x) => x.isDefense)!;
    gun.held = { by: hook!.idx, until: s.tick + CABLE.holdSeconds * SIEGE.tickRate };
    expect(battleCharges(live0)).toEqual([]);
    colossus!.target = { kind: 'BUILDING', idx: gun.idx };
    colossus!.placedFor = gun.idx;
    colossus!.cooldown = 10;
    expect(battleCables(live0)).toEqual([{ by: hook!.idx, at: { x: gun.cx, y: gun.cy }, foe: false }]);
    expect(battleCharges(live0)).toHaveLength(1);
    sniper!.runUpPct = 80; sniper!.run = RUN_UP.siegeTiles;
    expect(unitSprites(s).find((u) => u.idx === sniper!.idx)!.charged).toBe(true);
  });
});

describe('each act has a picture, and the loud ones a sound', () => {
  const between = { by: 'SNIPER', from: 0, to: 1, x0: 10, y0: 10, x1: 16, y1: 10, flight: 0.4 } as const;
  const where = (idx: number): Place => (idx === 0 ? place(10, 10) : place(16, 10));

  it('every ship type has a blow to draw', () => {
    for (const by of SHIP_TYPES) expect(motesOf({ ...between, kind: 'BLOW', by }, where).length, by).toBeGreaterThan(0);
  });

  it('a ricochet and a shot sent back fly for as long as the rules fly them', () => {
    for (const kind of ['BOUNCE', 'REFLECT'] as const) {
      const flies = motesOf({ ...between, kind }, where).filter((m) => m.to[0] === 16 && m.from[0] < 16);
      expect(flies.length, kind).toBeGreaterThan(0);
      for (const m of flies) expect(m.delay + m.life, kind).toBeCloseTo(0.4, 6);
    }
  });

  it('a sweep moves its beam from one edge of the arc to the other over its time', () => {
    const beams = motesOf({ kind: 'SWEEP', by: 'COLOSSUS', from: 0, x0: 10, y0: 10, x1: 20, y1: 10, reach: 10, arc: [-0.6, 0.6], flight: 0.8 }, () => undefined).filter((m) => m.reach === 'BEAM');
    const angle = (m: (typeof beams)[number]): number => Math.atan2(m.to[1] - 10, m.to[0] - 10);
    expect(beams.length).toBeGreaterThan(10);
    const ordered = [...beams].sort((a, b) => a.delay - b.delay);
    expect(angle(ordered[0]!)).toBeCloseTo(-0.6, 1);
    expect(angle(ordered.at(-1)!)).toBeCloseTo(0.6, 1);
    expect(Math.max(...beams.map((m) => m.delay))).toBeLessThanOrEqual(0.8);
  });

  it('the rest are drawn where they happen, and the big two shake the view', () => {
    for (const kind of ['HOOKED', 'CRUSH', 'PLATE', 'SHARE', 'EVADE', 'AVENGE'] as const) expect(motesOf({ ...between, kind }, where).length, kind).toBeGreaterThan(0);
    expect(shakeOf({ ...between, kind: 'SWEEP' })).toBeGreaterThan(0);
    expect(shakeOf({ ...between, kind: 'CRUSH' })).toBeGreaterThan(0);
    expect(shakeOf({ ...between, kind: 'BOUNCE' })).toBe(0);
    for (const kind of ['HOOKED', 'REFLECT', 'SWEEP', 'CRUSH', 'BOUNCE', 'PLATE'] as const) expect(battleCues([{ ...between, kind }], () => 0), kind).toHaveLength(1);
    // a share of a blow passes with every hit: it is seen, not heard
    expect(battleCues([{ ...between, kind: 'SHARE' }], () => 0)).toEqual([]);
  });
});
