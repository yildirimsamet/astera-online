import { BASE_SIDES, BATTLE_ENGINE, LESSON_IDS, isPlanCommand, lessonSetup, type BattleCommand, type LessonId, type PlanCommand } from '@astera/rules/siege2d';
import { CAPSULE_TYPES, type BaseBuildingType, type ShipType } from '@astera/rules/base2d';
import { z } from 'zod';
import { ApiError, type Api } from '../api/client.js';
import type { LessonsView } from '../api/v2Schemas.js';
import type { ChallengePage } from './baseGame.js';
import { scoutSession, type LiveRaid } from './liveRaid.js';

/** THE TEACHING BATTLES ON THE PHONE (v2 growth phase 11): what stands where on their page, their battle, and a win on its way to the server. */

export type Lesson = LessonsView['lessons'][number];
/** The ships a lesson lends, type by type. */
export function lentFleet(id: LessonId): { ship: ShipType; level: number; count: number }[] {
  const kinds = new Map<ShipType, { ship: ShipType; level: number; count: number }>();
  for (const { ship, level } of lessonSetup(id).fleet) kinds.set(ship, { ship, level, count: (kinds.get(ship)?.count ?? 0) + 1 });
  return [...kinds.values()];
}

/** Who waits there, from the back to the front (design audit 2026-12-30): the guns or the ships that make that battle what it is. */
export const LESSON_FACE: Readonly<Record<LessonId, readonly (BaseBuildingType | ShipType)[]>> = {
  TWO_BATTERIES: ['HARPOON', 'BASTION'],
  HAIL: ['SWARM', 'SWARM', 'SWARM'],
  MENDERS: ['REPAIR', 'BULWARK'],
  LONE_TOWER: ['HARPOON'],
  CAULDRON: ['HARPOON', 'HARPOON', 'HARPOON', 'HARPOON'],
  STRONGHOLD: ['MORTAR', 'BASTION', 'COMMAND_CENTER'],
};

/** The lesson the page stands on: a reward to take, the next one to win, else the first to play again. */
export const lessonAt = ({ lessons }: LessonsView): LessonId =>
  (lessons.find((l) => l.state === 'passed') ?? lessons.find((l) => l.state === 'open'))?.id ?? LESSON_IDS[0];
export const lessonGifts = (view: LessonsView | undefined): number => view?.lessons.filter((l) => l.state === 'passed').length ?? 0;
/** A lesson won once is won: winning it again is told to nobody. */
export const wonBefore = (view: LessonsView | undefined, id: LessonId): boolean => {
  const state = view?.lessons.find((l) => l.id === id)?.state;
  return state === 'passed' || state === 'claimed';
};
/** The page the key opens: the lessons until all are won and paid, then the week's own; and the week's while the key wears a gift for it alone. */
export const firstPage = (view: LessonsView | undefined, weekGifts: number): ChallengePage =>
  (view?.lessons.some((l) => l.state !== 'claimed') && (weekGifts === 0 || lessonGifts(view) > 0) ? 'LESSONS' : 'ATTACK');

export function lessonSession(id: LessonId): LiveRaid {
  const { layout, fleet, capsules, held, formation } = lessonSetup(id);
  return scoutSession({ raidId: 'lesson', layout: [...layout], fleet: [...fleet], capsules, defence: { fleet: held.flatMap((h) => h.ships), formation } });
}

/** How a lesson was won, for the server to fight again. */
export interface WonFight { plan: PlanCommand; commands: BattleCommand[]; endTick?: number | undefined }
export function wonFight(live: LiveRaid, endTick: number | undefined): WonFight | null {
  const plan = live.commands.find(isPlanCommand);
  return plan ? { plan, commands: live.commands.filter((c) => !isPlanCommand(c)), ...(endTick === undefined ? {} : { endTick }) } : null;
}

