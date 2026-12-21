import { z } from 'zod';
import { TUTORIAL_MARKS, commandCenterLevel, type BaseDoc, type BaseItemType, type LayoutItem, type TutorialMarks } from '@astera/rules/base2d';
import { sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { beginBattle, commitPlan, scoutSession, type LiveRaid } from './liveRaid.js';
import type { ShopTab } from './shopModel.js';

/**
 * THE CoC-STYLE v2 ONBOARDING (owner 2026-12-20; DF-04 first five minutes, DF-10 one idea at a time).
 *
 * Pre-register sandbox:
 *  INTRO -> REFINERY -> FINISH_REFINERY -> EXTRACTOR -> FINISH_EXTRACTOR ->
 *  TOWER -> FINISH_TOWER -> SHIPYARD -> FINISH_SHIPYARD -> HANGAR -> FINISH_HANGAR ->
 *  COLLECT -> TRAIN_SWARM (2x, 5s each) -> TRAIN_SNIPER (1x, 3s) -> TRAIN_WAIT ->
 *  PRACTICE (tapping Attack opens the mandatory framed Register / Sign-In modal).
 *
 * Post-register continuation (exact base coordinates & fleet replayed onto real galaxy planet):
 *  PRACTICE (first battle: 2 Swarm + 1 Sniper vs 1 Swarm + 1 Sniper + Outpost, with formation,
 *  field focus-target, and siege capsule interactive tutorials) -> DOCK (2nd builder, 250 gems) ->
 *  WELCOME (7-day Welcome Week showcase + Day 1 claim).
 */
export function tutorialOn(): boolean {
  return true;
}

export const TUTORIAL_STEPS = [
  'INTRO',
  'REFINERY',
  'FINISH_REFINERY',
  'EXTRACTOR',
  'FINISH_EXTRACTOR',
  'TOWER',
  'FINISH_TOWER',
  'SHIPYARD',
  'FINISH_SHIPYARD',
  'HANGAR',
  'FINISH_HANGAR',
  'COLLECT',
  'TRAIN_SWARM',
  'TRAIN_BULWARK',
  'TRAIN_SNIPER',
  'TRAIN_WAIT',
  'PRACTICE',
  'DOCK',
  'WELCOME',
] as const;

export type TutorialStep = (typeof TUTORIAL_STEPS)[number];
export type TutorialControl = 'INTRO' | 'BUILD' | 'FINISH' | 'COLLECT' | 'ARMY' | 'WAIT' | 'ATTACK' | 'WELCOME';
export type TutorialFlags = TutorialMarks;

/** The lessons passed: this device's marks and the ones kept on the base by any other (owner 2026-12-21). */
export function knownFlags(local: TutorialFlags, doc: BaseDoc): TutorialFlags {
  const known: TutorialFlags = {};
  for (const mark of TUTORIAL_MARKS) if (local[mark] === true || doc.tutorial?.[mark] === true) known[mark] = true;
  return known;
}

/** The marks this device holds that the base does not keep yet, or null when there is nothing to send. */
export function unsyncedMarks(local: TutorialFlags, doc: BaseDoc): TutorialFlags | null {
  const missing: TutorialFlags = {};
  for (const mark of TUTORIAL_MARKS) if (local[mark] === true && doc.tutorial?.[mark] !== true) missing[mark] = true;
  return Object.keys(missing).length > 0 ? missing : null;
}

const hasBuilt = (doc: BaseDoc, type: string, n = 1): boolean =>
  doc.econ.buildings.filter((b) => b.type === type && b.level >= 1).length >= n;
const isBuilding = (doc: BaseDoc, type: string): boolean =>
  doc.econ.buildings.some((b) => b.type === type && b.level === 0);
const shipTotal = (doc: BaseDoc, ship: 'SWARM' | 'BULWARK' | 'SNIPER'): number =>
  doc.army.filter((s) => s.ship === ship).length + doc.training.filter((q) => q.ship === ship).length;

/** Visible chapter number (1..9) so finish/wait sub-beats don't inflate the counter. */
export const TUTORIAL_CHAPTERS = 9;
export function tutorialChapter(step: TutorialStep): number {
  switch (step) {
    case 'INTRO':
    case 'REFINERY':
    case 'FINISH_REFINERY': return 1;
    case 'EXTRACTOR':
    case 'FINISH_EXTRACTOR': return 2;
    case 'TOWER':
    case 'FINISH_TOWER': return 3;
    case 'SHIPYARD':
    case 'FINISH_SHIPYARD': return 4;
    case 'HANGAR':
    case 'FINISH_HANGAR': return 5;
    case 'COLLECT': return 6;
    case 'TRAIN_SWARM':
    case 'TRAIN_BULWARK':
    case 'TRAIN_SNIPER':
    case 'TRAIN_WAIT': return 7;
    case 'PRACTICE': return 8;
    case 'DOCK':
    case 'WELCOME': return 9;
  }
}

export function tutorialStep(doc: BaseDoc, flags: TutorialFlags, welcomeOpened = 0): TutorialStep | null {
  if (flags.skipped || flags.welcomeDone || commandCenterLevel(doc.econ) >= 2) return null;
  const fresh = !hasBuilt(doc, 'ALLOY_REFINERY') && !isBuilding(doc, 'ALLOY_REFINERY')
    && !hasBuilt(doc, 'CRYSTAL_EXTRACTOR') && !isBuilding(doc, 'CRYSTAL_EXTRACTOR')
    && !hasBuilt(doc, 'BASTION') && !isBuilding(doc, 'BASTION')
    && !hasBuilt(doc, 'SHIPYARD') && !isBuilding(doc, 'SHIPYARD')
    && !hasBuilt(doc, 'FLEET_HANGAR') && !isBuilding(doc, 'FLEET_HANGAR')
    && doc.army.length === 0 && doc.training.length === 0;
  if (fresh && !flags.introDone) return 'INTRO';
  if (isBuilding(doc, 'ALLOY_REFINERY')) return 'FINISH_REFINERY';
  if (!hasBuilt(doc, 'ALLOY_REFINERY')) return 'REFINERY';
  if (isBuilding(doc, 'CRYSTAL_EXTRACTOR')) return 'FINISH_EXTRACTOR';
  if (!hasBuilt(doc, 'CRYSTAL_EXTRACTOR')) return 'EXTRACTOR';
  if (isBuilding(doc, 'BASTION')) return 'FINISH_TOWER';
  if (!hasBuilt(doc, 'BASTION')) return 'TOWER';
  if (isBuilding(doc, 'SHIPYARD')) return 'FINISH_SHIPYARD';
  if (!hasBuilt(doc, 'SHIPYARD')) return 'SHIPYARD';
  if (isBuilding(doc, 'FLEET_HANGAR')) return 'FINISH_HANGAR';
  if (!hasBuilt(doc, 'FLEET_HANGAR')) return 'HANGAR';
  if (!flags.collected) return 'COLLECT';
  if (!flags.practiced) {
    if (shipTotal(doc, 'SWARM') < 3) return 'TRAIN_SWARM';
    if (shipTotal(doc, 'BULWARK') < 1) return 'TRAIN_BULWARK';
    if (shipTotal(doc, 'SNIPER') < 1) return 'TRAIN_SNIPER';
    if (doc.training.length > 0) return 'TRAIN_WAIT';
    return 'PRACTICE';
  }
  if (!hasBuilt(doc, 'BUILDER_DOCK', 2)) return 'DOCK';
  if (welcomeOpened < 1) return 'WELCOME';
  return null;
}

/** Building type the commander must buy & place during a build step. */
export function tutorialBuildTarget(step: TutorialStep): BaseItemType | null {
  switch (step) {
    case 'REFINERY': return 'ALLOY_REFINERY';
    case 'EXTRACTOR': return 'CRYSTAL_EXTRACTOR';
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
    case 'FINISH_REFINERY': return 'ALLOY_REFINERY';
    case 'FINISH_EXTRACTOR': return 'CRYSTAL_EXTRACTOR';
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
    case 'REFINERY':
    case 'EXTRACTOR':
    case 'TOWER':
    case 'SHIPYARD':
    case 'HANGAR':
    case 'DOCK': return 'BUILD';
    case 'FINISH_REFINERY':
    case 'FINISH_EXTRACTOR':
    case 'FINISH_TOWER':
    case 'FINISH_SHIPYARD':
    case 'FINISH_HANGAR': return 'FINISH';
    case 'COLLECT': return 'COLLECT';
    case 'TRAIN_SWARM':
    case 'TRAIN_BULWARK':
    case 'TRAIN_SNIPER': return 'ARMY';
    case 'TRAIN_WAIT': return 'WAIT';
    case 'PRACTICE': return 'ATTACK';
    case 'WELCOME': return 'WELCOME';
  }
}

/** Which shop shelf the current step opens when the commander taps Build. */
export function tutorialShopTab(step: TutorialStep): ShopTab | null {
  switch (step) {
    case 'REFINERY':
    case 'EXTRACTOR':
    case 'DOCK': return 'RESOURCES';
    case 'TOWER': return 'DEFENSE';
    case 'SHIPYARD':
    case 'HANGAR': return 'ARMY';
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

/** Marks that a guest just registered from the Raid gate and should enter the first battle immediately. */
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

/** A starter neutral outpost: Command Center, stores and mines (defended by 1 Swarm + 1 Sniper on the field). */
const b = (id: string, type: 'COMMAND_CENTER' | 'ALLOY_STORAGE' | 'CRYSTAL_STORAGE' | 'ALLOY_REFINERY' | 'CRYSTAL_EXTRACTOR', x: number, y: number): LayoutItem =>
  ({ id, kind: 'BUILDING', type, x, y, level: 1 });
const NEUTRAL_OUTPOST: LayoutItem[] = [
  b('p-cc', 'COMMAND_CENTER', 19, 19),
  b('p-as', 'ALLOY_STORAGE', 15, 19), b('p-cs', 'CRYSTAL_STORAGE', 19, 24),
  b('p-ref', 'ALLOY_REFINERY', 19, 15), b('p-ext', 'CRYSTAL_EXTRACTOR', 23, 23),
];
/** Player's first battle fleet: 3 Swarm squads + 1 Bulwark + 1 Sniper (owner 2026-12-21). */
export const PRACTICE_FLEET: FleetShip[] = [
  ...sampleShips('SWARM', 1, 3),
  ...sampleShips('BULWARK', 1, 1),
  ...sampleShips('SNIPER', 1, 1),
];
/** Enemy outpost garrison: 1 Swarm squad + 1 Bulwark + 1 Sniper so both Field Battle (~18s, even with Swarm focus) and Siege succeed cleanly. */
export const PRACTICE_DEFENCE: FleetShip[] = [
  ...sampleShips('SWARM', 1, 1),
  ...sampleShips('BULWARK', 1, 1),
  ...sampleShips('SNIPER', 1, 1),
];
export const PRACTICE_CAPSULES = { RAGE: 1, MEND: 1, PLASMA: 1 } as const;
const PRACTICE_SEED = 1;

/** The first battle: enemy outpost + defending Swarm & Sniper in sight; nothing sent to the server. */
export function practiceSession(): LiveRaid {
  return scoutSession({
    raidId: 'practice',
    layout: NEUTRAL_OUTPOST,
    fleet: PRACTICE_FLEET,
    capsules: PRACTICE_CAPSULES,
    defence: { fleet: PRACTICE_DEFENCE, formation: 'STANDARD' },
  });
}

/** Starts the first battle with real enemy garrison (1 Swarm + 1 Sniper) so Field Battle transitions into Siege. */
export function practiceBattle(s: LiveRaid): void {
  if (!commitPlan(s)) return;
  beginBattle(s, {
    seed: PRACTICE_SEED,
    layout: NEUTRAL_OUTPOST,
    garrisons: [{ buildingId: 'p-cc', ships: PRACTICE_DEFENCE }],
    formation: 'STANDARD',
  });
}
