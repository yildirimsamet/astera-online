import { z } from 'zod';
import { commandCenterLevel, type BaseDoc, type BaseItemType, type LayoutItem } from '@astera/rules/base2d';
import { sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { beginBattle, commitPlan, scoutSession, type LiveRaid } from './liveRaid.js';
import type { ShopTab } from './shopModel.js';

/**
 * THE CoC-STYLE v2 ONBOARDING (owner 2026-12-20; DF-04 first five minutes, DF-10 one idea at a time).
 *
 * Plays out with the male Commander NPC (`tutorial-npc.png`), typewriter speech bubbles, animated
 * pointer hand, and strict single-target click locking:
 *  - Pre-register sandbox: INTRO -> TOWER -> FINISH_TOWER (gem instant finish) -> SHIPYARD ->
 *    FINISH_SHIPYARD -> HANGAR -> FINISH_HANGAR (60s -> 1 gem finish) -> TRAIN (Swarm) ->
 *    PRACTICE (tapping Attack opens the mandatory Register / Sign-In modal).
 *  - Post-register continuation (exact base coordinates replayed onto the real galaxy planet):
 *    PRACTICE (3-star practice raid) -> DOCK (2nd builder drone, 250 gems) -> COLLECT ->
 *    WELCOME (7-day Welcome Week showcase + Day 1 claim).
 */
export function tutorialOn(): boolean {
  return true;
}

export const TUTORIAL_STEPS = [
  'INTRO',
  'TOWER',
  'FINISH_TOWER',
  'SHIPYARD',
  'FINISH_SHIPYARD',
  'HANGAR',
  'FINISH_HANGAR',
  'TRAIN',
  'PRACTICE',
  'DOCK',
  'COLLECT',
  'WELCOME',
] as const;

export type TutorialStep = (typeof TUTORIAL_STEPS)[number];
export type TutorialControl = 'INTRO' | 'BUILD' | 'FINISH' | 'ARMY' | 'ATTACK' | 'COLLECT' | 'WELCOME';
export interface TutorialFlags {
  introDone?: boolean;
  collected?: boolean;
  practiced?: boolean;
  skipped?: boolean;
  welcomeDone?: boolean;
}

const hasBuilt = (doc: BaseDoc, type: string, n = 1): boolean =>
  doc.econ.buildings.filter((b) => b.type === type && b.level >= 1).length >= n;
const isBuilding = (doc: BaseDoc, type: string): boolean =>
  doc.econ.buildings.some((b) => b.type === type && b.level === 0);

/** Visible chapter number (1..7) so finish sub-beats don't inflate the counter. */
export const TUTORIAL_CHAPTERS = 7;
export function tutorialChapter(step: TutorialStep): number {
  switch (step) {
    case 'INTRO':
    case 'TOWER':
    case 'FINISH_TOWER': return 1;
    case 'SHIPYARD':
    case 'FINISH_SHIPYARD': return 2;
    case 'HANGAR':
    case 'FINISH_HANGAR': return 3;
    case 'TRAIN': return 4;
    case 'PRACTICE': return 5;
    case 'DOCK': return 6;
    case 'COLLECT':
    case 'WELCOME': return 7;
  }
}

export function tutorialStep(doc: BaseDoc, flags: TutorialFlags, welcomeOpened = 0): TutorialStep | null {
  if (flags.skipped || flags.welcomeDone || commandCenterLevel(doc.econ) >= 2) return null;
  const fresh = !hasBuilt(doc, 'BASTION') && !isBuilding(doc, 'BASTION')
    && !hasBuilt(doc, 'SHIPYARD') && !isBuilding(doc, 'SHIPYARD')
    && !hasBuilt(doc, 'FLEET_HANGAR') && !isBuilding(doc, 'FLEET_HANGAR')
    && doc.army.length === 0 && doc.training.length === 0;
  if (fresh && !flags.introDone) return 'INTRO';
  if (isBuilding(doc, 'BASTION')) return 'FINISH_TOWER';
  if (!hasBuilt(doc, 'BASTION')) return 'TOWER';
  if (isBuilding(doc, 'SHIPYARD')) return 'FINISH_SHIPYARD';
  if (!hasBuilt(doc, 'SHIPYARD')) return 'SHIPYARD';
  if (isBuilding(doc, 'FLEET_HANGAR')) return 'FINISH_HANGAR';
  if (!hasBuilt(doc, 'FLEET_HANGAR')) return 'HANGAR';
  if (doc.army.length === 0 && doc.training.length === 0) return 'TRAIN';
  if (!flags.practiced) return 'PRACTICE';
  if (!hasBuilt(doc, 'BUILDER_DOCK', 2)) return 'DOCK';
  if (!flags.collected) return 'COLLECT';
  if (welcomeOpened < 1) return 'WELCOME';
  return null;
}

/** Building type the commander must buy & place during a build step. */
export function tutorialBuildTarget(step: TutorialStep): BaseItemType | null {
  switch (step) {
    case 'TOWER': return 'BASTION';
    case 'SHIPYARD': return 'SHIPYARD';
    case 'HANGAR': return 'FLEET_HANGAR';
    case 'DOCK': return 'BUILDER_DOCK';
    default: return null;
  }
}

/** Building type currently under level-0 construction that the commander must finish with 1 gem. */
export function tutorialFinishType(step: TutorialStep): BaseItemType | null {
  switch (step) {
    case 'FINISH_TOWER': return 'BASTION';
    case 'FINISH_SHIPYARD': return 'SHIPYARD';
    case 'FINISH_HANGAR': return 'FLEET_HANGAR';
    default: return null;
  }
}

/** Concrete building id for FINISH_* or COLLECT steps. */
export function tutorialBuildingId(step: TutorialStep, doc: BaseDoc): string | null {
  const finishType = tutorialFinishType(step);
  if (finishType) {
    return doc.econ.buildings.find((b) => b.type === finishType && b.level === 0)?.id ?? null;
  }
  if (step === 'COLLECT') {
    return doc.econ.buildings.find((b) => b.type === 'ALLOY_REFINERY' && b.level >= 1)?.id
      ?? doc.econ.buildings.find((b) => b.type === 'CRYSTAL_EXTRACTOR' && b.level >= 1)?.id
      ?? null;
  }
  return null;
}

/** Which HUD control the current onboarding step points the commander at. */
export function tutorialFocusControl(step: TutorialStep): TutorialControl {
  switch (step) {
    case 'INTRO': return 'INTRO';
    case 'TOWER':
    case 'SHIPYARD':
    case 'HANGAR':
    case 'DOCK': return 'BUILD';
    case 'FINISH_TOWER':
    case 'FINISH_SHIPYARD':
    case 'FINISH_HANGAR': return 'FINISH';
    case 'TRAIN': return 'ARMY';
    case 'PRACTICE': return 'ATTACK';
    case 'COLLECT': return 'COLLECT';
    case 'WELCOME': return 'WELCOME';
  }
}

/** Which shop shelf the current step opens when the commander taps Build. */
export function tutorialShopTab(step: TutorialStep): ShopTab | null {
  switch (step) {
    case 'TOWER': return 'DEFENSE';
    case 'SHIPYARD':
    case 'HANGAR': return 'ARMY';
    case 'DOCK': return 'RESOURCES';
    default: return null;
  }
}

const KEY = 'astera.v2.tutorial';
const RESUME_PRACTICE_KEY = 'astera.v2.resumePractice';
const flagsSchema = z.object({
  introDone: z.boolean().optional(),
  collected: z.boolean().optional(),
  practiced: z.boolean().optional(),
  skipped: z.boolean().optional(),
  welcomeDone: z.boolean().optional(),
});
export function readFlags(): TutorialFlags {
  try {
    const parsed = flagsSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
    return parsed.success ? parsed.data : {};
  } catch { return {}; }
}
export function writeFlags(flags: TutorialFlags): void {
  try { localStorage.setItem(KEY, JSON.stringify(flags)); } catch { /* A full or blocked store only means the lesson shows again. */ }
}

/** Marks that a guest just registered from the Practice Raid gate and should enter the raid immediately. */
export function markResumePractice(): void {
  try { sessionStorage.setItem(RESUME_PRACTICE_KEY, '1'); } catch { /* ignore */ }
}
export function consumeResumePractice(): boolean {
  try {
    if (sessionStorage.getItem(RESUME_PRACTICE_KEY) !== '1') return false;
    sessionStorage.removeItem(RESUME_PRACTICE_KEY);
    return true;
  } catch { return false; }
}

/** A small neutral outpost: a Command Center, one Bastion, its stores and mines (no walls). */
const b = (id: string, type: 'COMMAND_CENTER' | 'BASTION' | 'ALLOY_STORAGE' | 'CRYSTAL_STORAGE' | 'ALLOY_REFINERY' | 'CRYSTAL_EXTRACTOR', x: number, y: number): LayoutItem =>
  ({ id, kind: 'BUILDING', type, x, y, level: 1 });
const NEUTRAL_OUTPOST: LayoutItem[] = [
  b('p-cc', 'COMMAND_CENTER', 19, 19), b('p-bastion', 'BASTION', 24, 19),
  b('p-as', 'ALLOY_STORAGE', 15, 19), b('p-cs', 'CRYSTAL_STORAGE', 19, 24),
  b('p-ref', 'ALLOY_REFINERY', 19, 15), b('p-ext', 'CRYSTAL_EXTRACTOR', 23, 23),
];
export const PRACTICE_FLEET: FleetShip[] = sampleShips('SWARM', 1, 5);
export const PRACTICE_CAPSULES = { RAGE: 1, MEND: 1, PLASMA: 1 } as const;
const PRACTICE_SEED = 1;

/** The practice raid: the neutral outpost in full sight, the fleet lined up on the south field; nothing is sent to the server. */
export function practiceSession(): LiveRaid {
  return scoutSession({ raidId: 'practice', layout: NEUTRAL_OUTPOST, fleet: PRACTICE_FLEET, capsules: PRACTICE_CAPSULES });
}

/** "Attack" in the practice: the plan goes nowhere; the outpost keeps no fleet, so the Swarms fly straight in. */
export function practiceBattle(s: LiveRaid): void {
  if (!commitPlan(s)) return;
  beginBattle(s, { seed: PRACTICE_SEED, layout: NEUTRAL_OUTPOST, garrisons: [], formation: 'STANDARD' });
}
