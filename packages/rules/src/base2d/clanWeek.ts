import { clanTagTier, type ClanTagTier } from '../clanPerks.js';
import { cargoHold } from './asteraBuildings.js';
import { standingLevels, type DailyJobId } from './daily.js';
import type { BaseState } from './settle.js';

/**
 * THE CLAN'S WEEK (owner 2026-12-26, v2 growth phase 13). What the members do in the day's jobs' three ways fills one pool
 * from Monday 09:00 in Türkiye on (the weekly challenge's turn, `challengeWindow`); every step it fills pays every member who
 * did something for it, and a full week raises the clan one level. Counted from what the game writes anyway.
 */
export const CLAN_WEEK = {
  /** Base raids (neutral/pirate/0★) pay 2; a real-player raid victory (≥1★) pays 4 (2× boost, owner 2027-01-02). */
  points: { RAID: 2, PVP_WIN: 4, MINE: 1, PROBE: 1 },
  /** One commander's most in a UTC day, so that nobody fills a clan's week alone. */
  perDay: 12,
  /** A member's part of the target: reachable in 3.5–5 days depending on PvP wins. */
  perMember: 24, leastMembers: 2,
  /** Where the steps stand on the way to the target, the share of the rocket's two metals each pays, and its gems (%). */
  steps: [{ at: 25, share: 10, gems: 0 }, { at: 50, share: 10, gems: 0 }, { at: 75, share: 10, gems: 0 }, { at: 100, share: 15, gems: 5 }],
  /** A full week older than the last one can no longer be paid. */
  keptWeeks: 1,
} as const;
export const CLAN_STEPS = CLAN_WEEK.steps.length;
const DAY_MS = 86_400_000;

export type ClanDeedKind = DailyJobId | 'PVP_WIN';
export interface WeekWindow { startsAt: number; endsAt: number }
/** Something a commander did that counts, at the moment the day's jobs count it. */
export interface ClanDeed { playerId: string; kind: ClanDeedKind; at: number }
/** A stay in the clan; `to` null: still there. */
export interface ClanSeat { playerId: string; from: number; to: number | null }

/** The points that fill the week: by the members at its first moment, or at its founding for the days that are left of it. */
export function clanWeekTarget(members: number, foundedAt: number, { startsAt, endsAt }: WeekWindow): number {
  const whole = Math.round((endsAt - startsAt) / DAY_MS);
  const days = Math.min(whole, Math.max(1, Math.ceil((endsAt - Math.max(startsAt, foundedAt)) / DAY_MS)));
  return Math.round((CLAN_WEEK.perMember * Math.max(CLAN_WEEK.leastMembers, members) * days) / whole);
}
/** The points at which each step is full. */
export const clanStepNeeds = (target: number): number[] => CLAN_WEEK.steps.map(({ at }) => Math.ceil((target * at) / 100));
export const clanStepsFilled = (target: number, points: number): number => clanStepNeeds(target).filter((need) => points >= need).length;

/** Each member's points in `window` up to `until`: only what was done while in the clan, at most `perDay` of a UTC day, over all their stays. */
export function clanWeekTally(deeds: readonly ClanDeed[], seats: readonly ClanSeat[], { startsAt, endsAt }: WeekWindow, until = Infinity): Map<string, number> {
  const days = new Map<string, Map<number, number>>(seats.map((seat) => [seat.playerId, new Map()]));
  for (const { playerId, kind, at } of deeds) {
    if (at < startsAt || at >= endsAt || at >= until) continue;
    if (!seats.some((seat) => seat.playerId === playerId && at >= seat.from && (seat.to === null || at < seat.to))) continue;
    const own = days.get(playerId)!, day = Math.floor(at / DAY_MS);
    own.set(day, Math.min(CLAN_WEEK.perDay, (own.get(day) ?? 0) + CLAN_WEEK.points[kind]));
  }
  return new Map([...days].map(([playerId, own]) => [playerId, [...own.values()].reduce((sum, points) => sum + points, 0)]));
}

/** What a step (0–3) pays into this base: a share of what its rocket carries, as the day's raid is paid. */
export function clanStepReward(step: number, econ: Pick<BaseState, 'buildings'>): { alloy: number; crystal: number; gems: number } {
  const { share, gems } = CLAN_WEEK.steps[step]!;
  const hold = cargoHold(Math.max(...standingLevels(econ, 'LAUNCH_PAD')));
  return { alloy: Math.floor((hold.ALLOY * share) / 100), crystal: Math.floor((hold.CRYSTAL * share) / 100), gems };
}

/**
 * WHAT A LEVEL GIVES IN A BASE GALAXY: the tag's colour and one more daily help at every second level. Never strength (owner
 * 2026-12-26); the old game's ladder (`CLAN_PERK_LADDER`) does not run here. A clan written before the levels has none (null): its first.
 */
export const CLAN_LEVEL_TOP = 10;
const FIRST_TAPS = 10;
/** The touches of clan help a member has in one UTC day (`clanHelp.ts`). */
export const clanHelpTaps = (level: number | null): number => FIRST_TAPS + Math.floor((level ?? 1) / 2);

export interface ClanGift { helps: number | null; tier: ClanTagTier | null }
/** What is new at a level; null: nothing of that kind. */
export function clanGives(level: number): ClanGift {
  const taps = clanHelpTaps(level), tier = clanTagTier(level);
  return { helps: taps > clanHelpTaps(level - 1) ? taps : null, tier: tier !== clanTagTier(level - 1) ? tier : null };
}
/** The next level that gives something; null at the top. */
export function clanNextGift(level: number): (ClanGift & { level: number }) | null {
  for (let next = level + 1; next <= CLAN_LEVEL_TOP; next++) {
    const gift = clanGives(next);
    if (gift.helps !== null || gift.tier !== null) return { level: next, ...gift };
  }
  return null;
}
