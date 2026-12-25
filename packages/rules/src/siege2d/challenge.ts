import type { CapsuleCounts } from '../base2d/capsules.js';
import type { LayoutItem } from '../base2d/doc.js';
import type { WornModule } from '../base2d/modules.js';
import { SHIPS, type ShipType } from '../base2d/ships.js';
import type { HeldShips } from './battle.js';
import { CHALLENGE_BASES } from './challengeBases.js';
import type { FleetShip } from './drops.js';
import type { Formation } from './field.js';

/**
 * THE WEEKLY CHALLENGE (C1). For a week every commander attacks the same base with a loaned fleet: the same ship types,
 * levels and parts for all, inside one hangar room; how many of each is the player's to decide. Practice is free, three
 * official attacks count, the best one ranks. Nothing of the player's own is used or lost.
 * The week turns on Monday 09:00 in Türkiye (UTC+3 all year), 06:00 UTC.
 */
export const CHALLENGE = {
  epochMs: Date.UTC(2026, 11, 21, 6), weekMs: 7 * 24 * 3_600_000, attacks: 3, room: 60, gems: 10, topGems: [50, 30, 20],
  /** Finished weeks whose reward can still be taken. */
  rewardWeeks: 8,
  /**
   * A week is final this long after its end: a battle ends `TTL_MS` after its start at the latest and is settled or called
   * off `CALL_OFF_MS` after that (the server's `battleClock.ts`), so nothing of the week moves any more.
   */
  finalMs: 5 * 60_000,
} as const;

/** A friendly battle's two limits: how many one commander may open in an hour, and how long its attacker may not raid that base. */
export const FRIENDLY = { perHour: 10, blockHours: 24 } as const;

/** The challenge week at `nowMs`: 1 from the epoch on, and before it. */
export const challengeWeek = (nowMs: number): number => Math.max(1, Math.floor((nowMs - CHALLENGE.epochMs) / CHALLENGE.weekMs) + 1);

export function challengeWindow(week: number): { startsAt: number; endsAt: number } {
  const startsAt = CHALLENGE.epochMs + (week - 1) * CHALLENGE.weekMs;
  return { startsAt, endsAt: startsAt + CHALLENGE.weekMs };
}

/** The bases in the order the weeks take them; after the last the first comes again. */
export const CHALLENGE_IDS = [
  'OPEN_GATE', 'GUN_LINE', 'SWARM_NEST', 'IRON_WALL', 'BUNKER', 'MINEFIELD', 'WIDE_CITY', 'LAST_STAND',
  'BACK_DOOR', 'SHELL_STORM', 'LIGHT_FLEET', 'UNDER_DOMES', 'HIDDEN_FIRE', 'TWIN_FORTS', 'NIGHT_WATCH', 'STORM_EYE',
] as const;
export type ChallengeId = (typeof CHALLENGE_IDS)[number];

/** A ship type on loan, as every ship of it comes. */
export interface ChallengeShip { ship: ShipType; level: number; modules?: readonly WornModule[] }
export interface ChallengeSetup {
  id: ChallengeId; km: number; seed: number;
  layout: readonly LayoutItem[]; held: readonly HeldShips[]; formation: Formation;
  room: number; ships: readonly ChallengeShip[]; capsules: CapsuleCounts;
}

const built = new Map<ChallengeId, ChallengeSetup>();
/** One base of the rotation, built once and kept: everyone, in practice too, fights this same battle. */
export function challengeSetup(id: ChallengeId): ChallengeSetup {
  const kept = built.get(id);
  if (kept) return kept;
  const setup: ChallengeSetup = { id, room: CHALLENGE.room, ...CHALLENGE_BASES[id]() };
  built.set(id, setup);
  return setup;
}
export const challengeOf = (week: number): ChallengeSetup => challengeSetup(CHALLENGE_IDS[(week - 1) % CHALLENGE_IDS.length]!);

export type ChallengePick = Partial<Record<ShipType, number>>;
/**
 * The fleet a pick makes, from the setup alone: a client names counts, never a level, a part or a damage (EN-21).
 * A count above the room itself is no count: no ship is that small, and no list is built for it.
 */
export function challengeFleet(setup: ChallengeSetup, pick: ChallengePick):
  { ok: true; fleet: FleetShip[] } | { ok: false; code: 'EMPTY' | 'NOT_OFFERED' | 'BAD_COUNT' | 'NO_ROOM' } {
  const picked = Object.entries(pick);
  if (picked.some(([, n]) => !Number.isInteger(n) || n < 0 || n > setup.room)) return { ok: false, code: 'BAD_COUNT' };
  if (picked.some(([ship, n]) => n > 0 && !setup.ships.some((s) => s.ship === ship))) return { ok: false, code: 'NOT_OFFERED' };
  const housing = setup.ships.reduce((sum, s) => sum + (pick[s.ship] ?? 0) * SHIPS[s.ship].housing, 0);
  if (housing === 0) return { ok: false, code: 'EMPTY' };
  if (housing > setup.room) return { ok: false, code: 'NO_ROOM' };
  return { ok: true, fleet: setup.ships.flatMap(({ ship, level, modules }) =>
    Array.from({ length: pick[ship] ?? 0 }, (): FleetShip => ({ ship, level, hpLost: 0, ...(modules ? { modules } : {}) }))) };
}

export interface ChallengeScore { stars: number; percent: number; ticks: number }
/** Sorts the better attack first: more stars, then more destruction, then less time; 0 when all three are equal. */
export const compareChallenge = (a: ChallengeScore, b: ChallengeScore): number => b.stars - a.stars || b.percent - a.percent || a.ticks - b.ticks;

/** What a week pays: nothing without a star, `gems` with one, more for the first three ranks. */
export function challengeGems(rank: number | null, stars: number): number {
  if (stars < 1) return 0;
  return CHALLENGE.gems + (rank === null ? 0 : CHALLENGE.topGems[rank - 1] ?? 0);
}
