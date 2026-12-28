/**
 * THE BATTLE'S BALANCE, MEASURED (docs/orta-son-oyun-savas-plani-2026-12-24.md §7). Fleets of equal hangar room fight from
 * both sides; a number is what one side has left less what the other has, as a share of the room (+1 wins whole).
 *
 *   node_modules/.bin/tsx tools/battle-balance.ts ships    every ship type against every other (70 % of the room, the same escort)
 *   node_modules/.bin/tsx tools/battle-balance.ts added    what a fifth of the room given to a ship adds to two mixed fleets
 *   node_modules/.bin/tsx tools/battle-balance.ts parts    what each part (level 2) adds to three fleets
 *   node_modules/.bin/tsx tools/battle-balance.ts base     the same ships over the sample base: destruction and time
 *
 * It splits over four processes of 1 GiB each (a minute or two) and reads no database.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MODULES, MODULE_IDS, SHIPS, SHIP_TYPES, partFits, type ModuleId, type ShipType } from '../packages/rules/src/base2d/index.js';
import {
  BASE_SIDES, MEYDAN, battleResult, bodiesOf, createBattle, createField, formationPlaces, sampleKm5Base, stepBattle, stepField, type FleetShip,
} from '../packages/rules/src/siege2d/index.js';

type Mix = Partial<Record<ShipType, number>>;
type Cell = readonly [row: number, column: number, value: number];
interface Table { rows: string[]; columns: string[]; cell: (row: number, column: number) => number | null; bare: boolean }
const WORKERS = 4;

function fleet(mix: Mix, room: number, level: number, part?: ModuleId): FleetShip[] {
  const out: FleetShip[] = [];
  let left = room;
  const want = Object.entries(mix) as [ShipType, number][];
  const add = (ship: ShipType): void => {
    out.push({ ship, level: Math.min(level, SHIPS[ship].maxLevel), hpLost: 0, ...(part && partFits(ship, part) ? { modules: [{ id: part, level: 2 }] } : {}) });
    left -= SHIPS[ship].housing;
  };
  for (const [ship, share] of want) for (let i = Math.floor((room * share) / SHIPS[ship].housing); i > 0; i--) add(ship);
  for (const [ship] of want) while (left >= SHIPS[ship].housing) add(ship);
  return out;
}

function fight(a: FleetShip[], b: FleetShip[], seed: number): number {
  const s = createField({ seed, attack: { fleet: a, places: formationPlaces(a, 'STANDARD', 'ATTACK') }, defence: { fleet: b, formation: 'STANDARD' } });
  while (!s.finished && s.tick < MEYDAN.maxSeconds * MEYDAN.tickRate) stepField(s);
  const left = (team: 'ATTACK' | 'DEFENSE'): number => s.ships.filter((u) => u.alive && u.team === team)
    .reduce((n, u) => n + (SHIPS[u.ship].housing * u.hp) / u.maxHp / bodiesOf(u.ship), 0);
  return (left('ATTACK') - left('DEFENSE')) / a.reduce((n, f) => n + SHIPS[f.ship].housing, 0);
}
const duel = (a: FleetShip[], b: FleetShip[], seeds = 1): number => {
  let sum = 0;
  for (let k = 1; k <= seeds; k++) sum += fight(a, b, k) - fight(b, a, k + seeds);
  return sum / (2 * seeds);
};

const MIX: Mix = { SHIELD: 0.2, BULWARK: 0.15, SNIPER: 0.3, REPAIR: 0.1, BOMBER: 0.1, HUNTER: 0.15 };
const FRONT: Mix = { BULWARK: 0.35, SHIELD: 0.15, HUNTER: 0.3, REPAIR: 0.2 };
const mono = (ship: ShipType): Mix => ({ SHIELD: 0.2, REPAIR: 0.1, [ship]: 0.7 });
const FOES: Readonly<Record<string, Mix>> = {
  swarm: mono('SWARM'), snipe: mono('SNIPER'), lance: mono('LANCER'), bomb: { BOMBER: 0.6, BULWARK: 0.3, REPAIR: 0.1 },
  dive: { ASSASSIN: 0.6, HUNTER: 0.3, REPAIR: 0.1 }, dome: { GUARDIAN: 0.35, SNIPER: 0.45, REPAIR: 0.2 }, sweep: { COLOSSUS: 0.5, SHIELD: 0.3, REPAIR: 0.2 },
};
/** `own` with `share` of its room given to `ship`. */
const withSome = (own: Mix, ship: ShipType | undefined, share: number): Mix =>
  (ship ? { [ship]: 0, ...Object.fromEntries(Object.entries(own).map(([t, s]) => [t, s * (1 - share)])), ...{ [ship]: (own[ship] ?? 0) * (1 - share) + share } } : own);

