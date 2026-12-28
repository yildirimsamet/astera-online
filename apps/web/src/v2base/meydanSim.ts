import { MODULE_IDS, MODULE_MAX_LEVEL, SHIPS, SHIP_TYPES, wornModules, type ModuleId, type ShipType } from '@astera/rules/base2d';
import {
  MEYDAN,
  createField,
  formationPlaces,
  sampleKm5Base,
  sampleShips,
  stepField,
  type BattleState,
  type FleetShip,
  type Formation,
  type SiegeLayoutItem,
} from '@astera/rules/siege2d';
import type { FieldTally } from './fieldStory.js';
import { beginBattle, chooseFormation, commitPlan, confirmSide, scoutSession, type LiveRaid } from './liveRaid.js';

/**
 * MEYDAN WYSIWYG SIMULATOR MODEL (2026-12-14).
 *
 * Pure helpers wrapping the REAL `@astera/rules/siege2d` battle engine and `LiveRaid` state so
 * every rule change (Faz 1 `v4.0` physics, Faz 2 Early 6 ships, Faz 3 Tier-1 modules, Faz 4 VFX)
 * shows up immediately in the 3D simulator with zero duplicated logic.
 */
export type SimTeamKey = 'attack' | 'defense';

export interface SimSideConfig {
  counts: Partial<Record<ShipType, number>>;
  level: number;
  formation: Formation;
  /** The parts each ship type wears (Faz 3), all at `partLevel`; one slot, as a Tier-1 workshop gives. */
  loadouts: Partial<Record<ShipType, readonly ModuleId[]>>;
  partLevel: number;
}

export interface SimConfig {
  attack: SimSideConfig;
  defense: SimSideConfig;
  seed: number;
  /** Stop and inspect as soon as the fleet-vs-fleet Meydan ends, without advancing into Siege. */
  fieldOnly: boolean;
}

export interface SimPreset {
  id: string;
  label: string;
  note: string;
  config: SimConfig;
}

const MAX_COUNT_PER_SHIP = 40;
const MIN_LEVEL = 1;
const MAX_LEVEL = 5;
const MAX_BENCH_TICKS = MEYDAN.maxSeconds * MEYDAN.tickRate;
/** Part slots a ship has in the simulator: the Tier-1 workshop's one. */
const SIM_SLOTS = 1;

