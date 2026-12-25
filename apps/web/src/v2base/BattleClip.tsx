import { useThree } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { BaseScene } from './BaseScene.js';
import { tacticalPose } from './cameraView.js';
import { CLIP, fieldCount, planClip, seekClip } from './clip.js';
import { ClipSounds } from './clipSound.js';
import { filmClip } from './filmClip.js';
import type { FilmCard } from './filmTitles.js';
import type { SideSkins } from './Hulls.js';
import type { LiveRaid } from './liveRaid.js';
import { ScenePending } from './sceneReady.js';
import { SiegeLayer } from './SiegeLayer.js';
import { SiegeMotion, fieldItems } from './siegeView.js';
import { FIELD_REACH } from './terrain.js';

/**
 * A BATTLE BEING FILMED (owner 2026-12-25). The battle's own scene, seen by nobody: the replay's battle, drawn a frame at
 * a time into a clip (`filmClip`). `make` gives the battle at its start, and is asked twice: once to look ahead
 * (`planClip`), once to be filmed. The rival's name is nowhere in it.
 */
export function BattleClip({ make, card, skins, onProgress, onFrame, onDone }: {
  make: () => LiveRaid;
  card: FilmCard;
  skins?: SideSkins;
  onProgress?: (share: number) => void;
  onFrame?: (film: HTMLCanvasElement) => void;
  /** The film; null when the battle has none to give (no fight on its field) or this device could not film it. */
  onDone: (film: Blob | null) => void;
}) {
  const plan = useMemo(() => planClip(make()), [make]);
  const live = useMemo(() => {
    const s = make();
    if (plan) seekClip(s, plan);
    return s;
  }, [make, plan]);
  const sounds = useMemo(() => new ClipSounds(), []);
  const motion = useMemo(() => new SiegeMotion(), []);
  const items = useMemo(() => fieldItems(live.layout, live.siege, live.silenced), [live]);
  const draw = useRef<((seconds: number) => HTMLCanvasElement) | null>(null);
  const told = useRef({ onProgress, onFrame, onDone });
  told.current = { onProgress, onFrame, onDone };
  const begun = useRef(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => { stop.current?.abort(); }, []);
  useEffect(() => {
    if (!plan) { told.current.onDone(null); return; }
    const late = window.setTimeout(() => {
      if (begun.current) return;
      begun.current = true;
      told.current.onDone(null);
    }, WAIT_MS);
    return () => { window.clearTimeout(late); };
  }, [plan]);
  const film = useCallback(() => {
    if (!plan || !draw.current || begun.current) return;
    begun.current = true;
    const { signal } = stop.current = new AbortController();
    filmClip({ stop: signal, draw: draw.current, count: () => fieldCount(live), card, plan, sounds,
      onProgress: (share) => { told.current.onProgress?.(share); }, onFrame: (made) => { told.current.onFrame?.(made); } })
      .then((made) => { told.current.onDone(made); }, (error: unknown) => {
        if (signal.aborted) return;
        console.error('[clip]', error);
        told.current.onDone(null);
      });
  }, [plan, sounds, live, card]);
  if (!plan) return null;
  return (
    <div aria-hidden="true" style={{ width: CLIP.view.width, height: CLIP.view.height }}>
      <BaseScene film items={items} focus={plan.focus} pose={tacticalPose(live.side)} reach={FIELD_REACH} onWarm={film}>
        <Suspense fallback={<ScenePending />}>
          <SiegeLayer motion={motion} live={live} voice={sounds} onFrame={NOTHING} {...(skins ? { skins } : {})} />
        </Suspense>
        <Shutter hand={draw} />
      </BaseScene>
    </div>
  );
}

/** A scene that has not come whole by now will not: no clip, rather than one of an empty field. */
const WAIT_MS = 30_000;
const NOTHING = (): void => undefined;

/** Inside the scene: hands out what moves it on by hand. */
function Shutter({ hand }: { hand: { current: ((seconds: number) => HTMLCanvasElement) | null } }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    hand.current = (seconds) => {
      const { advance, gl } = get();
      advance(seconds);
      return gl.domElement;
    };
    return () => { hand.current = null; };
  }, [get, hand]);
  return null;
}
