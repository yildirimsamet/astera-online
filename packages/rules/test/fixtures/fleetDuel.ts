import { SHIPS, SHIP_TYPES, housingOf, type ShipType } from '../../src/base2d/ships.js';
import { bodiesOf, createSiege, deployShip, stepSiege, type SiegeState, type SiegeTeam } from '../../src/siege2d/index.js';

/**
 * G9 open-space fleet-vs-fleet duel runner, shared by `tools/fleet-duel-v2.ts` and
 * `packages/rules/test/siege2d-fleet-duel.test.ts`.
 */
export type FleetComp = Partial<Record<ShipType, number>>;

export interface NamedFleet {
  name: string;
  comp: FleetComp;
  /** Vertical spawn span in tiles (default 12; tight 0.5 for massed formations). */
  spread?: number;
}

export interface MatchResult {
  a: string;
  b: string;
  aHousing: number;
  bHousing: number;
  games: number;
  aWins: number;
  bWins: number;
  draws: number;
  aWinRate: number;
  avgSurvA: number;
  avgSurvB: number;
  avgTicks: number;
}

export const DUEL_LEVEL = 3;
export const DUEL_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export function pureFleet(ship: ShipType, budget = 100, spread?: number): NamedFleet {
  const count = Math.max(1, Math.floor(budget / SHIPS[ship].housing));
  return { name: ship, comp: { [ship]: count }, ...(spread !== undefined ? { spread } : {}) };
}

export function mixByHousing(name: string, targetHousing: Partial<Record<ShipType, number>>, spread?: number): NamedFleet {
  const comp: FleetComp = {};
  for (const ship of SHIP_TYPES) {
    const h = targetHousing[ship] ?? 0;
    if (h <= 0) continue;
    const n = Math.floor(h / SHIPS[ship].housing);
    if (n > 0) comp[ship] = n;
  }
  return { name, comp, ...(spread !== undefined ? { spread } : {}) };
}

/** The old "35/25/20/rest" mix at `budget` housing (35% SHIELD, 25% BOMBER, 20% SNIPER, rest SWARM). */
export function oldMixFleet(budget = 100): NamedFleet {
  let rem = budget;
  const comp: FleetComp = {};
  for (const [ship, pct] of [['SHIELD', 35], ['BOMBER', 25], ['SNIPER', 20]] as const) {
    const h = SHIPS[ship].housing;
    const n = Math.min(Math.floor(Math.floor((budget * pct) / 100) / h), Math.floor(rem / h));
    if (n > 0) {
      comp[ship] = n;
      rem -= n * h;
    }
  }
  const sw = Math.floor(rem / SHIPS.SWARM.housing);
  if (sw > 0) {
    comp.SWARM = sw;
    rem -= sw * SHIPS.SWARM.housing;
  }
  if (rem >= SHIPS.SNIPER.housing) {
    comp.SNIPER = (comp.SNIPER ?? 0) + Math.floor(rem / SHIPS.SNIPER.housing);
  }
  return { name: 'Old 35/25/20/rest', comp };
}

const LINE_RANK: Readonly<Record<ShipType, number>> = {
  SHIELD: 0, BULWARK: 0, VORTEX: 0, EMP: 0, SWARM: 0, ASSASSIN: 0, GUARDIAN: 0,
  HUNTER: 1, SHREDDER: 1,
  BOMBER: 2, SNIPER: 2, LANCER: 2, REPAIR: 3,
};

interface SpawnEntry { ship: ShipType; x: number; y: number; team: SiegeTeam }

function planSide(fleet: NamedFleet, team: SiegeTeam, west: boolean): SpawnEntry[] {
  const entries = SHIP_TYPES.flatMap((ship) => {
    const n = fleet.comp[ship] ?? 0;
    return n > 0 ? [{ ship, n, rank: LINE_RANK[ship] }] : [];
  });
  const byRank = new Map<number, ShipType[]>();
  for (const e of entries) {
    const arr = byRank.get(e.rank) ?? [];
    for (let i = 0; i < e.n; i++) arr.push(e.ship);
    byRank.set(e.rank, arr);
  }
  const spread = fleet.spread ?? 12;
  const ranks = [...byRank.keys()].sort((a, b) => a - b);
  const out: SpawnEntry[] = [];
  for (const rank of ranks) {
    const list = byRank.get(rank)!;
    const inset = 5.5 - rank * 1.1;
    const x = west ? inset : 42 - inset;
    for (let i = 0; i < list.length; i++) {
      const frac = list.length === 1 ? 0.5 : i / (list.length - 1);
      const y = 21 - spread / 2 + frac * spread;
      out.push({ ship: list[i]!, x, y, team });
    }
  }
  return out;
}

