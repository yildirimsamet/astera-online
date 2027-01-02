import { describe, expect, it } from 'vitest';
import { sampleKm3Fleets, sampleKm5Base, sampleKm5Garrisons, sampleShips, type FieldEvent, type FleetShip } from '@astera/rules/siege2d';
import { newTally, siegeBefore, storyOf, storyTold, tallyField, tallySiege, type FieldTally } from '../src/v2base/fieldStory.js';
import { advanceLive, beginBattle, confirmSide, scoutSession, type LiveRaid } from '../src/v2base/liveRaid.js';
import { commitWhole } from './wholeFleet.js';

/**
 * THE BREAKING MOMENT OVER THE WHOLE BATTLE (v2 growth phase 5): in the live sample most of the heaviest losses fell in the
 * siege, which the card did not count. A siege loss is one ship of the fleet (`drop`), and what felled it may be a building.
 */
type Siege = Parameters<typeof tallySiege>[3];
type Unit = Siege['units'][number];
type Gun = Siege['buildings'][number];
type Trap = Siege['traps'][number];
const unit = (idx: number, drop: number, over: Partial<Unit> = {}): Unit => ({ idx, drop, team: 'ATTACK', ship: 'SNIPER', alive: true, down: 0, barrierMax: 0, struckBy: null, ...over });
const gun = (idx: number, over: Partial<Gun> = {}): Gun => ({ id: `g${String(idx)}`, type: 'BASTION', ...over });
const trap = (idx: number, over: Partial<Trap> = {}): Trap => ({ id: `t${String(idx)}`, type: 'PLASMA_MINE', ...over });
/** One tick of a siege written by hand: the craft that fell, each with what struck it last. */
function tick(t: FieldTally, at: number, s: Siege, dead: Record<number, string | null> = {}): void {
  const was = siegeBefore(s);
  for (const [idx, struckBy] of Object.entries(dead)) Object.assign(s.units[Number(idx)]!, { alive: false, struckBy });
  tallySiege(t, at, was, s);
}
const siege = (units: Unit[], buildings: Gun[] = [gun(0), gun(1, { type: 'MORTAR' })], traps: Trap[] = []): Siege => ({ units, buildings, traps });

describe('the breaking moment in the siege', () => {
  it('counts the ships that fell in the base, and names the building that felled the most', () => {
    const t = newTally(), s = siege([unit(0, 0), unit(1, 1), unit(2, 2), unit(3, 3)]);
    tick(t, 1000, s, { 0: 'g1' });
    tick(t, 1020, s, { 1: 'g0' });
    tick(t, 1060, s, { 2: 'g0' });
    tick(t, 1089, s);
    tick(t, 1090, s, { 3: 'g0' });
    expect(storyOf(t, 'ATTACK').moment).toEqual({ tick: 1000, team: 'ATTACK', ship: 'SNIPER', lost: 3, overload: false, by: 'BASTION' });
  });

  it('a Swarm is lost with its last craft; craft that never came in from the field are not lost again', () => {
    const t = newTally();
    const s = siege([unit(0, 0, { ship: 'SWARM' }), unit(1, 0, { ship: 'SWARM', alive: false }), unit(2, 0, { ship: 'SWARM' }), unit(3, 1, { alive: false }), unit(4, 2)]);
    tick(t, 500, s, { 0: 'g0' });
    expect(t.downs).toHaveLength(0);
    tick(t, 510, s, { 2: 'g0' });
    tick(t, 520, s, { 4: 'g0' });
    expect(t.downs.map((d) => d.fleetIdx)).toEqual([0, 2]);
    expect(storyOf(t, 'ATTACK').moment).toMatchObject({ tick: 510, lost: 2, ship: null });
  });

  it('two craft of one Swarm in one tick are one ship', () => {
    const t = newTally(), s = siege([unit(0, 0, { ship: 'SWARM' }), unit(1, 0, { ship: 'SWARM' })]);
    tick(t, 500, s, { 0: 'g1', 1: 'g1' });
    expect(t.downs).toHaveLength(1);
  });

  it('names the gun or the trap the battle says struck it last, and nothing where none has', () => {
    const t = newTally(), s = siege([unit(0, 0), unit(1, 1), unit(2, 2)], [gun(0)], [trap(0)]);
    tick(t, 300, s, { 0: 't0', 1: 'g0', 2: null });
    expect(t.downs.map((d) => d.by)).toEqual([{ type: 'PLASMA_MINE', id: 't0' }, { type: 'BASTION', id: 'g0' }, null]);
  });

  it('a barrier broken just before the losses is told in the siege as well', () => {
    const t = newTally(), s = siege([unit(0, 0, { ship: 'SHIELD', barrierMax: 10 }), unit(1, 1), unit(2, 2)]);
    const was = siegeBefore(s);
    s.units[0]!.down = 90;
    tallySiege(t, 480, was, s);
    tick(t, 500, s, { 1: 'g0', 2: 'g1' });
    expect(storyOf(t, 'ATTACK').moment).toMatchObject({ lost: 2, overload: true });
  });

  it('credits Repair ship healing once per heal tick instead of re-counting persisted mends on idle ticks', () => {
    const t = newTally();
    const s = siege([unit(0, 0, { ship: 'REPAIR' })]);
    const was1 = siegeBefore(s);
    s.units[0]!.mends = [{ to: 1, amount: 120 }];
    tallySiege(t, 100, was1, s);
    // Subsequent ticks keep the same `mends` reference while on cooldown or dead — must not re-credit
    const was2 = siegeBefore(s);
    tallySiege(t, 101, was2, s);
    const was3 = siegeBefore(s);
    s.units[0]!.alive = false;
    tallySiege(t, 102, was3, s);
    expect(t.deeds.ATTACK.REPAIR?.healed).toBe(120);
  });
});

