import { COMMAND_CENTER_LEVELS, cargoHold } from './asteraBuildings.js';
import type { BaseDoc } from './doc.js';
import { limitAt, type Span } from './grid.js';
import { kmPenaltyPercent } from './loot.js';
import { commandCenterLevel, levelsOf, type BaseState, type StoredResource } from './settle.js';

/**
 * THE COMMANDER SHIP (v2 Hero — docs/komutan-gemisi-v2-plani-2026-12-28.md).
 *
 * Open-ended KM4+ flagship unit (no hardcoded KM10/Lv20 ceiling), completely independent of Lab
 * SHIP_GUNS / HULL_PLATE research (SB-04), zero permanent death, zero upgrade/recovery downtime
 * (DI-01), normalized exploit-proof combat XP + existing-resource promotion sink (PE-01..PE-10),
 * and Rock-Paper-Scissors across three hulls (`COMMANDER_EDGE`), one of them chosen once and for good.
 */
export const COMMANDER_HULLS = ['AKINCI', 'HISAR', 'KILAVUZ'] as const;
export type CommanderHull = (typeof COMMANDER_HULLS)[number];
export const isCommanderHull = (v: string): v is CommanderHull => (COMMANDER_HULLS as readonly string[]).includes(v);

/**
 * The 3×6 rectangular Command Runway Pad contract (`COMMAND_PAD`): long side (6 tiles) runs along X
 * unturned and turns a quarter with `turned: true` (`grid.ts` `SHAPES`). Wired into `ASTERA_BUILDINGS`
 * once the real 3D model + icon land in Faz 1.4 (`CLAUDE.md` §5: no silent placeholder assets).
 */
export const COMMAND_PAD_SPEC: Readonly<{
  span: Span;
  km: number;
  cost: number;
  resource: StoredResource;
  seconds: number;
  hp: number;
}> = {
  span: { w: 6, h: 3 },
  km: 4,
  cost: 35_000,
  resource: 'ALLOY',
  seconds: 900,
  hp: 900,
};

export interface CommanderState {
  hull: CommanderHull;
  /** Its level (>= 1, capped at `maxCommanderLevel(km)`). */
  level: number;
  /** Combat XP toward `level + 1`, at most what it asks; 0 while `level >= maxCommanderLevel(km)`. */
  xp: number;
  /** Optional cosmetic skin id (`COMMANDER` category, zero stat effect — ML-05). */
  skin?: string | null;
}

/** The Command Runway stands and is finished (phase 14, B1): without it no Commander Ship is chosen, flies, defends or is seen. */
export const commandPadBuilt = (econ: BaseState): boolean => econ.buildings.some((b) => b.type === 'COMMAND_PAD' && b.level >= 1);

/** The base's Commander Ship standing ready on its runway, or null: none chosen, no runway, or out on a raid. Everything that uses it asks here. */
export const commanderHome = (doc: Pick<BaseDoc, 'econ' | 'commander' | 'commanderAway'>): { hull: CommanderHull; level: number } | null =>
  doc.commander && doc.commanderAway !== true && commandPadBuilt(doc.econ) ? { hull: doc.commander.hull, level: doc.commander.level } : null;

/** Open-ended level cap: 0 below KM4, Lv3 at KM4, +2 levels per Command Center tier forever. */
export const maxCommanderLevel = (km: number): number => (km < COMMAND_PAD_SPEC.km ? 0 : 3 + (km - COMMAND_PAD_SPEC.km) * 2);

/** The Command Center tier that unlocks `level`. */
export function kmOfCommanderLevel(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return l <= 3 ? COMMAND_PAD_SPEC.km : COMMAND_PAD_SPEC.km + Math.ceil((l - 3) / 2);
}

// ── Open-Ended Stat & Ability Curves (SB-03, SB-06, PE-01) ───────────────────────────────────────────────

/** Hull and damage grow with the fleet round it (measured in full fleets of KM4, 5 and 7, 2026-12-30). */
export function commanderHpMult(level: number): number {
  const n = Math.max(0, Math.floor(level) - 1);
  return 1 + Math.min(n, 4) * 0.184 + Math.max(0, n - 4) * 0.2185;
}

