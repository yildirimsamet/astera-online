import { describe, expect, it } from 'vitest';
import { COMMANDER_EDGE, COMMANDER_HULLS, COMMANDER_HULL_SPECS, commanderEdge, type CommanderHull } from '../src/base2d/index.js';
import {
  HERO_ABILITY_CD_TICKS, HERO_ABILITY_INITIAL_TICKS, MEYDAN, battleResult, commanderAbilityBlocked, commanderFits, commanderSpot, createBattle, formationPlaces, hashBattle,
  isHeroAbilityCommand, placeRoom, runBattle, sampleKm5Base, stepBattle, validateBattle, queueHeroAbility, type BattleCommand, type PlanCommand, type BattleState, type FleetShip, type Formation,
} from '../src/siege2d/index.js';

const of = (list: [FleetShip['ship'], number][]): FleetShip[] => list.flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship, level: 2, hpLost: 0 })));
const FLEET = of([['BULWARK', 2], ['SHIELD', 2], ['SNIPER', 4], ['HUNTER', 2], ['REPAIR', 1]]);
const HOME = of([['BULWARK', 1], ['SNIPER', 2], ['HUNTER', 1]]);
const plan = (fleet = FLEET, formation: Formation = 'STANDARD'): PlanCommand => ({ tick: 0, side: 'S', places: formationPlaces(fleet, formation, 'ATTACK') });
const input = (hull: CommanderHull, held = HOME) => ({
  layout: sampleKm5Base(), seed: 11, fleet: FLEET, held: held.length > 0 ? [{ buildingId: 'h1', ships: held }] : [], formation: 'STANDARD' as const, attackerCommander: { hull, level: 3 },
});
const start = (hull: CommanderHull, held = HOME): BattleState => { const { side, places } = plan(); return createBattle({ ...input(hull, held), plan: { side, places } }); };
const casts = (s: BattleState): number => Math.max(s.field.commanderRuntime?.ATTACK?.activesUsed ?? 0, s.siege.commanderRuntime?.activesUsed ?? 0);
const ATTACKER = (hull: CommanderHull) => ({ attacker: { hull, level: 3 } });

describe('the ability is never spent for nothing (B3)', () => {
  it.each(COMMANDER_HULLS)('%s: at every tick, a tap works exactly when the button is open', (hull) => {
    const s = start(hull);
    let open = 0, shut = 0;
    while (!s.finished) {
      if (s.tick % 15 !== 0) { stepBattle(s); continue; }
      const blocked = commanderAbilityBlocked(s), was = casts(s);
      queueHeroAbility(s, { tick: s.tick, hero: true });
      stepBattle(s);
      expect(casts(s) - was, `tick ${String(s.tick)} ${String(blocked)}`).toBe(blocked === null ? 1 : 0);
      if (blocked === null) open++; else if (blocked === 'NO_TARGET') shut++;
    }
    expect(open).toBeGreaterThan(0);
    if (hull !== 'AKINCI') expect(shut).toBeGreaterThan(0);
  });

  it('a tap with nothing to hit starts no wait', () => {
    const s = start('AKINCI');
    while (s.tick < HERO_ABILITY_INITIAL_TICKS) stepBattle(s);
    for (const f of s.field.ships) if (f.team === 'DEFENSE') { f.y = 1; f.sy = 1 - MEYDAN.depth / 2; }
    const me = s.field.ships.find((u) => u.commander)!;
    me.y = MEYDAN.depth - 2; me.sy = me.y - MEYDAN.depth / 2;
    expect(commanderAbilityBlocked(s)).toBe('NO_TARGET');
    queueHeroAbility(s, { tick: s.tick, hero: true });
    stepBattle(s);
    expect(s.field.commanderRuntime!.ATTACK!.activeCd).toBe(0);
  });

  it('says why: no ship, on its way back, nothing to hit', () => {
    const s = start('HISAR');
    expect(commanderAbilityBlocked(s)).toBe('COOLDOWN');
    s.field.ships.find((u) => u.commander)!.alive = false;
    expect(commanderAbilityBlocked(s)).toBe('NO_SHIP');
  });

  it('open again on the very tick a stored tap may stand (validateBattle keeps the same wait)', () => {
    const s = start('HISAR', of([['BULWARK', 5]]));
    const taps: BattleCommand[] = [];
    while (!s.finished && taps.length < 2) {
      if (commanderAbilityBlocked(s) === null) { const c = { tick: s.tick, hero: true as const }; taps.push(c); queueHeroAbility(s, c); }
      stepBattle(s);
    }
    expect(taps).toHaveLength(2);
    expect(taps[1]!.tick - taps[0]!.tick).toBeGreaterThanOrEqual(HERO_ABILITY_CD_TICKS);
    expect(validateBattle([plan(), ...taps], FLEET, {}, [], ATTACKER('HISAR'))).toEqual({ ok: true });
  });

  it('Kılavuz over the base slows every gun it reaches', () => {
    const s = start('KILAVUZ', []);
    let slowed = 0;
    while (!s.finished) {
      const cast = s.phase === 'SIEGE' && commanderAbilityBlocked(s) === null;
      if (cast) queueHeroAbility(s, { tick: s.tick, hero: true });
      const u = s.siege.units.find((x) => x.commander);
      const reach = COMMANDER_HULL_SPECS.KILAVUZ.breaker.siegeReach;
      const near = cast ? s.siege.buildings.filter((b) => b.alive && b.revealed && b.isDefense && Math.hypot(b.cx - u!.x, b.cy - u!.y) <= reach - 0.3) : [];
      stepBattle(s);
      if (!cast) continue;
      for (const b of near) if (b.alive) { expect(b.slowed).toBeGreaterThan(60); slowed++; }
    }
    expect(slowed).toBeGreaterThan(0);
  });
});

