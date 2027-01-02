import { describe, expect, it } from 'vitest';
import { SWEEP, createSiege, deployShip, sampleKm5Base, sampleShips, stepSiege, type SiegeEvent, type SiegeMark, type SiegeState } from '@astera/rules/siege2d';
import type { LayoutItem, ShipType } from '@astera/rules/base2d';
import { firstStrikes } from '../src/v2base/battleView.js';
import { battleCues } from '../src/v2base/battleSound.js';
import { flashesOf } from '../src/v2base/battleLight.js';
import { motesOf, type Mote } from '../src/v2base/siegeFx.js';
import { SiegeWatcher, fieldItems, fieldKey, siegeMoments, strikeSpot, type SiegeMoment } from '../src/v2base/siegeView.js';
import { advanceLive, beginBattle, chooseSide, scoutSession, takeSiegeEvents } from '../src/v2base/liveRaid.js';
import { commitWhole } from './wholeFleet.js';

/**
 * The siege strikes as the field does (owner 2026-12-29: "Kuşatma aşamasını Meydandaki yapıya çevir",
 * docs/kusatma-atis-plani-2026-12-29.md): one blow, one flight, one landing, each told when the engine says it happens.
 */
const none = () => undefined;
const unit = (idx: number): SiegeMark => ({ kind: 'UNIT', idx });
const house = (idx: number): SiegeMark => ({ kind: 'BUILDING', idx });
const TILE = 12 * 42 + 7;
const wall: SiegeMark = { kind: 'WALL', idx: TILE };

function siege(...ships: ShipType[]): SiegeState {
  const s = createSiege({ layout: sampleKm5Base(), seed: 1 });
  ships.forEach((ship, k) => { deployShip(s, { ship, level: 3, x: 4 + k * 3, y: 2 }); });
  return s;
}
const store = (s: SiegeState) => s.buildings.find((b) => !b.isDefense)!;
const gunOf = (s: SiegeState) => s.buildings.find((b) => b.isDefense && b.revealed)!;
const told = (s: SiegeState, ...events: SiegeEvent[]): SiegeMoment[] => siegeMoments(s, events);
const shot = (by: SiegeMark, to: SiegeMark, more: Partial<Extract<SiegeEvent, { kind: 'SHOT' }>> = {}): SiegeEvent => ({ kind: 'SHOT', by, to, flight: 9, stop: null, burst: 0, ...more });
const hit = (by: SiegeMark | null, to: SiegeMark, amount: number, absorbed = 0): SiegeEvent => ({ kind: 'HIT', by, x: 1, y: 2, to, amount, absorbed });

