/**
 * THE THREE COMMANDER SHIPS ON THE FIELD (phase 14C, owner 2026-12-29): how often each beats the one it should, and how much more
 * fleet each is worth. Field only, equal fleets, both sides, no lab research; every number read from `COMMANDER_HULL_SPECS`.
 * Goals: each pair 58–67 % at levels 3, 5 and 9; no ship worth more than 15 % more fleet.
 * Run: npx tsx tools/commander-balance.ts   (under a minute on a free PC; `full` for twice the battles)
 */
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { COMMANDER_HULLS, neutralSeed, templateBase, type CommanderHull, type ShipType } from '../packages/rules/src/base2d/index.js';
import { createBattle, formationPlaces, stepBattle, type FieldState, type FleetShip, type Formation, type SiegeTeam } from '../packages/rules/src/siege2d/index.js';

const LEVELS = [3, 5, 9] as const;
/** Each hull and the one it should beat (`COMMANDER_EDGE`). */
const PAIRS = [['HISAR', 'AKINCI'], ['AKINCI', 'KILAVUZ'], ['KILAVUZ', 'HISAR']] as const;
const FORMS: readonly Formation[] = ['STANDARD', 'PINCER', 'HOOK', 'FORTRESS'];
const EXTRA = [1.1, 1.3] as const;
const THREADS = 6;

const fleetOf = (mix: Partial<Record<ShipType, number>>): FleetShip[] =>
  (Object.entries(mix) as [ShipType, number][]).flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship, level: 3, hpLost: 0 })));
const FLEETS = [
  fleetOf({ SHIELD: 3, SNIPER: 6, BULWARK: 3, SWARM: 4, REPAIR: 1 }),
  fleetOf({ BULWARK: 5, HUNTER: 5, SNIPER: 4, REPAIR: 2 }),
  fleetOf({ SWARM: 10, SHIELD: 3, ASSASSIN: 3, SNIPER: 3 }),
];

interface Job { id: number; x: CommanderHull; y: CommanderHull | null; level: number; extra: number; every: number }
interface Score { id: number; won: number; fought: number; margin: number }

/** `extra` times the fleet, the added ships taken evenly from its own mix. */
const grown = (fleet: FleetShip[], extra: number): FleetShip[] => {
  const more = Math.round(fleet.length * (extra - 1));
  return [...fleet, ...Array.from({ length: more }, (_, i) => fleet[Math.floor((i * fleet.length) / more)]!)];
};

/** The share of its fleet's hull a side has left. */
const hullLeft = (field: FieldState, team: SiegeTeam): number => {
  let hp = 0, max = 0;
  for (const u of field.ships) if (u.team === team && u.fleetIdx >= 0) { max += u.maxHp; if (u.alive) hp += Math.max(0, u.hp); }
  return hp / max;
};

function fight({ x, y, level, extra, every }: Omit<Job, 'id'>): Omit<Score, 'id'> {
  let won = 0, fought = 0, margin = 0;
  const side = (attack: boolean) => {
    FLEETS.forEach((mix, f) => { FORMS.forEach((af, i) => { FORMS.forEach((df, j) => {
      if ((i + j + f) % every !== 0) return;
      const seed = neutralSeed(`${af}${df}${String(f)}`), theirs = grown(mix, extra);
      const fleet = attack ? mix : theirs, home = attack ? theirs : mix;
      const attacker = attack ? x : y, defender = attack ? y : x;
      const s = createBattle({
        layout: templateBase(5, seed), seed, fleet, held: [{ buildingId: 'fh', ships: home }], formation: df,
        plan: { side: 'S', places: formationPlaces(fleet, af, 'ATTACK') },
        ...(attacker ? { attackerCommander: { hull: attacker, level }, autoCommanderFrom: 0 } : {}),
        ...(defender ? { defenderCommander: { hull: defender, level } } : {}),
      });
      while (!s.finished && s.phase === 'FIELD') stepBattle(s);
      const mine = hullLeft(s.field, attack ? 'ATTACK' : 'DEFENSE'), other = hullLeft(s.field, attack ? 'DEFENSE' : 'ATTACK');
      fought++;
      if ((s.phase === 'SIEGE') === attack) won++;
      margin += mine - other;
    }); }); });
  };
  side(true);
  side(false);
  return { won, fought, margin: margin / fought };
}

if (!isMainThread) parentPort!.on('message', (job: Job) => { parentPort!.postMessage({ id: job.id, ...fight(job) } satisfies Score); });
else {
  const full = process.argv.includes('full'), jobs: Job[] = [];
  const add = (x: CommanderHull, y: CommanderHull | null, level: number, extra: number): number => jobs.push({ id: jobs.length, x, y, level, extra, every: (full ? 1 : 2) * (y ? 1 : 2) }) - 1;
  const pairs = PAIRS.map(([x, y]) => ({ x, y, ids: LEVELS.map((l) => add(x, y, l, 1)) }));
  const worth = COMMANDER_HULLS.map((x) => ({ x, ids: LEVELS.map((l) => EXTRA.map((extra) => add(x, null, l, extra))) }));

  // A worker starts without the tsx loader.
  const boot = `import { register } from 'tsx/esm/api'; register(); await import(${JSON.stringify(import.meta.url)});`;
  const scores: Score[] = [], queue = [...jobs];
  await Promise.all(Array.from({ length: THREADS }, () => new Promise<void>((done, failed) => {
    const worker = new Worker(boot, { eval: true, resourceLimits: { maxOldGenerationSizeMb: 512 } });
    const next = (): void => { const job = queue.shift(); if (job) worker.postMessage(job); else void worker.terminate().then(() => { done(); }); };
    worker.on('message', (s: Score) => { scores[s.id] = s; next(); });
    worker.on('error', failed);
    next();
  })));

  const cell = (text: string): string => text.padStart(12);
  const line = (name: string, cells: string[]): void => { console.log(name.padEnd(20) + cells.map(cell).join('')); };
  line('wins (goal 58–67 %)', LEVELS.map((l) => `level ${String(l)}`));
  for (const { x, y, ids } of pairs) line(`${x} > ${y}`, ids.map((id) => `${String(Math.round((100 * scores[id]!.won) / scores[id]!.fought))} %`));
  console.log('');
  line('worth (at most 15 %)', LEVELS.map((l) => `level ${String(l)}`));
  // Where a fleet with the ship and a bigger one without it come out even: the line through the margins, read at zero.
  for (const { x, ids } of worth) line(x, ids.map((at) => {
    const [low, high] = at.map((id) => scores[id]!.margin) as [number, number], [from, to] = EXTRA;
    return `+${String(Math.round(100 * (from + (low / (low - high)) * (to - from) - 1)))} %`;
  }));
}