export function commanderDmgMult(level: number): number {
  const n = Math.max(0, Math.floor(level) - 1);
  return 1 + Math.min(n, 4) * 0.20 + Math.max(0, n - 4) * 0.22;
}

/** +4%/level (= +8%/KM at 2 levels/KM), matching ship `levelMult` so flat-armor counters hold at KM15+. */
export function commanderArmorMult(level: number): number {
  return 1 + 0.04 * Math.max(0, Math.floor(level) - 1);
}

/** Asymptotic ability scaling capped strictly below ×1.35 forever (SB-03, SB-06). */
export function commanderAbilityScale(level: number): number {
  const n = Math.max(0, Math.floor(level) - 1);
  return 1 + 0.35 * (n / (n + 10));
}

export interface CommanderHullSpec {
  readonly hp: number;
  readonly blow: number;
  /** What is left of its own fire over the base (not its ability's). */
  readonly siegeFire: number;
  readonly every: number;
  readonly range: number;
  readonly near: number;
  readonly speed: number;
  readonly armor: number;
  readonly passiveBarrier: number;
  readonly radius: number;
  readonly initialCdS: number;
  readonly activeCdS: number;
  readonly aegisArcDeg?: number;
  readonly plasmaShare: number;
}

/** Akıncı's ability: rockets on one mark, and how far it reaches for one on the field and over the base. */
export interface SalvoSpec { readonly shots: number; readonly blow: number; readonly reach: number; readonly siegeReach: number }
/** Hisar's body shock on the field (`blow`) and over the base (`siegeBlow`), and its ability's wall. */
export interface ShockSpec { readonly blow: number; readonly siegeBlow: number }
export interface AegisSpec { readonly wall: number; readonly reach: number; readonly siegeReach: number }
/** Kılavuz's scan on a barrier (`scan`) and a gun (`siegeScan`), and its ability: reach, the burst round the mark, a gun's damage. */
export interface BreakerSpec {
  readonly scan: number; readonly siegeScan: number; readonly reach: number; readonly siegeReach: number; readonly radius: number;
  readonly siegeBlow: number; readonly siegeSlowS: number;
}

/**
 * Every number of a hull at level 1, its ability's too (2026-12-30: measured on the field in full fleets, `tools/commander-balance.ts`).
 * `siegeBlow` and `siegeScan` are set to land at level 5 as before the steeper growth.
 */
export const COMMANDER_HULL_SPECS: {
  readonly AKINCI: CommanderHullSpec & { readonly salvo: SalvoSpec };
  readonly HISAR: CommanderHullSpec & { readonly shock: ShockSpec; readonly aegis: AegisSpec };
  readonly KILAVUZ: CommanderHullSpec & { readonly breaker: BreakerSpec };
} = {
  AKINCI: {
    hp: 1720, blow: 13, siegeFire: 0.55, every: 0.34, range: 8.8, near: 0, speed: 5,
    armor: 2, passiveBarrier: 0, radius: 1.0, initialCdS: 6, activeCdS: 24, plasmaShare: 0.5,
    salvo: { shots: 4, blow: 62, reach: 15, siegeReach: 10 },
  },
  HISAR: {
    hp: 1350, blow: 19, siegeFire: 1.9, every: 1.35, range: 10.5, near: 0, speed: 2.0,
    armor: 8, passiveBarrier: 0, radius: 1.25, initialCdS: 6, activeCdS: 24, aegisArcDeg: 160, plasmaShare: 0.5,
    shock: { blow: 7, siegeBlow: 35 }, aegis: { wall: 300, reach: 8.5, siegeReach: 5.5 },
  },
  KILAVUZ: {
    hp: 1550, blow: 51, siegeFire: 0.75, every: 1.75, range: 16.5, near: 8.5, speed: 2.35,
    armor: 2, passiveBarrier: 0, radius: 1.05, initialCdS: 6, activeCdS: 24, plasmaShare: 0.5,
    breaker: { scan: 38, siegeScan: 24.9, reach: 17.5, siegeReach: 7.5, radius: 3.8, siegeBlow: 50.6, siegeSlowS: 4 },
  },
};

