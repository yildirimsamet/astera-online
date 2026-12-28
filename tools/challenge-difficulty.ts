/**
 * THE WEEKLY CHALLENGE'S BASES, MEASURED (C1). Every base fought without a player: a side and the standard line-up, no
 * orders, no focus, no capsules. A fleet's result is the best of its four sides.
 *
 *   node_modules/.bin/tsx tools/challenge-difficulty.ts [id...]    the named bases, or all of them
 *
 * Per base it tries every offered type alone, every pair at 50/50 and 70/30, and twenty mixes of three to five types, the
 * first of them the "sensible" one: a third front, a third damage, the rest support. It splits over four processes of
 * 1 GiB each (15 to 20 seconds a base, five minutes for all sixteen) and reads no database.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SHIPS, type ShipType } from '../packages/rules/src/base2d/index.js';
import {
  BASE_SIDES, CHALLENGE_IDS, battleResult, challengeFleet, challengeSetup, compareChallenge, createBattle, formationPlaces, stepBattle,
  type BaseSide, type ChallengeId, type ChallengePick, type ChallengeScore, type ChallengeSetup,
} from '../packages/rules/src/siege2d/index.js';

type Share = readonly [ship: ShipType, share: number];
interface Entry { pick: ChallengePick; kind: 'SINGLE' | 'PAIR' | 'SENSIBLE' | 'MIX' }
interface Row extends Entry { score: ChallengeScore; side: BaseSide }
type Task = readonly [id: ChallengeId, entry: Entry];
type Measured = readonly [id: ChallengeId, row: Row];
const WORKERS = 4;
const MIXES = 20;
/** The last week of each round of eight is its hardest: fewer fleets need to take a star there. */
const HARDEST: readonly ChallengeId[] = ['LAST_STAND', 'STORM_EYE'];
const ROUND = 8;

const PART: Readonly<Record<ShipType, 'FRONT' | 'DAMAGE' | 'SUPPORT'>> = {
  BULWARK: 'FRONT', SHIELD: 'FRONT', GUARDIAN: 'FRONT', SWARM: 'DAMAGE', SNIPER: 'DAMAGE', BOMBER: 'DAMAGE', HUNTER: 'DAMAGE',
  ASSASSIN: 'DAMAGE', LANCER: 'DAMAGE', COLOSSUS: 'DAMAGE', REPAIR: 'SUPPORT', SHREDDER: 'SUPPORT', VORTEX: 'SUPPORT', EMP: 'SUPPORT',
  MIRROR: 'FRONT', HOOK: 'SUPPORT',
};

const roomOf = (pick: ChallengePick, ship: ShipType): number => (pick[ship] ?? 0) * SHIPS[ship].housing;
const filled = (pick: ChallengePick): number => (Object.keys(pick) as ShipType[]).reduce((n, ship) => n + roomOf(pick, ship), 0);
const biggest = (pick: ChallengePick): ShipType => (Object.keys(pick) as ShipType[]).reduce((a, b) => (roomOf(pick, b) > roomOf(pick, a) ? b : a));

/** Each type its share of the room, then one more of each in turn while one fits. */
function pickOf(shares: readonly Share[], room: number): ChallengePick {
  const pick: ChallengePick = {};
  for (const [ship, share] of shares) pick[ship] = Math.floor((room * share) / SHIPS[ship].housing);
  for (let added = true; added;) {
    added = false;
    for (const [ship] of shares) {
      if (filled(pick) + SHIPS[ship].housing > room) continue;
      pick[ship] = (pick[ship] ?? 0) + 1;
      added = true;
    }
  }
  if (filled(pick) < 0.9 * room) throw new Error(`a fleet leaves its room empty: ${JSON.stringify(pick)}`);
  return pick;
}

const subsets = <T>(of: readonly T[], size: number): T[][] =>
  (size === 0 ? [[]] : of.flatMap((first, i) => subsets(of.slice(i + 1), size - 1).map((rest) => [first, ...rest])));

/** A third front, a third damage, the rest support, each third shared out evenly among its types. */
function sensible(ships: readonly ShipType[]): Share[] {
  return (['FRONT', 'DAMAGE', 'SUPPORT'] as const).flatMap((part) => {
    const of = ships.filter((s) => PART[s] === part);
    return of.map((s): Share => [s, 1 / 3 / of.length]);
  });
}

function entriesOf({ ships, room }: ChallengeSetup): Entry[] {
  const types = ships.map((s) => s.ship);
  const pairs = subsets(types, 2).flatMap(([a, b]) => [[0.5, 0.5], [0.7, 0.3], [0.3, 0.7]].map(([x, y]): Share[] => [[a!, x!], [b!, y!]]));
  const groups = [3, 4, 5].flatMap((size) => subsets(types, size));
  // Evenly out of all groups; in each another member leads, with twice the room of the others.
  const mixes = Array.from({ length: MIXES - 1 }, (_, k) => groups[Math.floor((k * groups.length) / (MIXES - 1))]!)
    .map((group, k) => group.map((ship, i): Share => [ship, (i === k % group.length ? 2 : 1) / (group.length + 1)]));
  return [
    ...types.map((ship): Entry => ({ kind: 'SINGLE', pick: pickOf([[ship, 1]], room) })),
    ...pairs.map((shares): Entry => ({ kind: 'PAIR', pick: pickOf(shares, room) })),
    { kind: 'SENSIBLE', pick: pickOf(sensible(types), room) },
    ...mixes.map((shares): Entry => ({ kind: 'MIX', pick: pickOf(shares, room) })),
  ];
}

