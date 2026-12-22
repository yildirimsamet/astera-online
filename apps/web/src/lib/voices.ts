import type { SoundCue } from './sound.js';

/**
 * WHO KEEPS PLAYING WHEN MANY SOUNDS MEET (owner 2026-12-22; AU-05 priorities, voice limits). A crowded battle asks for
 * more sounds than an ear can part. Six at once with the oldest cut meant every explosion was cut by the next gunshot.
 * Three ranks instead: the crowd's (shots, metal, hums) give way first, the big moments and warnings last.
 */
export interface Playing { cue: SoundCue }

/** At most this many at once, the whole game over. */
export const MOST_VOICES = 20;

const CROWD: ReadonlySet<SoundCue> = new Set<SoundCue>(['gunLight', 'gunHeavy', 'beam', 'hitMetal', 'ping', 'block', 'mend', 'loot', 'weapon', 'mining']);
const MOMENT: ReadonlySet<SoundCue> = new Set<SoundCue>(['boomBig', 'fieldWon', 'starWon', 'strike', 'capRage', 'capMend', 'capPlasma', 'capBlight', 'capBreaker', 'capSmoke', 'alert', 'call', 'strategic']);
const rankOf = (cue: SoundCue): number => (CROWD.has(cue) ? 0 : MOMENT.has(cue) ? 2 : 1);

/** How many of one cue may overlap: a few make a volley, more only make noise; ships die in bunches, each death heard. */
export const mostOf = (cue: SoundCue): number => (cue === 'boomShip' || cue === 'boomLight' ? 5 : 3);

/** Which of a cue's `count` takes plays, `last` the one before it and `roll` 0–1: any but that one (AU-02). */
export const takeFor = (count: number, last: number | undefined, roll: number): number => (
  last === undefined || count < 2 ? Math.floor(roll * count) % count : (last + 1 + Math.floor(roll * (count - 1))) % count);

/**
 * Whether `cue` may sound beside `list` (oldest first), and which of them gives up its place to it: its own oldest once
 * it overlaps itself enough, else, when full, the oldest of the lowest rank, never one that outranks it.
 */
export function roomFor<T extends Playing>(list: readonly T[], cue: SoundCue): { play: true; cut: T | null } | { play: false } {
  const same = list.filter((v) => v.cue === cue);
  if (same.length >= mostOf(cue)) return { play: true, cut: same[0] ?? null };
  if (list.length < MOST_VOICES) return { play: true, cut: null };
  const least = list.reduce((a, b) => (rankOf(b.cue) < rankOf(a.cue) ? b : a));
  return rankOf(least.cue) > rankOf(cue) ? { play: false } : { play: true, cut: least };
}