describe('the field and the siege together', () => {
  const ships = [0, 1, 2, 3].map((idx) => ({ idx, ship: 'SNIPER' as const, team: idx < 2 ? 'ATTACK' as const : 'DEFENSE' as const, fleetIdx: idx, alive: true }));
  const onField = (t: FieldTally, at: number, fell: number[]) => {
    const events = fell.flatMap((to): FieldEvent[] => [{ kind: 'HIT', by: to < 2 ? 2 : 0, to, amount: 9 }, { kind: 'DOWN', to }]);
    tallyField(t, at, events, ships.map((s) => ({ ...s, alive: !fell.includes(s.idx) })));
  };
  const inSiege = (t: FieldTally, at: number, n: number) => { tick(t, at, siege(Array.from({ length: n }, (_, i) => unit(i, 10 + i))), Object.fromEntries(Array.from({ length: n }, (_, i) => [i, 'g0']))); };

  it('is the larger of the two, wherever it was', () => {
    const t = newTally();
    onField(t, 100, [0, 1]);
    inSiege(t, 900, 3);
    expect(storyOf(t, 'ATTACK').moment).toMatchObject({ tick: 900, lost: 3 });
  });

  it('is the first when both are as large, and names the field’s own shooter', () => {
    const t = newTally();
    onField(t, 100, [0, 1]);
    inSiege(t, 900, 2);
    expect(storyOf(t, 'ATTACK').moment).toMatchObject({ tick: 100, lost: 2, by: 'SNIPER' });
  });

  it('who felled as many is told by who was first', () => {
    const t = newTally(), s = siege([unit(0, 0), unit(1, 1)]);
    tick(t, 900, s, { 0: 'g1' });
    tick(t, 910, s, { 1: 'g0' });
    expect(storyOf(t, 'ATTACK').moment?.by).toBe('MORTAR');
  });

  it('for a side that lost the battle it is its own losses, even where the other side lost more at once', () => {
    const t = newTally();
    tallyField(t, 100, [{ kind: 'DOWN', to: 2 }, { kind: 'DOWN', to: 3 }], ships.map((s) => ({ ...s, alive: s.idx < 2 })));
    onField(t, 400, [0, 1]);
    expect(storyOf(t, 'ATTACK').moment).toMatchObject({ team: 'DEFENSE' });
    expect(storyOf(t, 'ATTACK', true).moment).toMatchObject({ team: 'ATTACK', tick: 400 });
    expect(storyOf(t, 'DEFENSE', true).moment).toMatchObject({ team: 'DEFENSE', tick: 100 });
  });

  it.each([
    ['ATTACK', false, 9, 'ATTACK', 'a lost raid'],
    ['ATTACK', true, 4, 'ATTACK', 'a won one that cost half the fleet'],
    ['ATTACK', true, 5, 'DEFENSE', 'a won one that cost less'],
    ['DEFENSE', false, 9, 'DEFENSE', 'the one attacked, though it held'],
  ] as const)('%s, won by the raider: %s, a fleet of %i is told %s\'s: %s', (team, won, sent, whose, why) => {
    const t = newTally();
    tallyField(t, 100, [{ kind: 'DOWN', to: 2 }, { kind: 'DOWN', to: 3 }], ships.map((s) => ({ ...s, alive: s.idx < 2 })));
    onField(t, 400, [0, 1]);
    expect(storyTold({ tally: t, fleet: sampleShips('SNIPER', 1, sent) }, team, won).moment?.team, why).toBe(whose);
  });

  it('fewer than two losses at once are no moment on a calm win, but surface on a lost raid or Commander fall', () => {
    const t = newTally();
    inSiege(t, 900, 1);
    expect(storyOf(t, 'ATTACK', false).moment).toBeNull();
    expect(storyOf(t, 'ATTACK', true).moment).toEqual({ tick: 900, team: 'ATTACK', ship: 'SNIPER', lost: 1, overload: false, by: 'BASTION' });

    const hero = newTally();
    const s = siege([unit(0, -1, { ship: 'SHIELD', commander: 'HISAR' })]);
    tick(hero, 720, s, { 0: 'g1' });
    expect(storyOf(hero, 'ATTACK', false).moment).toEqual({ tick: 720, team: 'ATTACK', ship: 'HISAR', lost: 1, overload: false, by: 'MORTAR' });
  });

  it('tallies Phase 2 siege HIT, BLOCK, SHRAPNEL and Repair mends into deeds and story.top', () => {
    const t = newTally();
    const s = siege([
      unit(0, 0, { ship: 'SNIPER', x: 10, y: 10 }),
      unit(1, 1, { ship: 'SHIELD', x: 12, y: 10 }),
      unit(2, 2, { ship: 'REPAIR', x: 11, y: 10 }),
    ]);
    const was = siegeBefore(s);
    s.units[2]!.mends = [{ to: 1, amount: 45 }];
    s.events = [
      { kind: 'HIT', by: { kind: 'UNIT', idx: 0 }, x: 10, y: 10, to: { kind: 'BUILDING', idx: 0 }, amount: 180, absorbed: 0 },
      { kind: 'HIT', by: { kind: 'BUILDING', idx: 0 }, x: 20, y: 20, to: { kind: 'UNIT', idx: 1 }, amount: 40, absorbed: 15 },
      { kind: 'BLOCK', by: 1, from: { x: 20, y: 20 }, x: 12, y: 10 },
      { kind: 'SHRAPNEL', by: 0, radius: 2 },
      { kind: 'HIT', by: null, x: 10, y: 10, to: { kind: 'BUILDING', idx: 1 }, amount: 60, absorbed: 0 },
    ];
    tallySiege(t, 400, was, s);
    expect(storyOf(t, 'ATTACK').top).toEqual({ ship: 'SNIPER', amount: 240 });
    expect(storyOf(t, 'ATTACK').blocked).toBe(1);
    expect(storyOf(t, 'ATTACK').deflected).toBe(15);
    expect(storyOf(t, 'ATTACK').shrapnel).toBe(60);
    expect(t.deeds.ATTACK.SNIPER?.dealt).toBe(240);
    expect(t.deeds.ATTACK.SHIELD).toMatchObject({ taken: 40, absorbed: 15, blocked: 1 });
    expect(t.deeds.ATTACK.REPAIR?.healed).toBe(45);
  });
});

