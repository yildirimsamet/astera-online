import { describe, expect, it } from 'vitest';
import { COMMANDER_EDGE, COMMANDER_HULLS, COMMANDER_HULL_SPECS, commanderEdge, templateBase, type CommanderHull } from '../src/base2d/index.js';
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
    let slowed = 0;
    const { side, places } = plan();
    for (const seed of [1, 2, 3, 4]) {
      const s = createBattle({ ...input('KILAVUZ', []), layout: templateBase(5, seed), plan: { side, places } });
      while (!s.finished) {
        const cast = s.phase === 'SIEGE' && commanderAbilityBlocked(s) === null;
        if (cast) queueHeroAbility(s, { tick: s.tick, hero: true });
        const u = s.siege.units.find((x) => x.commander);
        const reach = COMMANDER_HULL_SPECS.KILAVUZ.breaker.siegeReach;
        const near = cast ? s.siege.buildings.filter((b) => b.alive && b.revealed && b.isDefense && Math.hypot(b.cx - u!.x, b.cy - u!.y) <= reach - 0.3) : [];
        stepBattle(s);
        for (const b of near) if (b.alive) { expect(b.slowed).toBeGreaterThan(60); slowed++; }
      }
    }
    expect(slowed).toBeGreaterThan(3);
  });
});