function survivingHousing(state: SiegeState, team: SiegeTeam): number {
  let h = 0;
  for (const u of state.units) {
    if (!u.alive || u.team !== team) continue;
    h += SHIPS[u.ship].housing / bodiesOf(u.ship);
  }
  return h;
}

export function runDuel(
  a: NamedFleet,
  b: NamedFleet,
  seed: number,
  aWest: boolean,
  level = DUEL_LEVEL,
): { winner: 'A' | 'B' | 'DRAW'; survA: number; survB: number; ticks: number } {
  const s = createSiege({ layout: [], seed, openSpace: true });
  const west = aWest ? planSide(a, 'ATTACK', true) : planSide(b, 'ATTACK', true);
  const east = aWest ? planSide(b, 'DEFENSE', false) : planSide(a, 'DEFENSE', false);
  // Interleave West and East spawns so tick-0 unit ordering never favours one side over the other.
  const maxLen = Math.max(west.length, east.length);
  for (let i = 0; i < maxLen; i++) {
    const w = west[i];
    if (w) deployShip(s, { ...w, level });
    const e = east[i];
    if (e) deployShip(s, { ...e, level });
  }
  s.firstDropTick = 0;
  while (!s.finished) stepSiege(s);
  const survA = survivingHousing(s, aWest ? 'ATTACK' : 'DEFENSE');
  const survB = survivingHousing(s, aWest ? 'DEFENSE' : 'ATTACK');
  const winner = survA > survB + 1e-6 ? 'A' : survB > survA + 1e-6 ? 'B' : 'DRAW';
  return { winner, survA, survB, ticks: s.tick };
}

export function evaluateMatch(a: NamedFleet, b: NamedFleet, seeds: readonly number[] = DUEL_SEEDS, level = DUEL_LEVEL): MatchResult {
  let aWins = 0, bWins = 0, draws = 0, sumSurvA = 0, sumSurvB = 0, sumTicks = 0;
  for (const seed of seeds) {
    for (const aWest of [true, false]) {
      const r = runDuel(a, b, seed, aWest, level);
      if (r.winner === 'A') aWins++;
      else if (r.winner === 'B') bWins++;
      else draws++;
      sumSurvA += r.survA;
      sumSurvB += r.survB;
      sumTicks += r.ticks;
    }
  }
  const games = seeds.length * 2;
  return {
    a: a.name,
    b: b.name,
    aHousing: housingOf(a.comp),
    bHousing: housingOf(b.comp),
    games,
    aWins,
    bWins,
    draws,
    aWinRate: (aWins + draws * 0.5) / games,
    avgSurvA: sumSurvA / games,
    avgSurvB: sumSurvB / games,
    avgTicks: sumTicks / games,
  };
}

export interface AcceptanceSummary {
  passed: boolean;
  failures: string[];
  counterRows: MatchResult[];
  newVsOldRows: MatchResult[];
  synergyDirect: MatchResult[];
  synergyVsSwarm: MatchResult[];
  synergyVsHunter: MatchResult[];
  lancerScreenVsShieldBomber: MatchResult;
  roundRobinFleets: NamedFleet[];
  roundRobinMatrix: MatchResult[][];
  singleDominationCheck: { ship: ShipType; minWinRate: number; worstOpponent: string }[];
  oldMixWorst: { minWinRate: number; worstOpponent: string };
}

export function buildMixedFleets(): NamedFleet[] {
  return [
    oldMixFleet(100),
    mixByHousing('Guardian + Sniper', { GUARDIAN: 30, SNIPER: 70 }),
    mixByHousing('Guardian + Bomber', { GUARDIAN: 30, BOMBER: 70 }),
    mixByHousing('Hunter + Swarm', { HUNTER: 60, SWARM: 40 }),
    mixByHousing('Guardian + Lancer', { GUARDIAN: 30, LANCER: 66 }),
    mixByHousing('Vortex + Hunter', { VORTEX: 56, HUNTER: 44 }),
  ];
}

