import { useFrame } from '@react-three/fiber';
import { useImperativeHandle, useRef, type Ref } from 'react';
import { GRID } from '@astera/rules/base2d';
import type { OnSpot } from './BuildingModels.js';
import { spotMotes } from './siegeFx.js';
import { SiegeFx, type FxHandle } from './SiegeFx.js';

const HALF = GRID.size / 2;

/**
 * THE BASE AT WORK, ITS EFFECTS (owner 2026-12-15): what the working buildings give off from their spots (`spotMotes`:
 * a refinery's smoke, a pump's steam, a drill's chips, a robot arm's weld), drawn in the battle's one-sheet effects (two
 * draws, none while nothing works). `BuildingModels` tells it each frame where every working spot stands.
 */
export interface SpotHandle { spot: OnSpot }

export function BaseFx({ ref }: { ref: Ref<SpotHandle> }) {
  const fx = useRef<FxHandle>(null);
  const last = useRef(new Map<string, number>());
  useImperativeHandle(ref, () => ({
    spot: (key, kind, at, seconds, seed) => {
      const from = last.current.get(key) ?? seconds;
      last.current.set(key, seconds);
      if (seconds > from) fx.current?.spawn(spotMotes(kind, [at.x + HALF, at.z + HALF, at.y], from, seconds, seed));
    },
  }), []);
  useFrame((_, delta) => fx.current?.step(Math.min(delta, 0.1)));
  return <SiegeFx ref={fx} />;
}