/**
 * A WIN WAITS ON THE PHONE until the server has it: it is written down before it is sent, so a dropped line or a closed
 * page loses nothing. Each belongs to the base it was won from; only the server's own refusal takes one away.
 */
const WON_KEY = 'astera.v2.lessonsWon';
const point = { x: z.number(), y: z.number() };
const tick = z.number(), ships = z.array(z.number());
const wonSchema = z.array(z.object({
  planetId: z.string(), id: z.enum(LESSON_IDS),
  fight: z.object({
    plan: z.object({ tick: z.literal(0), side: z.enum(BASE_SIDES), places: z.array(z.object(point)) }),
    commands: z.array(z.union([z.object({ tick, ships, building: z.string() }), z.object({ tick, ships, foes: z.array(z.number()) }), z.object({ tick, capsule: z.enum(CAPSULE_TYPES), ...point })])),
    endTick: z.number().optional(),
  }),
}));
type Won = { planetId: string; id: LessonId; fight: WonFight }[];
function readWon(): Won {
  try {
    const kept = wonSchema.safeParse(JSON.parse(localStorage.getItem(WON_KEY) ?? '[]'));
    return kept.success ? kept.data : [];
  } catch { return []; }
}
function writeWon(won: Won): void {
  try { localStorage.setItem(WON_KEY, JSON.stringify(won)); } catch { /* A blocked store only means a win lost with the page. */ }
}
const others = (planetId: string, id: LessonId): Won => readWon().filter((w) => w.planetId !== planetId || w.id !== id);
export const keepWon = (planetId: string, id: LessonId, fight: WonFight): void => { writeWon([...others(planetId, id), { planetId, id, fight }]); };
export const waitingWon = (planetId: string | undefined): LessonId[] => readWon().filter((w) => w.planetId === planetId).map((w) => w.id);

/**
 * How well each lesson went from a base, best of all tries. The server keeps that it was won, not how well: the stars are this
 * phone's own memory, and a lesson won on another one shows only that it is won.
 */
const STARS_KEY = 'astera.v2.lessonStars';
const starsSchema = z.record(z.string(), z.record(z.enum(LESSON_IDS), z.number().int().min(1).max(3)));
type Stars = Partial<Record<LessonId, number>>;
function readStars(): Record<string, Stars> {
  try {
    const kept = starsSchema.safeParse(JSON.parse(localStorage.getItem(STARS_KEY) ?? '{}'));
    return kept.success ? kept.data : {};
  } catch { return {}; }
}
export const bestStars = (planetId: string | undefined): Stars => (planetId === undefined ? {} : readStars()[planetId] ?? {});
export function keepStars(planetId: string, id: LessonId, stars: number): void {
  if (stars <= (bestStars(planetId)[id] ?? 0)) return;
  try { localStorage.setItem(STARS_KEY, JSON.stringify({ ...readStars(), [planetId]: { ...bestStars(planetId), [id]: stars } })); } catch { /* A blocked store only means a row without its stars. */ }
}

/** The server never judged it: the line, its own trouble, a full minute's worth of passes, a page to be updated, a sign-in to renew. */
const unheard = (error: unknown): boolean => !(error instanceof ApiError) || error.status >= 500 || error.status === 0 || [401, 426, 429].includes(error.status) || error.code === 'UNREACHABLE';

/** Every win of this base that still waits, in the order they were won, up to the first the server does not hear: that one waits on. Returns those it refused. */
export async function sendWon(api: Pick<Api, 'v2PassLesson'>, planetId: string): Promise<LessonId[]> {
  const refused: LessonId[] = [];
  for (const { id, fight } of readWon().filter((w) => w.planetId === planetId)) {
    const { endTick, ...told } = fight;
    try { await api.v2PassLesson(id, { ...told, ...(endTick === undefined ? {} : { endTick }) }, BATTLE_ENGINE); } catch (error) {
      if (unheard(error)) break;
      refused.push(id);
    }
    writeWon(others(planetId, id));
  }
  return refused;
}
