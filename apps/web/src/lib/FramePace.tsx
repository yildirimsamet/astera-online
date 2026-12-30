import { useFrame } from '@react-three/fiber';
import { useEffect } from 'react';
import { watchAppActivity } from '../platform/activity.js';
import { useLoadingActive } from '../v2base/sceneReady.js';
import { FrameGovernor } from './frameGovernor.js';
import { recordFramePace, type PaceSurface } from './playerAnalytics/runtime.js';
import { autoStep, moveAutoStep, qualityChoice } from './quality.js';

/** One phone, one resolution: every scene feeds the same governor, one at a time. */
const governor = new FrameGovernor(autoStep());
let governing = false;

/**
 * Never inside the frame: the new size empties the canvas, and a canvas emptied in its own frame is shown empty until the
 * next one. After the frame, the next frame is drawn before anything is shown.
 */
const apply = (): void => { setTimeout(() => { moveAutoStep(governor.step, governor.proven); }, 0); };

const restart = (): void => {
  governor.restart();
  apply();
};

/** The base and its battles draw every frame of the screen; a faster screen than this asks nothing more of the phone. */
const screenRate = (): number => 60;

/**
 * Measures the scene it stands in (v2 growth phase 3) while that scene is `active`: drawn, built and loaded. Its first
 * seconds, and the first after it comes back, say nothing about the phone. A player's own choice is recorded, never moved.
 */
export function FramePace({ surface, active, wanted = screenRate }: { surface: PaceSurface; active: boolean; wanted?: () => number }) {
  const loading = useLoadingActive();
  const measured = active && !loading;
  useEffect(() => {
    if (!measured) return;
    restart();
    return watchAppActivity(restart);
  }, [measured, surface]);
  useFrame(() => {
    if (!measured) return;
    const at = performance.now();
    const fps = wanted();
    recordFramePace(surface, at, fps);
    const auto = qualityChoice() === 'auto';
    if (auto && !governing) governor.restart();
    governing = auto;
    if (auto && governor.frame(at, fps)) apply();
  });
  return null;
}
