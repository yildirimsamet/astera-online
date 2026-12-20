import { z } from 'zod';
import { commandCenterLevel, type BaseDoc, type LayoutItem } from '@astera/rules/base2d';
import { sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { beginBattle, commitPlan, scoutSession, type LiveRaid } from './liveRaid.js';
import type { ShopTab } from './shopModel.js';

/**
 * THE CoC-STYLE v2 ONBOARDING (Faz 5, owner 2026-12-20; DF-04 first five minutes, DF-10 one idea
 * at a time). Six playable steps on the live 3D base: build a Bastion, assemble the first Swarm
 * (Shipyard -> Fleet Hangar -> train 1 Swarm), run the 3-star practice raid on a neutral outpost,
 * unlock the second builder drone (250 of the 500 starting gems), collect resources, and finish by
 * viewing the 7-day Welcome Week showcase and claiming Day 1 (+1,000 A/C + 5 Gems -> ready for KM 2).
 * Each step reads from the base so out-of-order progress skips cleanly; KM 2+ bases never trigger it.
 */
export function tutorialOn(): boolean {
  return true;
}

export const TUTORIAL_STEPS = ['TOWER', 'ARMY', 'PRACTICE', 'DOCK', 'COLLECT', 'WELCOME'] as const;
export type TutorialStep = (typeof TUTORIAL_STEPS)[number];
export type ArmySubStep = 'SHIPYARD' | 'HANGAR' | 'TRAIN' | 'WAIT';
export type TutorialControl = 'BUILD' | 'ARMY' | 'ATTACK' | 'COLLECT' | 'WELCOME';
export interface TutorialFlags { collected?: boolean; practiced?: boolean; skipped?: boolean; welcomeDone?: boolean }

const hasBuilt = (doc: BaseDoc, type: string, n = 1): boolean =>
  doc.econ.buildings.filter((b) => b.type === type && b.level >= 1).length >= n;
const isBuilding = (doc: BaseDoc, type: string): boolean =>
  doc.econ.buildings.some((b) => b.type === type && b.level === 0);

/** Which part of Step 2 (ARMY) the commander needs next. Waits while a prerequisite is still constructing at level 0. */
export function armySubStep(doc: BaseDoc): ArmySubStep {
  if (!hasBuilt(doc, 'SHIPYARD')) return isBuilding(doc, 'SHIPYARD') ? 'WAIT' : 'SHIPYARD';
  if (!hasBuilt(doc, 'FLEET_HANGAR')) return isBuilding(doc, 'FLEET_HANGAR') ? 'WAIT' : 'HANGAR';
  return 'TRAIN';
}

export function tutorialStep(doc: BaseDoc, flags: TutorialFlags, welcomeOpened = 0): TutorialStep | null {
  if (flags.skipped || flags.welcomeDone || commandCenterLevel(doc.econ) >= 2) return null;
  if (!hasBuilt(doc, 'BASTION')) return 'TOWER';
  if (doc.army.length === 0 && doc.training.length === 0) return 'ARMY';
  if (!flags.practiced) return 'PRACTICE';
  if (!hasBuilt(doc, 'BUILDER_DOCK', 2)) return 'DOCK';
  if (!flags.collected) return 'COLLECT';
  if (welcomeOpened < 1) return 'WELCOME';
  return null;
}

/** True while the current step's building is actively under construction (level 0), avoiding premature NO_BUILDER/NO_ROOM taps. */
export function tutorialWaiting(step: TutorialStep, doc: BaseDoc): boolean {
  if (step === 'TOWER') return isBuilding(doc, 'BASTION');
  if (step === 'ARMY') return armySubStep(doc) === 'WAIT';
  return false;
}

/** Which HUD control the current onboarding step points the commander at (null while waiting on active construction). */
export function tutorialFocusControl(step: TutorialStep, doc: BaseDoc): TutorialControl | null {
  if (tutorialWaiting(step, doc)) return null;
  switch (step) {
    case 'TOWER': return 'BUILD';
    case 'ARMY': return armySubStep(doc) === 'TRAIN' ? 'ARMY' : 'BUILD';
    case 'PRACTICE': return 'ATTACK';
    case 'DOCK': return 'BUILD';
    case 'COLLECT': return 'COLLECT';
    case 'WELCOME': return 'WELCOME';
  }
}

/** Which shop shelf the current step opens when the commander taps Build (or the banner CTA). */
export function tutorialShopTab(step: TutorialStep, doc: BaseDoc): ShopTab | null {
  if (tutorialWaiting(step, doc)) return null;
  if (step === 'TOWER') return 'DEFENSE';
  if (step === 'ARMY') return armySubStep(doc) === 'TRAIN' ? null : 'ARMY';
  if (step === 'DOCK') return 'RESOURCES';
  return null;
}

const KEY = 'astera.v2.tutorial';
const flagsSchema = z.object({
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
