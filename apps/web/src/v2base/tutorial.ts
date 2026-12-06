import { z } from 'zod';
import { commandCenterLevel, type BaseDoc, type LayoutItem } from '@astera/rules/base2d';
import { sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { beginBattle, commitPlan, scoutSession, type LiveRaid } from './liveRaid.js';

/**
 * THE KM 1 → KM 2 TUTORIAL (notebook §10.7, step 4.9; plan §3.4; DF-04 first five minutes, DF-10
 * one idea at a time). Each lesson is read from the base, so one already done is skipped: the
 * second builder drone (250 of the 500 starting gems), a Bastion, collecting, a practice raid on a
 * pirate outpost (five lent Swarms, no reward — the reward is an open owner question), Command
 * Center 2. Collecting and the practice leave no mark on the base, so the phone remembers them.
 */
/** Owner 2026-12-02: the tutorial waits until the buildings, play, economy, mechanics and setting are done (notebook 4.9). */
export function tutorialOn(): boolean {
  return false;
}

export type TutorialStep = 'DOCK' | 'TOWER' | 'COLLECT' | 'PRACTICE' | 'KM2';
export interface TutorialFlags { collected?: boolean; practiced?: boolean; skipped?: boolean }

const has = (doc: BaseDoc, type: string, n = 1): boolean => doc.econ.buildings.filter((b) => b.type === type).length >= n;

export function tutorialStep(doc: BaseDoc, flags: TutorialFlags): TutorialStep | null {
  if (flags.skipped || commandCenterLevel(doc.econ) >= 2) return null;
  if (!has(doc, 'BUILDER_DOCK', 2)) return 'DOCK';
  if (!has(doc, 'BASTION')) return 'TOWER';
  if (!flags.collected) return 'COLLECT';
  if (!flags.practiced) return 'PRACTICE';
  return 'KM2';
}

const KEY = 'astera.v2.tutorial';
const flagsSchema = z.object({ collected: z.boolean().optional(), practiced: z.boolean().optional(), skipped: z.boolean().optional() });
export function readFlags(): TutorialFlags {
  try {
    const parsed = flagsSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
    return parsed.success ? parsed.data : {};
  } catch { return {}; }
}
export function writeFlags(flags: TutorialFlags): void {
  try { localStorage.setItem(KEY, JSON.stringify(flags)); } catch { /* A full or blocked store only means the lesson shows again. */ }
}

/** A small pirate outpost: a Command Center, one Bastion, its stores and mines (no walls: meydan plan 2026-12-06). */
const b = (id: string, type: 'COMMAND_CENTER' | 'BASTION' | 'ALLOY_STORAGE' | 'CRYSTAL_STORAGE' | 'ALLOY_REFINERY' | 'CRYSTAL_EXTRACTOR', x: number, y: number): LayoutItem =>
  ({ id, kind: 'BUILDING', type, x, y, level: 1 });
const PIRATE_OUTPOST: LayoutItem[] = [
  b('p-cc', 'COMMAND_CENTER', 19, 19), b('p-bastion', 'BASTION', 24, 19),
  b('p-as', 'ALLOY_STORAGE', 15, 19), b('p-cs', 'CRYSTAL_STORAGE', 19, 24),
  b('p-ref', 'ALLOY_REFINERY', 19, 15), b('p-ext', 'CRYSTAL_EXTRACTOR', 23, 23),
];
export const PRACTICE_FLEET: FleetShip[] = sampleShips('SWARM', 1, 5);
export const PRACTICE_CAPSULES = { RAGE: 1, MEND: 1, PLASMA: 1 } as const;
const PRACTICE_SEED = 1;

/** The practice raid: the outpost in full sight, the fleet lined up on the south field; nothing is sent to the server. */
export function practiceSession(): LiveRaid {
  return scoutSession({ raidId: 'practice', layout: PIRATE_OUTPOST, fleet: PRACTICE_FLEET, capsules: PRACTICE_CAPSULES });
}

/** "Attack" in the practice: the plan goes nowhere; the outpost keeps no fleet, so the Swarms fly straight in. */
export function practiceBattle(s: LiveRaid): void {
  if (!commitPlan(s)) return;
  beginBattle(s, { seed: PRACTICE_SEED, layout: PIRATE_OUTPOST, garrisons: [], formation: 'STANDARD' });
}
