/**
 * WHICH GAME THIS SERVER RUNS (v2 plan §5.1). `v1` is the live seasonal game; `v2` is Astera v2
 * (permanent grid base, live drop raids), which switches every one of these systems off.
 */
export const ENGINE_MODES = ['v1', 'v2'] as const;
export type EngineMode = (typeof ENGINE_MODES)[number];

export interface FeatureFlags {
  AEGIS_ENABLED: boolean;
  MULTI_PLANET_ENABLED: boolean;
  MOON_ENABLED: boolean;
  RADIATION_ENABLED: boolean;
  FAULTS_ENABLED: boolean;
  POWER_RANGE_ENABLED: boolean;
  HONOR_ENABLED: boolean;
  SYNTHESIS_ENABLED: boolean;
  SEASON_WIPE_ENABLED: boolean;
}

const all = (on: boolean): FeatureFlags => ({
  AEGIS_ENABLED: on, MULTI_PLANET_ENABLED: on, MOON_ENABLED: on, RADIATION_ENABLED: on, FAULTS_ENABLED: on,
  POWER_RANGE_ENABLED: on, HONOR_ENABLED: on, SYNTHESIS_ENABLED: on, SEASON_WIPE_ENABLED: on,
});

export const ENGINE_FEATURE_FLAGS: Readonly<Record<EngineMode, Readonly<FeatureFlags>>> = { v1: all(true), v2: all(false) };
