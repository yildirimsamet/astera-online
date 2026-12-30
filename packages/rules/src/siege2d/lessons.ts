import { cargoHold } from '../base2d/asteraBuildings.js';
import type { CapsuleCounts } from '../base2d/capsules.js';
import type { BaseState } from '../base2d/settle.js';
import type { ChallengeSetup } from './challenge.js';
import type { FleetShip } from './drops.js';
import { LESSON_BASES } from './lessonBases.js';

/**
 * THE TEACHING BATTLES (owner 2026-12-26, docs/v2-buyume/faz-11-ogreten-bolumler.md): six small bases, one after another,
 * each fought with a fleet on loan. Nothing of the player's own is used or lost; a star passes one, and it pays once.
 * No word of the game says what a lesson teaches: the ids are the server's and the measurements' alone.
 */
export const LESSON_IDS = ['TWO_BATTERIES', 'HAIL', 'MENDERS', 'LONE_TOWER', 'CAULDRON', 'STRONGHOLD'] as const;
export type LessonId = (typeof LESSON_IDS)[number];
export const isLesson = (id: string): id is LessonId => LESSON_IDS.some((lesson) => lesson === id);

/** What a lesson pays, once: a share of the rocket's hold in the two metals, as it stands when it is taken, and gems. */
export const LESSON = {
  holdPercent: 15,
  gems: { TWO_BATTERIES: 2, HAIL: 2, MENDERS: 3, LONE_TOWER: 3, CAULDRON: 5, STRONGHOLD: 5 } satisfies Record<LessonId, number>,
} as const;
export interface LessonReward { alloy: number; crystal: number; gems: number }
/** A base without a rocket yet, or with its first still going up, is paid as with the smallest one. */
export function lessonReward(id: LessonId, econ: Pick<BaseState, 'buildings'>): LessonReward {
  const hold = cargoHold(Math.max(1, ...econ.buildings.filter((b) => b.type === 'LAUNCH_PAD').map((b) => b.level)));
  const share = (metal: number): number => Math.floor((metal * LESSON.holdPercent) / 100);
  return { alloy: share(hold.ALLOY), crystal: share(hold.CRYSTAL), gems: LESSON.gems[id] };
}

/** `passed`: won, its reward still waiting. */
export type LessonState = 'locked' | 'open' | 'passed' | 'claimed';
/** Where each lesson stands; `won` holds the passed ones, true once their reward is taken. The next one opens as one is passed. */
export const lessonStates = (won: ReadonlyMap<LessonId, boolean>): LessonState[] => LESSON_IDS.map((id, k) => {
  const taken = won.get(id);
  if (taken !== undefined) return taken ? 'claimed' : 'passed';
  const before = LESSON_IDS[k - 1];
  return before === undefined || won.has(before) ? 'open' : 'locked';
});

/** The weekly challenge's setup with its fleet already chosen: a lesson measures one thing, so the ships are its own. */
export interface LessonSetup extends Omit<ChallengeSetup, 'id' | 'room' | 'ships'> { id: LessonId; fleet: readonly FleetShip[]; capsules: CapsuleCounts }

const kept = new Map<LessonId, LessonSetup>();
/** A lesson's battle, built once and kept: the phone and the server fight this same one. */
export function lessonSetup(id: LessonId): LessonSetup {
  const old = kept.get(id);
  if (old) return old;
  const setup: LessonSetup = { id, ...LESSON_BASES[id]() };
  kept.set(id, setup);
  return setup;
}