describe('the ship fights on alone only from the tick its commander fell silent (B4)', () => {
  const run = (from: number | null, cmds: BattleCommand[] = [plan()]) => runBattle({ ...input('HISAR'), ...(from === null ? {} : { autoCommanderFrom: from }) }, cmds, null);
  it('is the same battle up to that tick, tick for tick', () => {
    const hashes = (from: number | null): string[] => {
      const { side, places } = plan();
      const s = createBattle({ ...input('HISAR'), plan: { side, places }, ...(from === null ? {} : { autoCommanderFrom: from }) });
      const out: string[] = [];
      while (!s.finished && s.tick < 700) { out.push(hashBattle(s)); stepBattle(s); }
      return out;
    };
    const hand = hashes(null), lost = hashes(600), alone = hashes(0);
    expect(lost.slice(0, 601)).toEqual(hand.slice(0, 601));
    expect(alone.slice(0, 601)).not.toEqual(hand.slice(0, 601));
  });
  it('keeps the taps given before it, and plays again to the same end', () => {
    const cmds: BattleCommand[] = [plan(), { tick: 300, hero: true }];
    expect(hashBattle(run(600, cmds))).toBe(hashBattle(run(600, cmds)));
    expect(casts(run(null))).toBe(0);
    expect(casts(run(0))).toBeGreaterThan(0);
  });
});

describe('what a Commander Ship strikes falls as any ship does (B5)', () => {
  it.each(['AKINCI', 'HISAR'] as const)('the salvo and the shock (%s) tell the hit and the fall', (hull) => {
    let felled = 0;
    for (let seed = 1; seed <= 12 && felled === 0; seed++) {
      const { side, places } = plan();
      const s = createBattle({ ...input(hull, of([['SWARM', 8], ['HUNTER', 3]])), seed, attackerCommander: { hull, level: 9 }, plan: { side, places }, autoCommanderFrom: 0 });
      const me = s.field.ships.find((u) => u.commander)!.idx;
      while (!s.finished && s.phase === 'FIELD') {
        const was = s.field.ships.map((u) => u.alive);
        stepBattle(s);
        const down = new Set(s.field.events.flatMap((e) => (e.kind === 'DOWN' ? [e.to] : [])));
        s.field.ships.forEach((u, i) => { if (was[i] && !u.alive) { expect(down.has(i)).toBe(true); if (s.field.events.some((e) => e.kind === 'HIT' && e.by === me && e.to === i)) felled++; } });
      }
    }
    expect(felled).toBeGreaterThan(0);
  });
});