export const SIM_PRESETS: readonly SimPreset[] = [
  {
    id: 'corrosive-vs-iron',
    label: 'Aşındıran Sürü vs Demir Duvar',
    note: 'KM 3 (90h) — 6 Early gemi + 3 menzil bandı (Yakın·Orta·Uzak) ve 3’lü sinerji testi',
    config: {
      attack: { counts: { SHIELD: 3, SHREDDER: 3, SWARM: 10 }, level: 1, formation: 'STANDARD', loadouts: {}, partLevel: 1 },
      defense: { counts: { BULWARK: 6, REPAIR: 2, SNIPER: 10 }, level: 1, formation: 'STANDARD', loadouts: {}, partLevel: 1 },
      seed: 1,
      fieldOnly: true,
    },
  },
  {
    id: 'mirror-km3',
    label: '6 Gemi Ayna (90h)',
    note: 'Tüm Early gemilerle birebir ayna — yön yanlılığı ve tam simetri testi',
    config: {
      attack: { counts: { SHIELD: 3, BULWARK: 3, SWARM: 4, SNIPER: 4, REPAIR: 1, SHREDDER: 2 }, level: 1, formation: 'STANDARD', loadouts: {}, partLevel: 1 },
      defense: { counts: { SHIELD: 3, BULWARK: 3, SWARM: 4, SNIPER: 4, REPAIR: 1, SHREDDER: 2 }, level: 1, formation: 'STANDARD', loadouts: {}, partLevel: 1 },
      seed: 1,
      fieldOnly: true,
    },
  },
  {
    id: 'early-km2',
    label: 'KM 2 Düello (40h)',
    note: 'Zırhlı+Tamirci+Nişancı vs Kalkan+Nişancı — erken oyun 3 bant ayrımı',
    config: {
      attack: { counts: { BULWARK: 2, REPAIR: 2, SNIPER: 4 }, level: 1, formation: 'STANDARD', loadouts: {}, partLevel: 1 },
      defense: { counts: { SHIELD: 3, SNIPER: 5 }, level: 1, formation: 'STANDARD', loadouts: {}, partLevel: 1 },
      seed: 1,
      fieldOnly: true,
    },
  },
  {
    id: 'swarm-vs-bulwark',
    label: 'Sürü vs Zırhlı (60h)',
    note: 'Düz zırh + 2 hedefli yarılma ile fiziksel taş-kağıt-makas testi',
    config: {
      attack: { counts: { SWARM: 12 }, level: 1, formation: 'PINCER', loadouts: {}, partLevel: 1 },
      defense: { counts: { BULWARK: 10 }, level: 1, formation: 'STANDARD', loadouts: {}, partLevel: 1 },
      seed: 1,
      fieldOnly: true,
    },
  },
  // The mid and end game (docs/orta-son-oyun-savas-plani-2026-12-24.md): one a new ship, with the parts that go with it.
  {
    id: 'hook-vs-backline',
    label: 'Çengel vs arka hat',
    note: 'KM 7 — Çengel, Kalkanların arkasındaki Nişancıları öne çeker; savunan Bağ ve Kaçış takar',
    config: {
      attack: { counts: { HOOK: 6, HUNTER: 6, SHIELD: 2 }, level: 2, formation: 'STANDARD', loadouts: { HUNTER: ['RUN_UP'], SHIELD: ['REACTIVE_PLATES'] }, partLevel: 2 },
      defense: { counts: { SHIELD: 3, SNIPER: 10, REPAIR: 2 }, level: 2, formation: 'STANDARD', loadouts: { SNIPER: ['EVADE'], SHIELD: ['TETHER'] }, partLevel: 2 },
      seed: 1,
      fieldOnly: true,
    },
  },
  {
    id: 'mirror-vs-long-guns',
    label: 'Ayna vs uzun menzil',
    note: 'KM 9 — Ayna, önden gelen Nişancı ve Mızrakçı atışını geri yollar; yandan giren Bombacıya dayanamaz',
    config: {
      attack: { counts: { MIRROR: 5, SHREDDER: 5, REPAIR: 2 }, level: 2, formation: 'STANDARD', loadouts: { SHREDDER: ['RICOCHET'] }, partLevel: 2 },
      defense: { counts: { SNIPER: 8, LANCER: 4, BULWARK: 4 }, level: 2, formation: 'STANDARD', loadouts: { SNIPER: ['AVENGER'], BULWARK: ['REACTIVE_PLATES'] }, partLevel: 2 },
      seed: 1,
      fieldOnly: true,
    },
  },
  {
    id: 'colossus-vs-pack',
    label: 'Kolos vs sıkı blok',
    note: 'KM 10 — Kolos’un ışını sıkı duran filoyu yakar; Girdap toplar, ışın tarar. Hızlı kanat gemileri Kolos’a yetişir',
    config: {
      attack: { counts: { COLOSSUS: 3, VORTEX: 3, SHIELD: 2 }, level: 2, formation: 'STANDARD', loadouts: { COLOSSUS: ['AVENGER'] }, partLevel: 2 },
      defense: { counts: { SHIELD: 3, SNIPER: 8, REPAIR: 3, BULWARK: 4 }, level: 2, formation: 'FORTRESS', loadouts: { SNIPER: ['RICOCHET'] }, partLevel: 2 },
      seed: 1,
      fieldOnly: true,
    },
  },
];

export function presetConfig(id: string): SimConfig {
  const found = SIM_PRESETS.find((p) => p.id === id) ?? SIM_PRESETS[0]!;
  return {
    attack: copySide(found.config.attack),
    defense: copySide(found.config.defense),
    seed: found.config.seed,
    fieldOnly: found.config.fieldOnly,
  };
}

export function housingTotal(counts: Partial<Record<ShipType, number>>): number {
  let sum = 0;
  for (const ship of SHIP_TYPES) {
    const n = counts[ship] ?? 0;
    if (n > 0) sum += n * SHIPS[ship].housing;
  }
  return sum;
}

export function buildSimFleet(side: SimSideConfig): FleetShip[] {
  const clampedLevel = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(side.level)));
  const out: FleetShip[] = [];
  for (const ship of SHIP_TYPES) {
    const count = Math.max(0, Math.min(MAX_COUNT_PER_SHIP, Math.round(side.counts[ship] ?? 0)));
    if (count > 0) {
      const level = Math.min(clampedLevel, SHIPS[ship].maxLevel);
      const worn = wornModules(ship, side.loadouts[ship] ?? [], () => side.partLevel, SIM_SLOTS);
      out.push(...sampleShips(ship, level, count).map((f) => (worn.length > 0 ? { ...f, modules: worn } : f)));
    }
  }
  return out;
}

export function withShipCount(config: SimConfig, team: SimTeamKey, ship: ShipType, count: number): SimConfig {
  const next = Math.max(0, Math.min(MAX_COUNT_PER_SHIP, Math.round(count)));
  const prev = config[team];
  const counts: Partial<Record<ShipType, number>> = {};
  for (const s of SHIP_TYPES) {
    const val = s === ship ? next : (prev.counts[s] ?? 0);
    if (val > 0) counts[s] = val;
  }
  return { ...config, [team]: { ...prev, counts } };
}

