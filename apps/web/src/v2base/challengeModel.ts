import { SHIPS, SHIP_TYPES, housingOf, type ShipType } from '@astera/rules/base2d';
import { challengeFleet, type ChallengePick, type ChallengeSetup } from '@astera/rules/siege2d';
import { z } from 'zod';
import { clockSeconds } from '../lib/format.js';
import type { ChallengeLine, ChallengeView } from '../api/v2Schemas.js';

/** THE WEEKLY CHALLENGE'S SCREEN AS PLAIN FIGURES (C3): what the fleet on loan takes, what is locked and why, who stands where. */

/** A battle's length as a clock, thirty ticks to a second. */
export const tickClock = (ticks: number): string => {
  const seconds = Math.floor(ticks / 30);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
};

/** The same clock to the hundredth: a ranking is decided inside a second. */
export const scoreClock = (ticks: number): string =>
  `${String(Math.floor(ticks / 1800))}:${clockSeconds(Math.floor(((ticks % 1800) * 100) / 30) / 100)}`;

export const attacksLeft = ({ attacks }: ChallengeView): number => Math.max(0, attacks.max - attacks.used);

export const roomTaken = (pick: ChallengePick): number => housingOf(pick);

/** How many more of this ship the room still takes; only the room says no, every offered ship may go as often as it fits. */
export const moreFit = (setup: ChallengeSetup, pick: ChallengePick, ship: ShipType): number =>
  Math.max(0, Math.floor((setup.room - roomTaken(pick)) / SHIPS[ship].housing));

/** The fleet with this many of a ship, held between none and what the room takes beside the others. */
export function pickWith(setup: ChallengeSetup, pick: ChallengePick, ship: ShipType, count: number): ChallengePick {
  const { [ship]: _had, ...others } = pick;
  const next = Math.min(count, moreFit(setup, others, ship));
  return next <= 0 ? others : { ...others, [ship]: next };
}

const PICK_KEY = 'astera.v2.challengeFleet';
const keptSchema = z.object({ week: z.number(), pick: z.record(z.enum(SHIP_TYPES), z.number()) });

/** The fleet last picked this week on this phone; none for another week, a broken entry or one the base no longer takes. */
export function readPick(week: number, setup: ChallengeSetup): ChallengePick {
  try {
    const kept = keptSchema.safeParse(JSON.parse(localStorage.getItem(PICK_KEY) ?? 'null'));
    return kept.success && kept.data.week === week && challengeFleet(setup, kept.data.pick).ok ? kept.data.pick : {};
  } catch { return {}; }
}
export function writePick(week: number, pick: ChallengePick): void {
  try { localStorage.setItem(PICK_KEY, JSON.stringify({ week, pick })); } catch { /* A blocked store only means the next visit starts empty. */ }
}

export const practiceLock = (pick: ChallengePick): 'EMPTY' | null => (roomTaken(pick) === 0 ? 'EMPTY' : null);
/** An attack counts, so the three of the week come before the fleet. */
export const attackLock = (view: ChallengeView, pick: ChallengePick): 'SPENT' | 'EMPTY' | null => (attacksLeft(view) === 0 ? 'SPENT' : practiceLock(pick));

/** The reward to take first: the newest week's. */
export function rewardOf(view: ChallengeView): (ChallengeView['rewards'][number] & { weeksAgo: number }) | null {
  const newest = [...view.rewards].sort((a, b) => b.week - a.week)[0];
  return newest ? { ...newest, weeksAgo: view.week - newest.week } : null;
}

type Score = NonNullable<ChallengeView['mine']>;
/** The list with my own row marked; my place alone, to stand under it, when it is not on it. */
export function rankingOf(top: readonly ChallengeLine[], mine: Score | null): { rows: (ChallengeLine & { self: boolean })[]; pinned: Score | null } {
  const rows = top.map((line) => ({ ...line, self: line.rank === mine?.rank }));
  return { rows, pinned: rows.some((row) => row.self) ? null : mine };
}
