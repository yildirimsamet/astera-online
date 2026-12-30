/**
 * THE COMMANDER SHIPS IN FULL FLEETS (2026-12-30): equal fleets that fill the hangars of a Command Center tier, four mixes of
 * them, four formations, both sides, the ship at that tier's top level (`maxCommanderLevel`). Field only, no lab research; every
 * number read from `COMMANDER_HULL_SPECS`.
 * Run: npx tsx tools/commander-balance.ts <tier> <HISAR:AKINCI | w-HISAR | v-HISAR> [battles a side, 32]
 *   HISAR:AKINCI  how often the first beats the second, which fell first and when
 *   w-HISAR       how much more fleet the ship is worth
 *   v-HISAR       against an equal fleet without a ship: wins, and how long it lives
 */
import { SHIPS, isCommanderHull, levelsOf, limitAt, maxCommanderLevel, mixedFleet, neutralSeed, templateBase, type CommanderHull, type ShipType } from '../packages/rules/src/base2d/index.js';
import { createBattle, formationPlaces, stepBattle, type FieldState, type FleetShip, type Formation, type SiegeTeam } from '../packages/rules/src/siege2d/index.js';

const FORMS: readonly Formation[] = ['STANDARD', 'PINCER', 'HOOK', 'FORTRESS'];
/** The tier's own mix, one leaning on guns, one on bodies, one on numbers: the same ships and levels in other shares. */
const LEANS: readonly Partial<Record<ShipType, number>>[] = [
  {}, { SNIPER: 3, HUNTER: 2, SHIELD: 0.7, BOMBER: 0.5 }, { SHIELD: 2, GUARDIAN: 2, SNIPER: 2, BOMBER: 0.4, HUNTER: 0.7 }, { SWARM: 5, BOMBER: 0.5, HUNTER: 0.7 },
];
const TICKS = 30;

const [kmArg, mode = '', battlesArg = '32'] = process.argv.slice(2);
const km = Number(kmArg), battles = Number(battlesArg), level = maxCommanderLevel(km);
const [x, y] = (/^[wv]-/.test(mode) ? [mode.slice(2)] : mode.split(':')) as [string, string?];
if (level < 1 || !Number.isInteger(battles) || battles < 1 || !isCommanderHull(x) || (y !== undefined ? !isCommanderHull(y) : !/^[wv]-/.test(mode))) {
  console.error('Usage: npx tsx tools/commander-balance.ts <tier, 4 and up> <HISAR:AKINCI | w-HISAR | v-HISAR> [battles a side]');
  process.exit(1);
}
const rival = y as CommanderHull | undefined;

const room = limitAt('FLEET_HANGAR', km) * Math.max(...levelsOf('FLEET_HANGAR').filter((l) => l.km <= km).map((l) => l.housing ?? 0));
const own: readonly FleetShip[] = mixedFleet(km, neutralSeed('f0'), room);
const kinds = [...new Map(own.map((s) => [s.ship, s])).values()];

/** The four mixes, each filling `scale` times the hangars. */
const fleetsOf = (scale: number): FleetShip[][] => LEANS.map((lean) => {
  const wanted = kinds.map((k) => ({ k, n: own.filter((s) => s.ship === k.ship).length * (lean[k.ship] ?? 1) }));
  const fill = (room * scale) / wanted.reduce((sum, { k, n }) => sum + n * SHIPS[k.ship].housing, 0);
  return wanted.flatMap(({ k, n }) => Array.from({ length: Math.max(1, Math.round(n * fill)) }, () => ({ ...k })));
});
const plain = fleetsOf(1);

/** The share of its fleet's hull a side has left. */
const hullLeft = (field: FieldState, team: SiegeTeam): number => {
  let hp = 0, max = 0;
  for (const u of field.ships) if (u.team === team && u.fleetIdx >= 0) { max += u.maxHp; if (u.alive) hp += Math.max(0, u.hp); }
  return hp / max;
};

interface Fought { won: boolean; margin: number; ticks: number; down: number | null; rivalDown: number | null; struck: boolean }