export function withSideLevel(config: SimConfig, team: SimTeamKey, level: number): SimConfig {
  const clamped = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.round(level)));
  return { ...config, [team]: { ...config[team], level: clamped } };
}

export function withSideFormation(config: SimConfig, team: SimTeamKey, formation: Formation): SimConfig {
  return { ...config, [team]: { ...config[team], formation } };
}

/** The parts a ship of this type can wear (the rules' own check: a part that needs a weapon skips a ship without one). */
export const partsFor = (ship: ShipType): ModuleId[] => MODULE_IDS.filter((id) => wornModules(ship, [id], () => 1, 1).length > 0);

/** Set (or with an empty list, clear) the parts a ship type wears on one side. */
export function withLoadout(config: SimConfig, team: SimTeamKey, ship: ShipType, modules: readonly ModuleId[]): SimConfig {
  const { [ship]: _gone, ...rest } = config[team].loadouts;
  return { ...config, [team]: { ...config[team], loadouts: modules.length === 0 ? rest : { ...rest, [ship]: [...modules] } } };
}

export function withPartLevel(config: SimConfig, team: SimTeamKey, level: number): SimConfig {
  return { ...config, [team]: { ...config[team], partLevel: Math.max(1, Math.min(MODULE_MAX_LEVEL, Math.round(level))) } };
}

const copySide = (side: SimSideConfig): SimSideConfig => ({ ...side, counts: { ...side.counts }, loadouts: { ...side.loadouts } });

export function swapSides(config: SimConfig): SimConfig {
  return { ...config, attack: copySide(config.defense), defense: copySide(config.attack) };
}

const SIM_LAYOUT: SiegeLayoutItem[] = sampleKm5Base();

/**
 * Create a live 3D raid session already focused on the south Meydan strip (`step: 'FORM'`),
 * with both sides' ships lined up so the owner can inspect, drag-reposition, or launch immediately.
 */
export function createSimSession(config: SimConfig): LiveRaid {
  const attackFleet = buildSimFleet(config.attack);
  const defenseFleet = buildSimFleet(config.defense);
  const live = scoutSession({
    raidId: `sim-${String(config.seed)}`,
    layout: SIM_LAYOUT,
    fleet: attackFleet,
    defence: { fleet: defenseFleet, formation: config.defense.formation },
  });
  confirmSide(live);
  chooseFormation(live, config.attack.formation);
  return live;
}

/** Commit the current (possibly hand-edited) field line-up and start the real battle engine. */
export function startSimBattle(live: LiveRaid, config: SimConfig): void {
  if (!commitPlan(live)) return;
  const defenseFleet = buildSimFleet(config.defense);
  beginBattle(live, {
    seed: config.seed,
    layout: live.layout,
    garrisons: defenseFleet.length > 0 ? [{ buildingId: 'fh1', ships: defenseFleet }] : [],
    formation: config.defense.formation,
  });
}

export interface TeamTelemetry {
  aliveBodies: number;
  totalBodies: number;
  hpPct: number;
  barrierPct: number;
  hasBarrier: boolean;
  blocked: number;
  overloads: number;
  dealtByShip: Partial<Record<ShipType, number>>;
}

export interface FieldTelemetry {
  phase: 'PREP' | 'FIELD' | 'SIEGE' | 'DONE';
  seconds: number;
  fieldFinished: boolean;
  fieldWinner: 'ATTACK' | 'DEFENSE' | 'DRAW' | null;
  attack: TeamTelemetry;
  defense: TeamTelemetry;
}

function teamStats(battle: BattleState, tally: FieldTally, team: 'ATTACK' | 'DEFENSE'): TeamTelemetry {
  let aliveBodies = 0;
  let totalBodies = 0;
  let hp = 0;
  let maxHp = 0;
  let barrier = 0;
  let barrierMax = 0;
  for (const u of battle.field.ships) {
    if (u.team !== team) continue;
    totalBodies++;
    maxHp += u.maxHp;
    barrierMax += u.barrierMax;
    if (u.alive) {
      aliveBodies++;
      hp += Math.max(0, u.hp);
      if (u.down === 0) barrier += Math.max(0, u.barrier);
    }
  }
  const dealtByShip: Partial<Record<ShipType, number>> = {};
  for (const [ship, amount] of Object.entries(tally.dealt[team]) as [ShipType, number][]) {
    if (amount > 0) dealtByShip[ship] = Math.round(amount);
  }
  return {
    aliveBodies,
    totalBodies,
    hpPct: maxHp > 0 ? (hp / maxHp) * 100 : 0,
    barrierPct: barrierMax > 0 ? (barrier / barrierMax) * 100 : 0,
    hasBarrier: barrierMax > 0,
    blocked: tally.blocked[team],
    overloads: tally.overloads.filter((o) => o.team === team).length,
    dealtByShip,
  };
}