describe('the ship fights on alone only from the tick its commander fell silent (B4)', () => {
  const run = (from: number | null, cmds: BattleCommand[] = [plan()]) => runBattle({ ...input('HISAR'), ...(from === null ? {} : { autoCommanderFrom: from }) }, cmds, null);
  it('is the same battle up to that tick, tick for tick', () => {
    const hashes = (from: number | null): string[] => {
      const { side, places } = plan();
      const s = createBattle({ ...input('AKINCI'), plan: { side, places }, ...(from === null ? {} : { autoCommanderFrom: from }) });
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
    expect(COMMANDER_EDGE).toEqual({ AKINCI: { AKINCI: 1, HISAR: 0.3, KILAVUZ: 14 }, HISAR: { AKINCI: 28, HISAR: 1, KILAVUZ: 0.3 }, KILAVUZ: { AKINCI: 0.3, HISAR: 3.5, KILAVUZ: 1 } });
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

describe('two Commander Ships find each other in a full fleet (2026-12-30)', () => {
  const PAIRS = [['HISAR', 'AKINCI'], ['AKINCI', 'KILAVUZ'], ['KILAVUZ', 'HISAR']] as const;
  const FLEETS = {
    29: of([['SHIELD', 4], ['BULWARK', 3], ['SNIPER', 8], ['HUNTER', 4], ['SWARM', 8], ['REPAIR', 2]]),
    45: of([['SHIELD', 6], ['BULWARK', 6], ['SNIPER', 12], ['HUNTER', 6], ['SWARM', 12], ['REPAIR', 3]]),
    70: of([['SHIELD', 8], ['BULWARK', 8], ['SNIPER', 18], ['HUNTER', 10], ['SWARM', 22], ['REPAIR', 4]]),
  };
  const duel = (a: CommanderHull, d: CommanderHull, size: keyof typeof FLEETS = 29, formation: Formation = 'STANDARD'): BattleState => {
    const fleet = FLEETS[size];
    const s = createBattle({
      layout: sampleKm5Base(), seed: 5, fleet, held: [{ buildingId: 'h1', ships: fleet }], formation, plan: { side: 'S', places: formationPlaces(fleet, formation, 'ATTACK') },
      attackerCommander: { hull: a, level: 5 }, defenderCommander: { hull: d, level: 5 }, autoCommanderFrom: 0,
    });
    s.field.trace = [];
    return s;
  };
  const shipOf = (s: BattleState, team: 'ATTACK' | 'DEFENSE') => s.field.ships.find((u) => u.commander && u.team === team)!;
  const fieldTo = (s: BattleState, until: () => boolean): void => { while (!s.finished && s.phase === 'FIELD' && !until()) stepBattle(s); };

  it.each(PAIRS.flatMap(([by, to]) => ([29, 45, 70] as const).map((size) => [by, to, size] as const)))('%s strikes %s or falls on its way to it, %i ships a side, on either side of the field', (by, to, size) => {
    let met = 0, fought = 0;
    for (const formation of ['STANDARD', 'PINCER', 'FORTRESS'] as const) for (const attacks of [true, false]) {
      const s = attacks ? duel(by, to, size, formation) : duel(to, by, size, formation);
      const me = shipOf(s, attacks ? 'ATTACK' : 'DEFENSE'), foe = shipOf(s, attacks ? 'DEFENSE' : 'ATTACK');
      let hits = 0;
      fieldTo(s, () => s.field.events.some((e) => e.kind === 'HIT' && e.by === me.idx && e.to === foe.idx) && ++hits > 0);
      fought++;
      if (hits > 0) met++;
      else expect(me.alive, `${formation} ${String(attacks)}: it never got there`).toBe(false);
    }
    expect(met, `${String(met)} of ${String(fought)}`).toBeGreaterThanOrEqual(fought / 2);
  }, 60_000);

  it.each([...PAIRS, ['AKINCI', 'HISAR'] as const])('%s goes for %s from the first tick it sees it, and says why', (by, to) => {
    const s = duel(by, to), me = shipOf(s, 'ATTACK'), foe = shipOf(s, 'DEFENSE');
    for (let i = 0; i < 60; i++) { stepBattle(s); if (me.aiming === 0) expect(me.target).toBe(foe.idx); }
    expect(s.field.trace!.find((n) => n.ship === me.idx && n.kind === 'TARGET')?.why).toBe(by === 'AKINCI' && to === 'HISAR' ? 'drawn by Hisar' : 'hunts the ship it beats');
  });

  it('one that beats nothing over there keeps its own mind', () => {
    for (const [by, to] of [['KILAVUZ', 'AKINCI'], ['HISAR', 'KILAVUZ'], ['HISAR', 'HISAR']] as const) {
      const s = duel(by, to), me = shipOf(s, 'ATTACK');
      fieldTo(s, () => s.tick > 600);
      expect(s.field.trace!.filter((n) => n.ship === me.idx).map((n) => n.why).filter((w) => w.startsWith('hunts') || w.startsWith('drawn by'))).toEqual([]);
    }
  });

  it.each([...PAIRS, ['AKINCI', 'HISAR'] as const])('a focus order goes before it: %s sent at a ship of the line leaves %s alone, and hunts once that ship is down', (by, to) => {
    const s = duel(by, to), me = shipOf(s, 'ATTACK'), foe = shipOf(s, 'DEFENSE');
    const mark = s.field.ships.find((u) => u.team === 'DEFENSE' && u.ship === 'BULWARK')!;
    s.focuses.push({ tick: 0, ships: [-1], foes: [mark.fleetIdx] });
    for (let i = 0; i < 60; i++) { stepBattle(s); if (me.aiming === 0) expect(me.target).toBe(mark.idx); }
    mark.alive = false; mark.hp = 0;
    fieldTo(s, () => me.aiming === 0 && me.target === foe.idx || s.tick > 200);
    expect(me.target).toBe(foe.idx);
  });

  it.each([...PAIRS, ['AKINCI', 'HISAR'] as const])('%s has its own mind back once %s is down', (by, to) => {
    const s = duel(by, to), me = shipOf(s, 'ATTACK'), foe = shipOf(s, 'DEFENSE');
    while (s.tick < 30) stepBattle(s);
    foe.alive = false; foe.hp = 0;
    const from = s.tick;
    fieldTo(s, () => s.tick > from + 60);
    const later = s.field.trace!.filter((n) => n.ship === me.idx && n.kind === 'TARGET' && n.tick >= from);
    expect(later[0]?.to).toBeGreaterThanOrEqual(0);
    expect(later.some((n) => n.to === foe.idx || n.why.startsWith('hunts') || n.why.startsWith('drawn by'))).toBe(false);
  });

  it('does not see through smoke: a defender hunts only what it sees', () => {
    const s = duel('AKINCI', 'HISAR'), me = shipOf(s, 'DEFENSE'), foe = shipOf(s, 'ATTACK');
    stepBattle(s);
    expect(me.target).toBe(foe.idx);
    s.field.zones.push({ capsule: 'SMOKE', x: foe.x, y: foe.y, radius: 6, from: s.tick, until: s.tick + 300, nextBolt: 0, boltsLeft: 0 });
    for (let i = 0; i < 30; i++) { stepBattle(s); if (me.aiming === 0) expect(me.target).not.toBe(foe.idx); }
  });

  it('plays again to the same end', () => {
    const end = (): string => { const s = duel('KILAVUZ', 'HISAR', 45); fieldTo(s, () => false); return hashBattle(s); };
    expect(end()).toBe(end());
  });
});

describe('what the ship chose by itself plays again as taps (B4)', () => {
  it.each(COMMANDER_HULLS)('%s: the same battle to the same end', (hull) => {
    const fleet = of([['SHIELD', 4], ['SNIPER', 6], ['BOMBER', 2]]), { side, places } = plan(fleet);
    // Bases where, alone, Akıncı stood by a building with a gun farther off, and a tap took the gun (2026-12-30).
    for (const [km, seed] of [[5, 2], [5, 7], [5, 12], [6, 8], [6, 12], [7, 7], [7, 8]] as const) {
      const ground = { ...input(hull, []), fleet, attackerCommander: { hull, level: 5 }, layout: templateBase(km, seed), seed };
      const alone = createBattle({ ...ground, plan: { side, places }, autoCommanderFrom: 0 });
      while (!alone.finished) stepBattle(alone);
      const again = runBattle(ground, [plan(fleet), ...alone.soloCasts.map((tick) => ({ tick, hero: true as const }))], null);
      const end = (b: BattleState) => { const r = battleResult(b); return [b.tick, r.percent, r.stars, r.ships.map((u) => u.hpLost)]; };
      expect(end(again), `KM ${String(km)}, seed ${String(seed)}, casts ${alone.soloCasts.join(' ')}`).toEqual(end(alone));
    }
  }, 60_000);
});