const fleetKey = (f: NamedFleet): string =>
  `${String(f.spread ?? 12)}:${SHIP_TYPES.map((s) => `${s}=${String(f.comp[s] ?? 0)}`).join(',')}`;

const invertMatch = (r: MatchResult, aName: string, bName: string): MatchResult => ({
  a: aName,
  b: bName,
  aHousing: r.bHousing,
  bHousing: r.aHousing,
  games: r.games,
  aWins: r.bWins,
  bWins: r.aWins,
  draws: r.draws,
  aWinRate: 1 - r.aWinRate,
  avgSurvA: r.avgSurvB,
  avgSurvB: r.avgSurvA,
  avgTicks: r.avgTicks,
});

export function runSuite(seeds: readonly number[] = DUEL_SEEDS): AcceptanceSummary {
  const cache = new Map<string, MatchResult>();
  const match = (a: NamedFleet, b: NamedFleet): MatchResult => {
    const ka = fleetKey(a), kb = fleetKey(b);
    const direct = cache.get(`${ka}|${kb}`);
    if (direct) return { ...direct, a: a.name, b: b.name };
    const rev = cache.get(`${kb}|${ka}`);
    if (rev) return invertMatch(rev, a.name, b.name);
    const res = evaluateMatch(a, b, seeds);
    cache.set(`${ka}|${kb}`, res);
    return res;
  };

  const failures: string[] = [];

  // 1. Each new ship vs each old combat ship
  const newShips: readonly ShipType[] = ['HUNTER', 'GUARDIAN', 'LANCER'];
  const oldShips: readonly ShipType[] = ['SWARM', 'SNIPER', 'SHIELD', 'BOMBER', 'ASSASSIN', 'VORTEX', 'EMP'];
  const newVsOldRows: MatchResult[] = [];
  for (const n of newShips) {
    for (const o of oldShips) newVsOldRows.push(match(pureFleet(n), pureFleet(o)));
  }

  // 2. Counter claims (>= 70%)
  const counterPairs: readonly [NamedFleet, NamedFleet, string][] = [
    [pureFleet('HUNTER'), pureFleet('SWARM'), 'HUNTER > SWARM'],
    [pureFleet('HUNTER'), pureFleet('SNIPER'), 'HUNTER > SNIPER'],
    [pureFleet('HUNTER'), pureFleet('ASSASSIN'), 'HUNTER > ASSASSIN'],
    [pureFleet('HUNTER'), pureFleet('BOMBER'), 'HUNTER > BOMBER'],
    [pureFleet('LANCER'), pureFleet('SHIELD'), 'LANCER > SHIELD'],
    [pureFleet('LANCER'), pureFleet('VORTEX'), 'LANCER > VORTEX'],
    [pureFleet('LANCER'), pureFleet('EMP'), 'LANCER > EMP'],
    [pureFleet('LANCER'), pureFleet('GUARDIAN'), 'LANCER > GUARDIAN'],
    [pureFleet('SWARM'), pureFleet('LANCER'), 'SWARM > LANCER'],
    [pureFleet('HUNTER'), pureFleet('LANCER'), 'HUNTER > LANCER'],
    [pureFleet('BOMBER'), pureFleet('SWARM'), 'BOMBER > SWARM'],
    [pureFleet('BOMBER', 100, 12), pureFleet('HUNTER', 100, 0.5), 'BOMBER > massed HUNTER'],
  ];
  const counterRows: MatchResult[] = [];
  for (const [a, b, label] of counterPairs) {
    const res = match(a, b);
    counterRows.push({ ...res, a: label });
    if (res.aWinRate < 0.7) failures.push(`Counter failed (${label}): ${(res.aWinRate * 100).toFixed(1)}% < 70%`);
  }

  // 3. Synergy checks: (GUARDIAN 30 + SNIPER 70) vs (SHIELD 30 + SNIPER 70) vs (SNIPER 100)
  const wSniper = mixByHousing('Guardian 30 + Sniper 70', { GUARDIAN: 30, SNIPER: 70 });
  const sSniper = mixByHousing('Shield 30 + Sniper 70', { SHIELD: 30, SNIPER: 70 });
  const pSniper = pureFleet('SNIPER');
  const wBomber = mixByHousing('Guardian 30 + Bomber 70', { GUARDIAN: 30, BOMBER: 70 });
  const sBomber = mixByHousing('Shield 30 + Bomber 70', { SHIELD: 30, BOMBER: 70 });

  const directSniper = match(wSniper, sSniper);
  const directBomber = match(wBomber, sBomber);
  const synergyDirect = [directSniper, directBomber];
  if (directSniper.aWinRate < 0.6) {
    failures.push(`Synergy failed (Guardian+Sniper vs Shield+Sniper): ${(directSniper.aWinRate * 100).toFixed(1)}% < 60%`);
  }
  if (directBomber.aWinRate < 0.6) {
    failures.push(`Synergy failed (Guardian+Bomber vs Shield+Bomber): ${(directBomber.aWinRate * 100).toFixed(1)}% < 60%`);
  }

  const swarm100 = pureFleet('SWARM');
  const hunter100 = pureFleet('HUNTER');
  const synergyVsSwarm = [match(wSniper, swarm100), match(sSniper, swarm100), match(pSniper, swarm100)];
  const synergyVsHunter = [match(wSniper, hunter100), match(sSniper, hunter100), match(pSniper, hunter100)];

  // 4. (LANCER + SWARM screen) vs (SHIELD + BOMBER)
  const lancerScreen = mixByHousing('Lancer 60 + Swarm 40', { LANCER: 60, SWARM: 40 });
  const shieldBomber = mixByHousing('Shield 40 + Bomber 60', { SHIELD: 40, BOMBER: 60 });
  const lancerScreenVsShieldBomber = match(lancerScreen, shieldBomber);

  // 5. 6 typical mixed fleets round-robin
  const roundRobinFleets = buildMixedFleets();
  const roundRobinMatrix: MatchResult[][] = roundRobinFleets.map((fa) =>
    roundRobinFleets.map((fb) => (fa === fb
      ? { a: fa.name, b: fb.name, aHousing: housingOf(fa.comp), bHousing: housingOf(fb.comp), games: 0, aWins: 0, bWins: 0, draws: 0, aWinRate: 0.5, avgSurvA: 0, avgSurvB: 0, avgTicks: 0 }
      : match(fa, fb))),
  );

  // 6. No single combat ship wins >= 70% against ALL other single combat ships
  const combatShips: readonly ShipType[] = ['SWARM', 'SNIPER', 'SHIELD', 'BOMBER', 'HUNTER', 'GUARDIAN', 'ASSASSIN', 'LANCER', 'VORTEX', 'EMP'];
  const singleDominationCheck: { ship: ShipType; minWinRate: number; worstOpponent: string }[] = [];
  for (const s of combatShips) {
    let minWinRate = 1;
    let worstOpponent = '';
    for (const o of combatShips) {
      if (o === s) continue;
      const r = match(pureFleet(s), pureFleet(o));
      if (r.aWinRate < minWinRate) {
        minWinRate = r.aWinRate;
        worstOpponent = o;
      }
    }
    singleDominationCheck.push({ ship: s, minWinRate, worstOpponent });
    if (minWinRate >= 0.7) {
      failures.push(`Single ship dominates all others: ${s} min win rate ${(minWinRate * 100).toFixed(1)}% vs ${worstOpponent}`);
    }
  }

  // 7. Old "35/25/20/rest" mix does not win >= 70% against ALL other round-robin fleets
  let oldMin = 1;
  let oldWorst = '';
  for (let j = 1; j < roundRobinFleets.length; j++) {
    const r = roundRobinMatrix[0]![j]!;
    if (r.aWinRate < oldMin) {
      oldMin = r.aWinRate;
      oldWorst = roundRobinFleets[j]!.name;
    }
  }
  if (oldMin >= 0.7) {
    failures.push(`Old 35/25/20/rest dominates all round-robin fleets: min ${(oldMin * 100).toFixed(1)}% vs ${oldWorst}`);
  }

  return {
    passed: failures.length === 0,
    failures,
    counterRows,
    newVsOldRows,
    synergyDirect,
    synergyVsSwarm,
    synergyVsHunter,
    lancerScreenVsShieldBomber,
    roundRobinFleets,
    roundRobinMatrix,
    singleDominationCheck,
    oldMixWorst: { minWinRate: oldMin, worstOpponent: oldWorst },
  };
}