/**
 * Over the base every hull keeps the fleet's pace. With their field speeds Akıncı reached the guns first and drew their fire
 * while Hisar, the wall, came last: 2.9 stars against 0.8 for the same half-full fleet (KM4, 48 battles, 2026-12-30).
 */
export const COMMANDER_SIEGE_SPEED = 2.75;

/**
 * Ship against ship (owner 2026-12-29: rock, paper, scissors): what a hull (row) deals to another (column), times its
 * damage, in every hit between Commander Ships. Hisar beats Akıncı, Akıncı beats Kılavuz, Kılavuz beats Hisar. The edges
 * are this steep because one ship among 30-70 has only seconds beside the other (measured in full fleets, 2026-12-30).
 */
export const COMMANDER_EDGE: Readonly<Record<CommanderHull, Readonly<Record<CommanderHull, number>>>> = {
  AKINCI: { AKINCI: 1, HISAR: 0.3, KILAVUZ: 14 },
  HISAR: { AKINCI: 28, HISAR: 1, KILAVUZ: 0.3 },
  KILAVUZ: { AKINCI: 0.3, HISAR: 3.5, KILAVUZ: 1 },
};
export const commanderEdge = (by: CommanderHull | undefined, to: CommanderHull | undefined): number => (by && to ? COMMANDER_EDGE[by][to] : 1);

export interface CommanderLevelStats {
  readonly hp: number;
  readonly blow: number;
  readonly dps: number;
  readonly armor: number;
  readonly passiveBarrier: number;
  readonly abilityScale: number;
  readonly initialCdS: number;
  readonly activeCdS: number;
}

/** Independent of Lab SHIP_GUNS / HULL_PLATE research (owner decision 2026-12-27; SB-04). */
export function commanderStatsAt(hull: CommanderHull, level: number): CommanderLevelStats {
  const spec = COMMANDER_HULL_SPECS[hull];
  const hpM = commanderHpMult(level);
  const dmgM = commanderDmgMult(level);
  const armM = commanderArmorMult(level);
  const blow = Math.round(spec.blow * dmgM * 10) / 10;
  return {
    hp: Math.round(spec.hp * hpM),
    blow,
    dps: Math.round((blow / spec.every) * 10) / 10,
    armor: Math.round(spec.armor * armM),
    passiveBarrier: Math.round(spec.passiveBarrier * hpM),
    abilityScale: commanderAbilityScale(level),
    initialCdS: spec.initialCdS,
    activeCdS: spec.activeCdS,
  };
}

// ── Exploit-Proof Normalized Combat XP (PE-02, PE-03, PE-06, PE-08) ──────────────────────────────────────

export type CommanderBattleMode =
  | 'PLAYER_RAID'
  | 'REVENGE'
  | 'NEUTRAL'
  | 'PIRATE'
  | 'FRIENDLY'
  | 'PRACTICE'
  | 'WEEKLY_CHALLENGE'
  | 'DEFENSE';

export interface CommanderXpInput {
  mode: CommanderBattleMode;
  attackerKm: number;
  defenderKm: number;
  destructionPct: number;
  stars: number;
  commanderSurvived: boolean;
  quit?: boolean;
}

const ZERO_XP_MODES: ReadonlySet<CommanderBattleMode> = new Set(['FRIENDLY', 'PRACTICE', 'WEEKLY_CHALLENGE', 'DEFENSE']);
const MIN_PLAYER_RAID_DESTRUCTION_PCT = 20;
const SURVIVAL_XP_MULT = 1.25;
/** Base XP halved vs real-player PvP so real player battles & revenge carry a genuine 2x boost without inflating progression (owner 2027-01-02). */
const BASE_COMBAT_XP = 50;
export const COMMANDER_PVP_XP_MULT = 2;
export const isCommanderPvpMode = (mode: CommanderBattleMode): boolean => mode === 'PLAYER_RAID' || mode === 'REVENGE';

/** Normalized XP required to advance from `level` to `level + 1` (target raids × 100, gentle plateau past KM10). */
export function xpForNextCommanderLevel(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return Math.round(2 + 25 * (l / (l + 7))) * 100;
}

/**
 * Combat XP earned from a battle. Zero on lossless/repeatable/defense modes, early quits (<30s),
 * 0-star neutral raids (closes 0★ infinite farm), and <20% player raid attempts.
 */
