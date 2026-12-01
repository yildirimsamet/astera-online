import { createCombatSim, stepCombatSim } from './engine.js';
import { redactedReplay, startReplay, type CombatReplayV2 } from './replay.js';
import { stackOutcomes, type Combat2DStackOutcome } from './stackOutcome.js';
import { summarizeCombatSim } from './summary.js';
import type { CombatSimConfig, CombatSimSummary } from './types.js';

/**
 * THE ONE WAY TO FIGHT A 2D BATTLE (step 2.1b-8). It runs the battle once; asked to record,
 * it samples the same run, so the replay is the battle the result describes, never a rerun.
 */
export interface SimulateBattleOptions {
  record?: boolean;
  /** False hands back a redacted replay (live INSUFFICIENT_FORCE rule). */
  attackerVisible?: boolean;
}

export interface Combat2DBattleResult {
  summary: CombatSimSummary;
  /** Each stack, in the order given, in the live outcome shape. */
  stacks: Combat2DStackOutcome[];
}

export function simulateBattle(
  config: CombatSimConfig,
  options: SimulateBattleOptions & { record: true },
): { result: Combat2DBattleResult; replay: CombatReplayV2 };
export function simulateBattle(
  config: CombatSimConfig,
  options?: SimulateBattleOptions,
): { result: Combat2DBattleResult; replay?: CombatReplayV2 };
export function simulateBattle(
  config: CombatSimConfig,
  options: SimulateBattleOptions = {},
): { result: Combat2DBattleResult; replay?: CombatReplayV2 } {
  const record = options.record ?? false;
  const watch = record && (options.attackerVisible ?? true);
  const state = createCombatSim({ ...config, recordEvents: watch || (config.recordEvents ?? false) });
  const recorder = watch ? startReplay(state) : null;
  while (!state.finished) {
    stepCombatSim(state);
    recorder?.frame(state);
  }
  const result: Combat2DBattleResult = { summary: summarizeCombatSim(state), stacks: stackOutcomes(state) };
  if (!record) return { result };
  return { result, replay: recorder ? recorder.finish(state) : redactedReplay(state) };
}
