import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { HalfFloatType } from 'three';
import { ComposerGuard } from '../galaxy/ComposerGuard.js';
import { guardBloomRef } from '../galaxy/finiteGuard.js';
import { ditherOutput } from '../galaxy/GalaxyPostprocessing.js';

/**
 * The battle's bloom (review 2026-12-15 D1, owner yes 2026-12-15): only what is drawn near white — engine cores, muzzle
 * flashes, a blast's first frames, a shield's rim — spills a little light around it. Tight and dim, so it reads as light
 * from a source, never as a soft halo laid over things.
 */
export const BATTLE_BLOOM = { intensity: 0.5, luminanceThreshold: 0.82, luminanceSmoothing: 0.12, radius: 0.5, levels: 4 } as const;

/** Mounted inside a battle's canvas only; a lost GPU context drops it and the battle draws on without it. */
export function BattleBloom() {
  return (
    <ComposerGuard>
      <EffectComposer ref={ditherOutput} enableNormalPass={false} frameBufferType={HalfFloatType} multisampling={2}>
        <Bloom ref={guardBloomRef} mipmapBlur {...BATTLE_BLOOM} />
      </EffectComposer>
    </ComposerGuard>
  );
}