describe('where it stands and what it is told (B10)', () => {
  const FORMATIONS: Formation[] = ['STANDARD', 'PINCER', 'HOOK', 'FORTRESS'];
  const BIG = of([['BULWARK', 6], ['SHIELD', 4], ['SNIPER', 12], ['SWARM', 10], ['REPAIR', 4]]);
  it.each(COMMANDER_HULLS)('%s stands clear of its own fleet when no place is named, in both fleets and every formation', (hull) => {
    for (const formation of FORMATIONS) for (const team of ['ATTACK', 'DEFENSE'] as const) {
      const places = formationPlaces(BIG, formation, team), at = commanderSpot(hull, BIG, places, team), r = COMMANDER_HULL_SPECS[hull].radius;
      places.forEach((p, i) => { expect(Math.hypot(p.x - at.x, p.y - at.y)).toBeGreaterThanOrEqual((r + placeRoom(BIG[i]!.ship)) * 0.98); });
    }
  });
  it('a named place is on the strip and on nobody', () => {
    const p = plan() as { tick: 0; side: 'S'; places: { x: number; y: number }[] };
    const at = commanderSpot('HISAR', FLEET, p.places, 'ATTACK');
    expect(commanderFits('HISAR', FLEET, p.places, at.x, at.y)).toBe(true);
    const check = (commanderPlace: { x: number; y: number }, c = ATTACKER('HISAR') as Parameters<typeof validateBattle>[4]) => validateBattle([{ ...p, commanderPlace }], FLEET, {}, [], c);
    expect(check(at)).toEqual({ ok: true });
    expect(check(p.places[0]!)).toMatchObject({ code: 'BAD_PLAN' });
    expect(check({ x: 24, y: 5 })).toMatchObject({ code: 'BAD_PLAN' });
    expect(check({ x: Number.NaN, y: 58 })).toMatchObject({ code: 'BAD_PLAN' });
    expect(check(at, {})).toMatchObject({ code: 'BAD_PLAN' });
  });
  it('takes a focus and a building order as −1, and is a mark itself; without one −1 is refused', () => {
    const held = [{ buildingId: 'h1', ships: HOME }];
    const both = { attacker: { hull: 'AKINCI' as const, level: 3 }, defender: { hull: 'HISAR' as const, level: 3 } };
    const focus: BattleCommand = { tick: 30, ships: [-1], foes: [-1] }, order: BattleCommand = { tick: 40, ships: [-1, 0], building: 'cc' };
    expect(validateBattle([plan(), focus, order], FLEET, {}, held, both)).toEqual({ ok: true });
    expect(validateBattle([plan(), focus], FLEET, {}, held, { attacker: both.attacker })).toMatchObject({ code: 'BAD_FOCUS' });
    expect(validateBattle([plan(), order], FLEET, {}, held)).toMatchObject({ code: 'BAD_ORDER' });
    expect(validateBattle([plan(), { tick: 30, ships: [-2], foes: [0] }], FLEET, {}, held, both)).toMatchObject({ code: 'BAD_FOCUS' });
    const s = runBattle({ ...input('AKINCI'), defenderCommander: both.defender }, [plan(), focus], null);
    expect(isHeroAbilityCommand(focus)).toBe(false);
    const { side, places } = plan();
    const t = createBattle({ ...input('AKINCI'), defenderCommander: both.defender, plan: { side, places } });
    t.focuses.push({ tick: 30, ships: [-1], foes: [-1] });
    while (t.tick < 40) stepBattle(t);
    expect(t.field.ships.find((u) => u.commander && u.team === 'ATTACK')!.focus).toEqual([-1]);
    expect(battleResult(s).defenderCommanderSurvived).toBeDefined();
  });
});

describe('ship against ship (14C)', () => {
  it('Hisar beats Akıncı, Akıncı beats Kılavuz, Kılavuz beats Hisar; any other pair is even', () => {
    expect(COMMANDER_EDGE).toEqual({ AKINCI: { AKINCI: 1, HISAR: 0.3, KILAVUZ: 3 }, HISAR: { AKINCI: 3, HISAR: 1, KILAVUZ: 0.3 }, KILAVUZ: { AKINCI: 0.3, HISAR: 3, KILAVUZ: 1 } });
    expect(commanderEdge('HISAR', undefined)).toBe(1);
    expect(commanderEdge(undefined, 'HISAR')).toBe(1);
  });
  it('a shot of one on another lands with the edge', () => {
    const { side, places } = plan();
    const s = createBattle({ ...input('HISAR', []), attackerCommander: { hull: 'HISAR', level: 1 }, defenderCommander: { hull: 'AKINCI', level: 1 }, plan: { side, places } });
    const [a, d] = [s.field.ships.find((u) => u.commander === 'HISAR')!, s.field.ships.find((u) => u.commander === 'AKINCI')!];
    let hit = 0;
    while (!s.finished && s.phase === 'FIELD' && hit === 0) {
      stepBattle(s);
      hit = s.field.events.reduce((m, e) => (e.kind === 'HIT' && e.by === a.idx && e.to === d.idx ? Math.max(m, e.amount) : m), 0);
    }
    expect(hit).toBeGreaterThan(COMMANDER_HULL_SPECS.HISAR.blow * 2);
  });
});