export function snapshotFieldStats(battle: BattleState | null, tally: FieldTally): FieldTelemetry {
  if (!battle) {
    const empty: TeamTelemetry = { aliveBodies: 0, totalBodies: 0, hpPct: 100, barrierPct: 100, hasBarrier: false, blocked: 0, overloads: 0, dealtByShip: {} };
    return { phase: 'PREP', seconds: 0, fieldFinished: false, fieldWinner: null, attack: empty, defense: empty };
  }
  const f = battle.field;
  const fieldWinner: FieldTelemetry['fieldWinner'] = !f.finished ? null : f.winner ?? 'DRAW';
  const phase: FieldTelemetry['phase'] = battle.finished ? 'DONE' : battle.phase;
  return {
    phase,
    seconds: f.tick / MEYDAN.tickRate,
    fieldFinished: f.finished,
    fieldWinner,
    attack: teamStats(battle, tally, 'ATTACK'),
    defense: teamStats(battle, tally, 'DEFENSE'),
  };
}

export interface BatchSummary {
  totalMatches: number;
  /** Wins for the configured ATTACK fleet (across both normal and swapped sides). */
  attackWins: number;
  /** Wins for the configured DEFENSE fleet (across both normal and swapped sides). */
  defenseWins: number;
  draws: number;
  /** Wins for configured ATTACK fleet when playing on ATTACK side (south). */
  forwardAtkWins: number;
  /** Wins for configured ATTACK fleet when playing on DEFENSE side (north). */
  swappedAtkWins: number;
  avgSeconds: number;
  elapsedMs: number;
}

/**
 * Run `seeds` × 2 bidirectional matches directly on `@astera/rules/siege2d`'s `createField`/`stepField`
 * to check both win rate AND side-symmetry bias in real time inside the browser.
 */
export function runBatchBenchmark(config: SimConfig, seeds = 10): BatchSummary {
  const atkFleet = buildSimFleet(config.attack);
  const defFleet = buildSimFleet(config.defense);
  if (atkFleet.length === 0 || defFleet.length === 0) {
    return { totalMatches: 0, attackWins: 0, defenseWins: 0, draws: 0, forwardAtkWins: 0, swappedAtkWins: 0, avgSeconds: 0, elapsedMs: 0 };
  }
  const atkPlaces = formationPlaces(atkFleet, config.attack.formation, 'ATTACK');
  const swappedAtkPlaces = formationPlaces(defFleet, config.defense.formation, 'ATTACK');
  const start = performance.now();
  let attackWins = 0;
  let defenseWins = 0;
  let draws = 0;
  let forwardAtkWins = 0;
  let swappedAtkWins = 0;
  let totalTicks = 0;
  const count = Math.max(1, Math.min(25, Math.round(seeds)));

  for (let i = 0; i < count; i++) {
    const seed = config.seed + i;
    // Direction 1: config.attack as ATTACK vs config.defense as DEFENSE
    const f1 = createField({
      seed,
      attack: { fleet: atkFleet, places: atkPlaces },
      defence: { fleet: defFleet, formation: config.defense.formation },
    });
    while (!f1.finished && f1.tick < MAX_BENCH_TICKS) stepField(f1);
    totalTicks += f1.tick;
    if (f1.winner === 'ATTACK') { attackWins++; forwardAtkWins++; }
    else if (f1.winner === 'DEFENSE') defenseWins++;
    else draws++;

    // Direction 2: swapped sides — config.defense as ATTACK vs config.attack as DEFENSE
    const f2 = createField({
      seed,
      attack: { fleet: defFleet, places: swappedAtkPlaces },
      defence: { fleet: atkFleet, formation: config.attack.formation },
    });
    while (!f2.finished && f2.tick < MAX_BENCH_TICKS) stepField(f2);
    totalTicks += f2.tick;
    if (f2.winner === 'DEFENSE') { attackWins++; swappedAtkWins++; }
    else if (f2.winner === 'ATTACK') defenseWins++;
    else draws++;
  }

  const totalMatches = count * 2;
  return {
    totalMatches,
    attackWins,
    defenseWins,
    draws,
    forwardAtkWins,
    swappedAtkWins,
    avgSeconds: totalMatches > 0 ? totalTicks / totalMatches / MEYDAN.tickRate : 0,
    elapsedMs: Math.round(performance.now() - start),
  };
}