export function commanderBattleXp(input: CommanderXpInput): number {
  if (input.quit === true || ZERO_XP_MODES.has(input.mode)) return 0;
  if (!Number.isFinite(input.destructionPct) || !Number.isFinite(input.stars) || input.destructionPct <= 0) return 0;
  if (input.mode === 'NEUTRAL' && input.stars < 1) return 0;
  if (input.mode !== 'NEUTRAL' && input.destructionPct < MIN_PLAYER_RAID_DESTRUCTION_PCT) return 0;

  const pct = Math.min(100, Math.max(0, input.destructionPct));
  const stars = Math.min(3, Math.max(0, input.stars));
  const perf = (pct / 100) * 0.55 + (stars / 3) * 0.45;
  const kmFactor = input.attackerKm >= input.defenderKm
    ? kmPenaltyPercent(input.attackerKm, input.defenderKm) / 100
    : 1 + Math.min(0.30, (input.defenderKm - input.attackerKm) * 0.15);
  const modeMult = isCommanderPvpMode(input.mode) ? COMMANDER_PVP_XP_MULT : 1;
  const base = Math.round(BASE_COMBAT_XP * modeMult * perf * kmFactor);
  return input.commanderSurvived ? Math.round(base * SURVIVAL_XP_MULT) : base;
}

/** Combat XP banked: none at `maxCommanderLevel(km)`, and never more than the next level asks (phase 14, B2). */
export function grantCommanderXp(state: CommanderState, km: number, gainedXp: number): CommanderState {
  if (!Number.isFinite(gainedXp) || gainedXp <= 0) return state;
  const cap = maxCommanderLevel(km);
  if (cap <= 0 || state.level >= cap) return state.xp === 0 ? state : { ...state, xp: 0 };
  return { ...state, xp: Math.min(xpForNextCommanderLevel(state.level), state.xp + Math.floor(gainedXp)) };
}

// ── Closed-Form Strictly Monotonic Promotion Cost (PE-09) ────────────────────────────────────────────────

const MAX_KNOWN_KM = 10;

function padHoldAtKm(km: number): { ALLOY: number; DEUTERIUM: number } {
  if (km <= MAX_KNOWN_KM) return cargoHold(km);
  const km10 = cargoHold(MAX_KNOWN_KM);
  const factor = Math.pow(1.16, km - MAX_KNOWN_KM);
  return { ALLOY: Math.round(km10.ALLOY * factor), DEUTERIUM: Math.round(km10.DEUTERIUM * factor) };
}

function storageCapAtKm(km: number, res: 'ALLOY' | 'DEUTERIUM'): number {
  if (km <= MAX_KNOWN_KM) {
    const cc = COMMAND_CENTER_LEVELS[km - 1]?.storage?.[res] ?? 0;
    const storType = res === 'ALLOY' ? 'ALLOY_STORAGE' : 'DEUTERIUM_STORAGE';
    const count = limitAt(storType, km);
    const lv = levelsOf(storType).filter((l) => l.km <= km).at(-1);
    return cc + count * (lv?.storage?.[res] ?? 0);
  }
  return Math.round(storageCapAtKm(MAX_KNOWN_KM, res) * Math.pow(1.24, km - MAX_KNOWN_KM));
}

export type CommanderPromotionCost = Readonly<Record<StoredResource, number>>;

/**
 * Promotion resource cost to reach `nextLevel` (>= 2). Strictly monotonic, anchored to Launch Pad hold
 * and capped at <=25% Alloy storage / <=20% Deuterium storage through KM20+ without fixed tables.
 */