function fight(theirs: FleetShip[][], k: number, attack: boolean): Fought {
  const mix = k % 4, set = k >> 2, seed = neutralSeed(String(k));
  const [mine, other]: [SiegeTeam, SiegeTeam] = attack ? ['ATTACK', 'DEFENSE'] : ['DEFENSE', 'ATTACK'];
  const [fleet, home] = attack ? [plain[mix]!, theirs[mix]!] : [theirs[mix]!, plain[mix]!];
  const [attacker, defender] = attack ? [x as CommanderHull, rival] : [rival, x as CommanderHull];
  const s = createBattle({
    layout: templateBase(km, seed), seed, fleet, held: [{ buildingId: 'fh', ships: home }], formation: FORMS[(k + 2 * set + (k >> 4)) % 4]!,
    plan: { side: 'S', places: formationPlaces(fleet, FORMS[set % 4]!, 'ATTACK') },
    ...(attacker ? { attackerCommander: { hull: attacker, level }, autoCommanderFrom: 0 } : {}),
    ...(defender ? { defenderCommander: { hull: defender, level } } : {}),
  });
  const ship = s.field.ships.find((u) => u.commander && u.team === mine)!, foe = s.field.ships.find((u) => u.commander && u.team === other);
  let down: number | null = null, rivalDown: number | null = null, struck = false;
  while (!s.finished && s.phase === 'FIELD') {
    stepBattle(s);
    if (!ship.alive) down ??= s.tick;
    if (foe && !foe.alive) rivalDown ??= s.tick;
    if (foe) struck ||= s.field.events.some((e) => e.kind === 'HIT' && e.by === ship.idx && e.to === foe.idx);
  }
  return { won: (s.phase === 'SIEGE') === attack, margin: hullLeft(s.field, mine) - hullLeft(s.field, other), ticks: s.tick, down, rivalDown, struck };
}

const fightAll = (theirs: FleetShip[][]): Fought[] => [true, false].flatMap((attack) => Array.from({ length: battles }, (_, k) => fight(theirs, k, attack)));
const mean = (of: readonly number[]): number => of.reduce((sum, v) => sum + v, 0) / Math.max(1, of.length);
const share = (of: readonly Fought[], is: (f: Fought) => boolean): string => `${String(Math.round((100 * of.filter(is).length) / of.length))} %`;
const seconds = (ticks: number): string => `${(ticks / TICKS).toFixed(0)} s`;
const margin = (of: readonly Fought[]): number => mean(of.map((f) => f.margin));
const at = `KM${String(km)} lv${String(level)}  ${x}`;

if (mode.startsWith('w-')) {
  // Where a fleet with the ship and a bigger one without it come out even: the line through two margins, read at zero.
  const [low, high] = [margin(fightAll(fleetsOf(1.1))), margin(fightAll(fleetsOf(1.3)))];
  console.log(`${at} worth +${String(Math.round(100 * (0.1 + (low / (low - high)) * 0.2)))} % fleet  (margins ${low.toFixed(2)} ${high.toFixed(2)})`);
} else if (rival === undefined) {
  const all = fightAll(plain);
  console.log(`${at} against an equal fleet without one: ${share(all, (f) => f.won)}  margin ${margin(all).toFixed(2)}  | down ${share(all, (f) => f.down !== null)}, lives ${seconds(mean(all.map((f) => f.down ?? f.ticks)))} of ${seconds(mean(all.map((f) => f.ticks)))}`);
} else {
  const all = fightAll(plain), fell = (which: 'down' | 'rivalDown'): string => `${share(all, (f) => f[which] !== null)} at ${seconds(mean(all.flatMap((f) => f[which] ?? [])))}`;
  const first = share(all, (f) => f.rivalDown !== null && (f.down === null || f.rivalDown < f.down));
  console.log(`${at} > ${rival}  ${share(all, (f) => f.won)}  margin ${margin(all).toFixed(2)}  | ${rival} fell first ${first}, ${x} down ${fell('down')}, ${rival} down ${fell('rivalDown')}, ${x} struck it ${share(all, (f) => f.struck)}, field ${seconds(mean(all.map((f) => f.ticks)))}`);
}