describe('a blow of the siege flies', () => {
  it('a ship\'s, to its own spot on the building, to a wall piece, to a ship; its landing is told apart', () => {
    const s = siege('SNIPER', 'SWARM');
    const b = store(s), u = s.units[0]!;
    const from = { by: 'SNIPER', from: 0, x0: u.x, y0: u.y, flight: 0.3, hurtApart: true };
    expect(told(s, shot(unit(0), house(b.idx)))).toEqual([{ kind: 'BLOW', ...from, ...strikeSpot(b, 0) }]);
    expect(told(s, shot(unit(0), wall))).toEqual([{ kind: 'BLOW', ...from, x1: 7.5, y1: 12.5 }]);
    expect(told(s, shot(unit(0), unit(1)))).toEqual([{ kind: 'BLOW', ...from, to: 1, x1: s.units[1]!.x, y1: s.units[1]!.y }]);
  });

  it('a gun\'s, and one a barrier will stop ends there: on the Shield that takes it, or at the dome\'s edge', () => {
    const s = siege('HUNTER', 'SHIELD', 'GUARDIAN');
    const gun = gunOf(s), [hunter, shield] = s.units;
    const from = { kind: 'SHOT', by: gun.type, id: gun.id, x0: gun.cx, y0: gun.cy, flight: 0.3, hurtApart: true };
    expect(told(s, shot(house(gun.idx), unit(0)))).toEqual([{ ...from, to: 0, x1: hunter!.x, y1: hunter!.y }]);
    expect(told(s, shot(house(gun.idx), unit(0), { stop: { by: 1, x: 6.8, y: 2.4 } }))).toEqual([{ ...from, to: 1, x1: shield!.x, y1: shield!.y, blocked: true }]);
    expect(told(s, shot(house(gun.idx), unit(0), { stop: { by: 2, x: 9, y: 5 } }))).toEqual([{ ...from, x1: 9, y1: 5, blocked: true }]);
  });

  it('the barrier lights as the round comes on it, not some time after', () => {
    const s = siege('HUNTER', 'SHIELD', 'GUARDIAN');
    const shield = s.units[1]!, guardian = s.units[2]!;
    const [onShield, onDome] = told(s, { kind: 'BLOCK', by: 1, from: { x: 20, y: 20 }, x: 6.8, y: 2.4 }, { kind: 'BLOCK', by: 2, from: { x: 20, y: 20 }, x: 9, y: 5 });
    expect(onShield).toEqual({ kind: 'GUARD', by: 'SHIELD', to: 1, x0: 20, y0: 20, x1: shield.x, y1: shield.y, foe: false });
    expect(onDome).toEqual({ kind: 'GUARD', by: 'GUARDIAN', x0: 20, y0: 20, x1: 9, y1: 5, foe: false, dome: guardian.dome });
    expect(battleCues([onShield!], () => 0)[0]!.delay).toBeUndefined();
  });

  it('a heavy gun\'s aim is told on what it aims at, for as long as it aims', () => {
    const s = siege('SNIPER');
    const u = s.units[0]!, b = store(s);
    u.target = { kind: 'BUILDING', idx: b.idx };
    const [aim] = told(s, { kind: 'AIM', by: 0, ticks: 15 });
    expect(aim).toEqual({ kind: 'AIM', by: 'SNIPER', from: 0, x0: u.x, y0: u.y, ...strikeSpot(b, 0), aim: 0.5, foe: false });
    expect(motesOf(aim!, none).map((m) => m.art)).toEqual(['LOCK']);
    u.target = null;
    expect(told(s, { kind: 'AIM', by: 0, ticks: 15 })).toEqual([]);
  });
});