export function commanderPromotionCost(nextLevel: number): CommanderPromotionCost {
  const target = Math.floor(nextLevel);
  if (target < 2) return { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  let prevAlloy = 0;
  let prevDeut = 0;
  for (let l = 2; l <= target; l++) {
    const km = kmOfCommanderLevel(l);
    const pad = padHoldAtKm(km);
    const prevPad = padHoldAtKm(Math.max(COMMAND_PAD_SPEC.km, km - 1));
    const isFirstInKm = km === COMMAND_PAD_SPEC.km ? l === 2 : (l - 3) % 2 === 1;

    const anchorA = isFirstInKm ? (prevPad.ALLOY + pad.ALLOY) * 0.5 : pad.ALLOY;
    const ratioA = 0.55 + 1.55 * ((l - 2) / ((l - 2) + 12));
    const alloy = Math.round(Math.min(Math.max(prevAlloy * 1.08, anchorA * ratioA), storageCapAtKm(km, 'ALLOY') * 0.25) / 1000) * 1000;

    let deut = 0;
    if (km >= 5) {
      const anchorD = isFirstInKm ? (prevPad.DEUTERIUM + pad.DEUTERIUM) * 0.5 : pad.DEUTERIUM;
      const ratioD = 0.40 + 0.50 * ((l - 4) / ((l - 4) + 10));
      deut = Math.round(Math.min(Math.max(prevDeut * 1.08, anchorD * ratioD), storageCapAtKm(km, 'DEUTERIUM') * 0.20) / 10) * 10;
    }
    prevAlloy = alloy;
    prevDeut = deut;
  }
  return { ALLOY: prevAlloy, CRYSTAL: prevAlloy, DEUTERIUM: prevDeut };
}

// ── Pure BaseCommand Operations (Executed via mutateBase / applyCommand) ─────────────────────────────────

export type CommanderSelectResult =
  | { ok: true; doc: BaseDoc }
  | { ok: false; code: 'NO_COMMAND_PAD' | 'COMMANDER_CHOSEN' | 'BAD_HULL' };

/** The one choice of a hull, for good. The runway opens all three at once, at KM 4 (owner 2026-12-29). */
export function selectCommanderHull(doc: BaseDoc, hull: string): CommanderSelectResult {
  if (!commandPadBuilt(doc.econ)) return { ok: false, code: 'NO_COMMAND_PAD' };
  if (doc.commander) return { ok: false, code: 'COMMANDER_CHOSEN' };
  if (!isCommanderHull(hull)) return { ok: false, code: 'BAD_HULL' };
  return { ok: true, doc: { ...doc, commander: { hull, level: 1, xp: 0 } } };
}

export type CommanderPromoteResult =
  | { ok: true; doc: BaseDoc }
  | { ok: false; code: 'KM_TOO_LOW' | 'NO_COMMAND_PAD' | 'NO_COMMANDER' | 'COMMANDER_AWAY' | 'MAX_LEVEL' | 'NOT_ENOUGH_XP' | 'NOT_ENOUGH' };

export function promoteCommander(doc: BaseDoc): CommanderPromoteResult {
  const km = commandCenterLevel(doc.econ);
  if (km < COMMAND_PAD_SPEC.km) return { ok: false, code: 'KM_TOO_LOW' };
  if (!commandPadBuilt(doc.econ)) return { ok: false, code: 'NO_COMMAND_PAD' };
  if (doc.commanderAway === true) return { ok: false, code: 'COMMANDER_AWAY' };
  const cur = doc.commander;
  if (!cur) return { ok: false, code: 'NO_COMMANDER' };
  const cap = maxCommanderLevel(km);
  if (cur.level >= cap) return { ok: false, code: 'MAX_LEVEL' };
  const needXp = xpForNextCommanderLevel(cur.level);
  if (cur.xp < needXp) return { ok: false, code: 'NOT_ENOUGH_XP' };

  const cost = commanderPromotionCost(cur.level + 1);
  const res = doc.econ.resources;
  if (res.ALLOY < cost.ALLOY || res.CRYSTAL < cost.CRYSTAL || res.DEUTERIUM < cost.DEUTERIUM) {
    return { ok: false, code: 'NOT_ENOUGH' };
  }

  const nextLevel = cur.level + 1;
  const nextXp = nextLevel >= cap ? 0 : cur.xp - needXp;
  return {
    ok: true,
    doc: {
      ...doc,
      econ: {
        ...doc.econ,
        resources: {
          ALLOY: res.ALLOY - cost.ALLOY,
          CRYSTAL: res.CRYSTAL - cost.CRYSTAL,
          DEUTERIUM: res.DEUTERIUM - cost.DEUTERIUM,
        },
      },
      commander: { ...cur, level: nextLevel, xp: nextXp },
    },
  };
}
