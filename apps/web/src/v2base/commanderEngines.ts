import type { CommanderHull } from '@astera/rules/base2d';
import type { EngineFlameVariant } from '../vfx/engineFlames.js';

/**
 * WHERE THE COMMANDER SHIPS' ENGINES ARE (owner 2026-12-31: "açıdan bakarsan bak, alev içinden çıkıyor gibi olmalı"),
 * measured on their models, in the model's own units: nose towards -z, tail towards +z. Each fire starts a hair inside its
 * nozzle's rim, so the rim covers its root from the side. The base, the galaxy and the fight all burn from here.
 */
export interface CommanderEngines {
  mouths: readonly (readonly [number, number, number])[];
  /** A nozzle's opening, and how long a full burn is. */
  radius: number;
  length: number;
  variant: EngineFlameVariant;
}
export const COMMANDER_ENGINES: Readonly<Record<CommanderHull, CommanderEngines>> = {
  AKINCI: { mouths: [[-0.217, -0.054, 1.03], [0.217, -0.054, 1.03]], radius: 0.078, length: 1.15, variant: 'solar' },
  HISAR: {
    mouths: [[-0.276, 0.119, 1.18], [-0.276, -0.02, 1.18], [-0.276, -0.153, 1.18], [0.272, 0.119, 1.18], [0.272, -0.02, 1.18], [0.272, -0.153, 1.18]],
    radius: 0.055, length: 0.95, variant: 'siege',
  },
  KILAVUZ: { mouths: [[-0.232, 0.023, 1.08], [0, 0.03, 1.08], [0.232, 0.023, 1.08]], radius: 0.07, length: 1.05, variant: 'vacuum' },
};