describe('where it lands it is told as it lands', () => {
  it('on a building: whose, where it struck, how much, and how hard by the blow\'s own strength', () => {
    const s = siege('SNIPER');
    const b = store(s);
    expect(told(s, hit(unit(0), house(b.idx), 50))).toEqual([
      { kind: 'HIT', by: 'SNIPER', from: 0, id: b.id, size: Math.max(b.w, b.h), x0: 1, y0: 2, ...strikeSpot(b, 0), amount: 50, weight: 0.25, foe: false },
    ]);
  });

  it('on a wall piece; a Bomber\'s blow there counts no number, for it is far more than the piece had', () => {
    const s = siege('BOMBER');
    const [m] = told(s, hit(unit(0), wall, 900));
    expect(m).toEqual({ kind: 'HIT', by: 'BOMBER', from: 0, wall: true, x0: 1, y0: 2, x1: 7.5, y1: 12.5, amount: 900, weight: 1, foe: false });
    expect(m!.an).toBeUndefined();
  });

  it('on a ship: by the share of its health; a round its armour kept two fifths of glances, as on the field', () => {
    const s = siege('SWARM');
    const u = s.units[0]!, gun = gunOf(s);
    const at = { by: gun.type, to: 0, x0: 1, y0: 2, x1: u.x, y1: u.y, foe: true };
    expect(told(s, hit(house(gun.idx), unit(0), u.maxHp / 4, 1))).toEqual([{ kind: 'HIT', ...at, amount: u.maxHp / 4, weight: 0.25 }]);
    const [glance] = told(s, hit(house(gun.idx), unit(0), 30, 20));
    expect(glance).toMatchObject({ kind: 'DEFLECT', ...at, amount: 30, share: 0.6 });
  });

  it('a Lancer\'s, a Bomber\'s and a Colossus\'s blow is a big one, told as a number', () => {
    const s = siege('LANCER', 'BOMBER', 'COLOSSUS', 'SWARM');
    const b = store(s);
    expect(told(s, ...[0, 1, 2, 3].map((k) => hit(unit(k), house(b.idx), 80))).map((m) => m.an)).toEqual(['LANCE', 'BOMB', 'SWEEP', undefined]);
  });

  it('an Assassin\'s first blow on the base is its first strike', () => {
    const s = siege('ASSASSIN');
    const b = store(s);
    const seen = new Set<number>(), armed = new Set<number>();
    const [, first] = firstStrikes(seen, armed, told(s, shot(unit(0), house(b.idx)), hit(unit(0), house(b.idx), 80)));
    expect(first!.first).toBe(true);
    expect(motesOf(first!, none).some((m) => m.art === 'CRESCENT')).toBe(true);
    const [, second] = firstStrikes(seen, armed, told(s, shot(unit(0), house(b.idx)), hit(unit(0), house(b.idx), 45)));
    expect(second!.first).toBeUndefined();
  });

  it('what a trap or a capsule took is drawn by its own fire, not by a round that never flew', () => {
    const s = siege('SWARM');
    const b = store(s);
    const seen = told(s, hit(null, unit(0), 12), hit(null, house(b.idx), 90));
    expect(seen).toEqual([{ kind: 'HIT', id: b.id, size: Math.max(b.w, b.h), x0: 1, y0: 2, x1: b.cx, y1: b.cy }]);
    expect(motesOf(seen[0]!, none)).toEqual([]);
  });

  it('a wreck\'s shrapnel is its own, and what it tore', () => {
    const s = siege('SWARM');
    const u = s.units[0]!, b = store(s);
    const [burst, torn] = told(s, { kind: 'SHRAPNEL', by: 0, radius: 2 }, { kind: 'HIT', by: null, x: u.x, y: u.y, to: house(b.idx), amount: 40, absorbed: 0 });
    expect(burst).toEqual({ kind: 'SHRAPNEL', by: 'SWARM', x0: u.x, y0: u.y, x1: u.x, y1: u.y, reach: 2 });
    expect(torn).toMatchObject({ kind: 'HIT', by: 'SWARM', from: 0, id: b.id, an: 'WRECK', amount: 40 });
  });

  it('a hop, a shot sent back, a shared blow and a sweep, each for as long as the engine flies it', () => {
    const s = siege('SNIPER', 'MIRROR', 'COLOSSUS', 'SWARM');
    const a = store(s), b = s.buildings.find((x) => x !== a)!, gun = gunOf(s);
    const [bounce, back, sweep, ...shares] = told(s,
      { kind: 'RICOCHET', by: 0, from: a.idx, to: b.idx, flight: 6 }, { kind: 'REFLECT', by: 1, to: gun.idx, flight: 12 }, { kind: 'SWEEP', by: 2, face: 1, ticks: 24 },
      { kind: 'TETHER', from: 0, to: 3, amount: 4 }, { kind: 'TETHER', from: 0, to: 3, amount: 4 });
    expect(bounce).toMatchObject({ kind: 'BOUNCE', by: 'SNIPER', x0: a.cx, y0: a.cy, x1: b.cx, y1: b.cy, flight: 0.2 });
    expect(back).toMatchObject({ kind: 'REFLECT', by: 'MIRROR', from: 1, x1: gun.cx, y1: gun.cy, flight: 0.4 });
    expect(sweep).toMatchObject({ kind: 'SWEEP', by: 'COLOSSUS', from: 2, flight: 0.8, arc: [1 - SWEEP.arc / 2, 1 + SWEEP.arc / 2] });
    expect(shares).toHaveLength(1);
    expect(shares[0]).toMatchObject({ kind: 'SHARE', from: 0, to: 3 });
  });

  it('the watcher tells no blow of its own: nothing is drawn twice', () => {
    const s = siege('SWARM');
    const w = new SiegeWatcher();
    w.observe(s);
    const gun = gunOf(s), u = s.units[0]!;
    gun.cooldown = 20; gun.targetIdx = 0;
    u.cooldown = 30; u.hp -= 1; u.target = { kind: 'BUILDING', idx: gun.idx };
    gun.hp -= 5;
    s.walls[s.walls.findIndex((hp) => hp > 0)]! -= 1;
    expect(w.observe(s)).toEqual([]);
  });
});