function against(rows: string[], owns: Readonly<Record<string, Mix>>, value: (row: number, own: Mix, foe: Mix) => number): Table {
  const pairs = Object.entries(owns).flatMap(([o, own]) => Object.entries(FOES).map(([f, foe]) => ({ name: `${o}>${f}`, own, foe })));
  return { rows, columns: pairs.map((p) => p.name), bare: true, cell: (r, c) => value(r, pairs[c]!.own, pairs[c]!.foe) };
}

const fighters = SHIP_TYPES.filter((t) => t !== 'REPAIR' && t !== 'SHIELD');
const TABLES: Readonly<Record<string, () => Table>> = {
  ships: () => ({ rows: fighters, columns: fighters, bare: false, cell: (r, c) => (r < c ? duel(fleet(mono(fighters[r]!), 180, 3), fleet(mono(fighters[c]!), 180, 3)) : null) }),
  added: () => against(['BARE', ...fighters], { mix: MIX, front: FRONT }, (r, own, foe) => duel(fleet(withSome(own, fighters[r - 1], 0.2), 180, 3), fleet(foe, 180, 3), 2)),
  parts: () => against(['BARE', ...MODULE_IDS], { tank: { BULWARK: 0.45, SHIELD: 0.2, SNIPER: 0.25, REPAIR: 0.1 }, guns: { SNIPER: 0.4, SHREDDER: 0.1, SHIELD: 0.2, GUARDIAN: 0.2, REPAIR: 0.1 } },
    (r, own, foe) => duel(fleet(own, 130, 3, MODULE_IDS[r - 1]), fleet(foe, 130, 3))),
  base: () => ({
    rows: ['BARE', ...fighters], columns: ['60 room %', '60 room s', '90 room %', '90 room s'], bare: false,
    cell: (r, c) => {
      const ships = fleet(withSome(MIX, fighters[r - 1], 0.3), c < 2 ? 60 : 90, 2);
      let sum = 0;
      for (const side of BASE_SIDES) {
        const b = createBattle({ layout: sampleKm5Base(), seed: 3, fleet: ships, plan: { side, places: formationPlaces(ships, 'STANDARD', 'ATTACK') }, held: [], formation: 'STANDARD' });
        while (!b.finished) stepBattle(b);
        sum += c % 2 === 0 ? battleResult(b).percent : b.tick / 30;
      }
      return sum / BASE_SIDES.length;
    },
  }),
};

function print(name: string, table: Table, cells: readonly Cell[]): void {
  const grid = table.rows.map(() => table.columns.map(() => 0));
  for (const [r, c, v] of cells) { grid[r]![c] = v; if (name === 'ships') grid[c]![r] = -v; }
  if (table.bare) for (const row of grid.slice(1)) row.forEach((v, c) => { row[c] = v - grid[0]![c]!; });
  console.log(`${table.bare ? 'BARE as it ends; the rest what it adds\n' : ''}${' '.repeat(18)}${table.columns.map((c) => c.slice(0, 11).padStart(12)).join('')}${'average'.padStart(10)}`);
  grid.forEach((row, r) => { console.log(`${table.rows[r]!.padEnd(18)}${row.map((v) => v.toFixed(2).padStart(12)).join('')}${(row.reduce((a, b) => a + b, 0) / row.length).toFixed(2).padStart(10)}`); });
  if (name === 'parts') console.log(`workshop level: ${MODULE_IDS.map((id) => `${id} ${String(MODULES[id].workshopLevel)}`).join(', ')}`);
}

const [name = 'ships', worker] = process.argv.slice(2);
const make = TABLES[name];
if (!make) throw new Error(`one of: ${Object.keys(TABLES).join(', ')}`);
const table = make();
if (worker !== undefined) {
  const cells: Cell[] = [];
  table.rows.forEach((_, r) => { table.columns.forEach((_c, c) => {
    if ((r * table.columns.length + c) % WORKERS !== Number(worker)) return;
    const v = table.cell(r, c);
    if (v !== null) cells.push([r, c, v]);
  }); });
  console.log(JSON.stringify(cells));
} else {
  const tsx = fileURLToPath(new URL('../node_modules/tsx/dist/cli.mjs', import.meta.url));
  const parts = await Promise.all(Array.from({ length: WORKERS }, (_, k) => new Promise<Cell[]>((done, fail) => {
    let out = '';
    const child = spawn(process.execPath, ['--max-old-space-size=1024', tsx, fileURLToPath(import.meta.url), name, String(k)], { stdio: ['ignore', 'pipe', 'inherit'] });
    child.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    child.on('exit', (code) => { if (code === 0) done(JSON.parse(out) as Cell[]); else fail(new Error(`worker ${String(k)} ended with ${String(code)}`)); });
  })));
  print(name, table, parts.flat());
}
