import type { CocLevel } from './cocData.generated.js';

/**
 * Astera's own building beside the CoC ones: the Garrison Bay (Savunma Hangarı), which holds the
 * defender's own garrison fleet. No CoC counterpart; plan §3.3: 3×3, one per base, 7 levels at
 * KM 2–8. Hit points come with the battle work (Faz 3).
 */
export const GARRISON_BAY_FOOTPRINT = 3;
export const GARRISON_BAY_LEVELS: readonly CocLevel[] = [
  [500, 60], [8000, 3600], [45_000, 14_400], [150_000, 28_800], [450_000, 57_600], [900_000, 86_400], [1_500_000, 129_600],
].map(([cost, seconds], i) => ({ level: i + 1, km: i + 2, cost: cost!, resource: 'ALLOY', seconds: seconds!, housing: 5 * (i + 1) }));