describe('how it looks and sounds', () => {
  const s = siege('SNIPER', 'SHREDDER');
  const b = store(s), gun = gunOf(s);
  const size = (motes: readonly Mote[], art: Mote['art']) => Math.max(0, ...motes.filter((m) => m.art === art).map((m) => m.size[1]));
  const end = (m: Mote) => m.delay + m.life;

  it('every gun\'s round is in the air as long as the engine flies it, and leaves the hull\'s hurt to its landing', () => {
    for (const by of ['BASTION', 'HARPOON', 'THORN', 'MORTAR']) {
      const motes = motesOf({ kind: 'SHOT', by, id: 'g', to: 0, x0: 20, y0: 20, x1: 10, y1: 12, flight: 0.5, hurtApart: true }, none);
      const flying = motes.filter((m) => m.to[0] === 10 && m.to[1] === 12 && !(m.from[0] === 10 && m.from[1] === 12));
      expect(flying.length, by).toBeGreaterThan(0);
      for (const m of flying) expect(end(m), by).toBeCloseTo(0.5, 6);
      expect(motes.some((m) => m.art === 'HULL'), by).toBe(false);
      // Ground landing-zone telegraph rings (e.g. Mortar) start at delay 0 while air impacts wait for arrival.
      for (const m of motes.filter((x) => x.from[0] === 10 && x.from[1] === 12 && !x.ground)) expect(m.delay, by).toBeGreaterThanOrEqual(0.5);
    }
  });

  it('an Arc Pylon gathers its charge, then the bolt jumps as it strikes', () => {
    const motes = motesOf({ kind: 'SHOT', by: 'ARC_PYLON', id: 'g', to: 0, x0: 20, y0: 20, x1: 10, y1: 12, flight: 0.3, hurtApart: true }, none);
    const jump = motes.find((m) => m.reach === 'BEAM')!;
    expect(jump.delay).toBeCloseTo(0.3, 6);
    expect(motes.some((m) => m.from[0] === 20 && m.delay === 0 && Math.abs(end(m) - 0.3) < 0.05)).toBe(true);
    const cue = battleCues([{ kind: 'SHOT', by: 'ARC_PYLON', id: 'g', x0: 20, y0: 20, x1: 10, y1: 12, flight: 0.3 }], () => 0)[0]!;
    expect(cue).toMatchObject({ cue: 'zap', delay: 0.3 });
  });

  it('a mortar shell bursts where it came down, dust off the ground; on a dome, in the air', () => {
    const [burst] = told(s, { kind: 'BURST', by: house(gun.idx), x: 9, y: 8, radius: 1.5, stopped: false });
    expect(burst).toEqual({ kind: 'BURST', by: gun.type, x0: 9, y0: 8, x1: 9, y1: 8, reach: 1.5 });
    const ground = motesOf(burst!, none);
    expect(ground.some((m) => m.art === 'BOOM')).toBe(true);
    expect(ground.some((m) => m.art === 'SMOKE' && m.from[2] < 0.2)).toBe(true);
    // the ring on the ground is the shell's reach, no more
    expect(ground.find((m) => m.art === 'WAVE')!.size[1]).toBeCloseTo(3, 6);
    const [onDome] = told(s, { kind: 'BURST', by: house(gun.idx), x: 9, y: 8, radius: 1.5, stopped: true });
    const air = motesOf(onDome!, none);
    expect(air.some((m) => m.art === 'BOOM')).toBe(true);
    expect(air.some((m) => m.ground || m.from[2] < 0.2)).toBe(false);
    expect(flashesOf(burst!, none)).toHaveLength(1);
    expect(battleCues([burst!], () => 0)[0]!.cue).toBe('blast');
    // a Bomber's burst is drawn by the shot that made it, as on the field
    expect(told(s, { kind: 'BURST', by: unit(0), x: 9, y: 8, radius: 1.5, stopped: false })).toEqual([]);
  });

  it('a blow on a building pops where it struck, bigger the harder it hit, and throws the plate back at the gun', () => {
    const at = strikeSpot(b, 0);
    const of = (amount: number) => motesOf({ ...told(s, hit(unit(0), house(b.idx), amount))[0]!, x0: at.x1 - 10, y0: at.y1 }, none);
    const [light, middle, heavy] = [of(10), of(40), of(120)];
    expect(size(light, 'HULL')).toBeGreaterThan(0);
    expect(size(middle, 'HULL')).toBeGreaterThan(size(light, 'HULL'));
    expect(size(heavy, 'HULL')).toBeGreaterThan(size(middle, 'HULL'));
    for (const motes of [light, middle, heavy]) {
      const bits = motes.filter((m) => m.art === 'STREAK');
      expect(bits.length).toBeGreaterThan(0);
      for (const m of bits) expect(m.to[0], 'thrown back the way the blow came').toBeLessThan(m.from[0]);
    }
    // dust only off a heavy one: a crowd of light guns must not bury the building (owner 2026-12-06)
    expect(light.some((m) => m.art === 'SMOKE')).toBe(false);
    expect(heavy.some((m) => m.art === 'SMOKE')).toBe(true);
  });

  it('a blow on a wall piece flickers its field and pops by its strength', () => {
    const motes = motesOf(told(s, hit(unit(0), wall, 40))[0]!, none);
    expect(motes.some((m) => m.art === 'ELECTRIC')).toBe(true);
    expect(motes.some((m) => m.art === 'HULL')).toBe(true);
    expect(motes.every((m) => Math.abs(m.from[0] - 7.5) < 0.6 && Math.abs(m.from[1] - 12.5) < 0.6)).toBe(true);
  });

  it('a building rings as it is struck, a hard blow buckles it; a ship is heard as on the field', () => {
    const cue = (m: SiegeMoment | undefined) => battleCues([m!], () => 0)[0]?.cue;
    expect(cue(told(s, hit(unit(0), house(b.idx), 20))[0])).toBe('hitMetal');
    expect(cue(told(s, hit(unit(0), wall, 20))[0])).toBe('hitMetal');
    expect(cue(told(s, hit(unit(0), house(b.idx), 60))[0])).toBe('hitHeavy');
    expect(cue(told(s, hit(house(gun.idx), unit(0), 1))[0])).toBeUndefined();
  });
});