describe('a real battle’s tally', () => {
  const fight = (attack: FleetShip[], garrisons: { buildingId: string; ships: FleetShip[] }[], seed: number): LiveRaid => {
    const live = scoutSession({ raidId: 'x', layout: sampleKm5Base(), fleet: attack });
    confirmSide(live);
    commitWhole(live);
    beginBattle(live, { seed, layout: sampleKm5Base(), garrisons, formation: 'STANDARD' });
    while (!live.battle!.finished) advanceLive(live, 1000);
    return live;
  };
  it.each([
    ['a siege with no fleet to meet', sampleShips('SNIPER', 1, 12), []],
    ['a field, then a siege', [...sampleKm3Fleets().attack, ...sampleShips('SWARM', 1, 6)], sampleKm5Garrisons()],
  ])('counts every ship lost once, each with who felled it: %s', (_, attack, garrisons) => {
    const live = fight(attack, garrisons, 7), b = live.battle!;
    expect(b.siegeAt).toBeGreaterThanOrEqual(0);
    const home = new Set(b.siege.units.filter((u) => u.alive).map((u) => u.drop));
    const fell = live.tally.downs.filter((d) => d.team === 'ATTACK');
    expect(fell.length).toBe(attack.length - home.size);
    expect(new Set(fell.map((d) => d.fleetIdx)).size).toBe(fell.length);
    const inside = fell.filter((d) => d.tick > b.siegeAt);
    expect(inside.length).toBeGreaterThan(0);
    expect(inside.filter((d) => d.by === null)).toEqual([]);
  });
});