function fight(setup: ChallengeSetup, pick: ChallengePick, side: BaseSide): ChallengeScore {
  const made = challengeFleet(setup, pick);
  if (!made.ok) throw new Error(`${setup.id}: ${made.code} ${JSON.stringify(pick)}`);
  const b = createBattle({ ...setup, fleet: made.fleet, plan: { side, places: formationPlaces(made.fleet, 'STANDARD', 'ATTACK') } });
  while (!b.finished) stepBattle(b);
  const { stars, percent, ticks } = battleResult(b);
  return { stars, percent, ticks };
}

function measure([id, entry]: Task): Measured {
  const setup = challengeSetup(id);
  const [best] = BASE_SIDES.map((side): Row => ({ ...entry, side, score: fight(setup, entry.pick, side) })).sort((a, b) => compareChallenge(a.score, b.score));
  return [id, best!];
}

const share = (rows: readonly Row[], stars: number): number => rows.filter((r) => r.score.stars >= stars).length / rows.length;
const percentOf = (n: number): string => `${(100 * n).toFixed(0)} %`;
const told = ({ pick, score, side }: Row): string =>
  `${String(score.stars)}★ ${String(score.percent).padStart(3)} % ${(score.ticks / 30).toFixed(0).padStart(4)} s  ${side}  ${Object.entries(pick).filter(([, n]) => n > 0).map(([ship, n]) => `${ship} ${String(n)}`).join(', ')}`;
const verdict = (ok: boolean, line: string): void => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${line}`); };

function report(id: ChallengeId, measured: readonly Row[]): Row {
  const rows = [...measured].sort((a, b) => compareChallenge(a.score, b.score));
  const single = rows.find((r) => r.kind === 'SINGLE')!, plain = rows.find((r) => r.kind === 'SENSIBLE')!;
  const winners = new Set(rows.filter((r) => r.score.stars === 3).map((r) => biggest(r.pick)));
  const most = id === 'OPEN_GATE' ? 0.4 : 0.25, least = HARDEST.includes(id) ? 0.25 : 0.5;
  console.log(`\n${id}  ${String(rows.length)} fleets: 1★ or more ${percentOf(share(rows, 1))}, 2★ or more ${percentOf(share(rows, 2))}, 3★ ${percentOf(share(rows, 3))}`);
  for (const r of rows.slice(0, 5)) console.log(`        ${told(r)}`);
  console.log(`  alone ${told(single)}\n  plain ${told(plain)}`);
  const idle = challengeSetup(id).ships.map((s) => s.ship).filter((ship) => !rows.some((r) => r.score.stars === 3 && (r.pick[ship] ?? 0) > 0));
  if (idle.length > 0) console.log(`  in no fleet with three stars: ${idle.join(', ')}`);
  verdict(winners.size >= 2, `a. three stars with different biggest types: ${[...winners].join(', ') || 'none'}`);
  verdict(single.score.stars < 3, 'b. no single type takes three stars');
  verdict(share(rows, 3) <= most, `c. at most ${percentOf(most)} take three stars`);
  verdict(share(rows, 1) >= least, `d. at least ${percentOf(least)} take a star`);
  verdict(id === 'OPEN_GATE' || plain.score.stars < 3, 'e. the sensible mix does not take three stars');
  return rows[0]!;
}

const args = process.argv.slice(2);
const worker = args[0] === '--worker' ? Number(args[1]) : null;
const named = worker === null ? args : args.slice(2);
const ids = CHALLENGE_IDS.filter((id) => named.length === 0 || named.includes(id));
if (named.some((n) => !CHALLENGE_IDS.some((id) => id === n))) throw new Error(`any of: ${CHALLENGE_IDS.join(', ')}`);
if (worker !== null) {
  const tasks = ids.flatMap((id) => entriesOf(challengeSetup(id)).map((entry): Task => [id, entry]));
  console.log(JSON.stringify(tasks.filter((_, k) => k % WORKERS === worker).map(measure)));
} else {
  const tsx = fileURLToPath(new URL('../node_modules/tsx/dist/cli.mjs', import.meta.url));
  const parts = await Promise.all(Array.from({ length: WORKERS }, (_, k) => new Promise<Measured[]>((done, fail) => {
    let out = '';
    const child = spawn(process.execPath, ['--max-old-space-size=1024', tsx, fileURLToPath(import.meta.url), '--worker', String(k), ...ids], { stdio: ['ignore', 'pipe', 'inherit'] });
    child.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    child.on('exit', (code) => { if (code === 0) done(JSON.parse(out) as Measured[]); else fail(new Error(`worker ${String(k)} ended with ${String(code)}`)); });
  })));
  const best = ids.map((id) => report(id, parts.flat().filter(([of]) => of === id).map(([, row]) => row)));
  console.log(`\nALL ${String(ids.length)}`);
  for (let from = 0; from < CHALLENGE_IDS.length; from += ROUND) {
    const leads = new Map<ShipType, number>();
    for (const { pick } of best.filter((_, k) => CHALLENGE_IDS.slice(from, from + ROUND).includes(ids[k]!))) leads.set(biggest(pick), (leads.get(biggest(pick)) ?? 0) + 1);
    if (leads.size === 0) continue;
    verdict(Math.max(...leads.values()) <= 3, `weeks ${String(from + 1)} to ${String(from + ROUND)}, the biggest type of the best fleets: ${[...leads].map(([ship, n]) => `${ship} ${String(n)}`).join(', ')}`);
  }
}