describe('the live raid keeps the siege\'s news for the picture', () => {
  it('every step\'s, however many a frame ran, once', () => {
    const layout = sampleKm5Base();
    const live = scoutSession({ raidId: 'r', layout, fleet: sampleShips('SWARM', 3, 12) });
    chooseSide(live, 'S');
    commitWhole(live);
    beginBattle(live, { seed: 5, layout, garrisons: [], formation: 'STANDARD' });
    const seen: SiegeEvent[] = [];
    for (let i = 0; i < 900 && !live.battle!.finished; i++) { advanceLive(live, 100); seen.push(...takeSiegeEvents(live)); }
    const shots = seen.filter((e) => e.kind === 'SHOT').length, hits = seen.filter((e) => e.kind === 'HIT').length;
    expect(shots).toBeGreaterThan(20);
    expect(hits).toBeGreaterThan(20);
    expect(takeSiegeEvents(live)).toEqual([]);
  });

  it('reveals a fusing EMP Trap on the field and emits TRAP_ARM before TRAP detonation (Phase 1 — 2.4a)', () => {
    const layout: LayoutItem[] = [{ id: 'emp1', kind: 'TRAP', type: 'EMP_TRAP', level: 1, x: 20, y: 20 }];
    const siegeState = createSiege({ layout, seed: 1 });
    deployShip(siegeState, { ship: 'SHIELD', level: 1, x: 21, y: 22.5 });
    const watcher = new SiegeWatcher();
    const dormantKey = fieldKey(siegeState);
    expect(fieldItems(layout, siegeState)).toEqual([]);
    watcher.observe(siegeState);

    stepSiege(siegeState);
    const armMoments = watcher.observe(siegeState);
    expect(armMoments.some((m) => m.kind === 'TRAP_ARM' && m.by === 'EMP_TRAP' && m.reach === 3)).toBe(true);
    expect(armMoments.some((m) => m.kind === 'TRAP')).toBe(false);
    expect(fieldKey(siegeState)).not.toBe(dormantKey);
    const fusingItems = fieldItems(layout, siegeState);
    expect(fusingItems).toHaveLength(1);
    expect(fusingItems[0]!.id).toBe('emp1');
    expect(fusingItems[0]!.ruin).toBeFalsy();

    for (let i = 0; i < 20; i++) { stepSiege(siegeState); watcher.observe(siegeState); }
    stepSiege(siegeState);
    const detonateMoments = watcher.observe(siegeState);
    expect(detonateMoments.some((m) => m.kind === 'TRAP' && m.by === 'EMP_TRAP')).toBe(true);
    expect(fieldItems(layout, siegeState)).toMatchObject([{ id: 'emp1', ruin: true }]);
  });
});
