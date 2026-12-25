import { useProgress } from '@react-three/drei';
import { Suspense, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useThree } from '@react-three/fiber';
import { openingOver } from '../lib/music.js';
import { DustCurtain } from '../game-ui/index.js';
import { SceneRenderGate, SceneWarmup } from '../galaxy/SceneWarmup.js';

/** Quiet loading this long means the field is drawn (one picture's load can start the next). */
export const SCENE_SETTLE_MS = 300;
/** Never keep a battle covered longer than this, whatever is still loading. */
export const SCENE_HOLD_MS = 5000;

/** True once `active` has stayed false for the settle time, or the hold limit has passed (`patient`: never by that); then it stays true. */
export function useSettled(active: boolean, patient = false): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready || patient) return;
    const hold = window.setTimeout(() => { setReady(true); }, SCENE_HOLD_MS);
    return () => { window.clearTimeout(hold); };
  }, [ready, patient]);
  useEffect(() => {
    if (ready || active) return;
    const settle = window.setTimeout(() => { setReady(true); }, SCENE_SETTLE_MS);
    return () => { window.clearTimeout(settle); };
  }, [active, ready]);
  return ready;
}

/**
 * Reads drei's loading flag outside render via microtask-deferred subscription so a loader starting
 * inside another component's render never triggers a cross-component setState warning (T-08 / V-09).
 */
export function useLoadingActive(): boolean {
  const [active, setActive] = useState(() => useProgress.getState().active);
  useEffect(() => {
    let alive = true;
    let queued = false;
    const sync = (): void => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if (alive) setActive(useProgress.getState().active);
      });
    };
    sync();
    const stop = useProgress.subscribe(sync);
    return () => { alive = false; stop(); };
  }, []);
  return active;
}

/** True once the hold limit has passed since it was mounted. */
function useHeld(): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const hold = window.setTimeout(() => { setHeld(true); }, SCENE_HOLD_MS);
    return () => { window.clearTimeout(hold); };
  }, []);
  return held;
}

/**
 * The dust over a field being arrived at, parting once three.js has stopped loading its pictures and the scene's
 * shaders are ready (`warm`, from `SceneShaders`; optimisation 2026-12-18), never later than the hold limit.
 * Mount it with the scene, so the wait starts when the scene does. `onReady` is told once, as it parts.
 */
export function ArrivalCurtain({ onReady, warm = true }: { onReady?: () => void; warm?: boolean }) {
  const loaded = useSettled(useLoadingActive());
  const held = useHeld();
  const ready = (loaded && warm) || held;
  const told = useRef(false);
  useEffect(() => {
    if (!ready || told.current) return;
    told.current = true;
    openingOver();
    onReady?.();
  }, [ready, onReady]);
  return <DustCurtain ready={ready} />;
}

/**
 * INSIDE THE SCENE: ITS SHADERS COMPILED TOGETHER BEHIND THE DUST (optimisation 2026-12-18; owner: "shader'ları yükleyip
 * öyle ekranı açalım"). A battle opening built 57 programs one by one in its first frames (~350 ms on a desktop). Here
 * the scene is not drawn until its pictures have loaded and its programs are compiled in parallel (`SceneWarmup`, the
 * galaxy's own); then it draws and `onWarm` is told once. Never held past the hold limit, whatever is still compiling,
 * unless it is `patient`: a scene being filmed waits for all of itself.
 */
export function SceneShaders({ onWarm, patient = false }: { onWarm: () => void; patient?: boolean }) {
  const scene = useContext(Pending);
  const pending = scene?.pending ?? 0;
  const open = scene?.open;
  const loaded = useSettled(useLoadingActive() || pending > 0, patient);
  const held = useHeld() && !patient;
  const get = useThree((state) => state.get);
  const [compiled, setCompiled] = useState(false);
  // Drawn once unseen behind the dust: the first frame on screen still read every program's log and uploaded every
  // picture (measured 2026-12-18: 33 logs + 109 uploads, ~470 ms just after it parted).
  const done = useCallback(() => {
    const { gl, scene, camera } = get();
    gl.render(scene, camera);
    setCompiled(true);
  }, [get]);
  const warm = compiled || held;
  const told = useRef(false);
  useEffect(() => {
    if (!warm || told.current) return;
    told.current = true;
    onWarm();
    open?.();
  }, [warm, onWarm, open]);
  return (
    <>
      {!warm && <SceneRenderGate />}
      {loaded && !compiled && <SceneWarmup onCompiled={done} />}
    </>
  );
}

/**
 * The parts of a scene still waiting under their `Suspense` (optimisation 2026-12-18). The scene loads in a waterfall:
 * the ground, then the buildings it lets mount, then their models. Between two steps nothing is loading for a moment,
 * and the dust parted there over a half-built base (measured: parted at 1.8 s, surfaces fetched after). A part still
 * waiting (`ScenePending` as its fallback) keeps the scene from counting as loaded.
 */
const Pending = createContext<{ pending: number; hold: () => () => void; opened: boolean; open: () => void } | null>(null);

/** Counts the waiting parts of the scene inside it. `covered`: it opens behind the dust (`SceneShaders` says when it is over). */
export function SceneLoading({ covered = false, children }: { covered?: boolean; children: ReactNode }) {
  const [opened, setOpened] = useState(!covered);
  const open = useCallback(() => { setOpened(true); }, []);
  const [pending, setPending] = useState(0);
  const hold = useCallback(() => {
    setPending((n) => n + 1);
    return () => { setPending((n) => n - 1); };
  }, []);
  const value = useMemo(() => ({ pending, hold, opened, open }), [pending, hold, opened, open]);
  return <Pending.Provider value={value}>{children}</Pending.Provider>;
}

/**
 * What a base's first look does not need (owner 2026-12-22, D13-1: the smoke and rocket fire sheet is 850 KB of the
 * first load): asked for only once the scene has opened, and drawn when it comes.
 */
export function AfterOpening({ children }: { children: ReactNode }) {
  return useContext(Pending)?.opened === false ? null : <Suspense fallback={null}>{children}</Suspense>;
}

/** A `Suspense` fallback that counts as a waiting part of the scene; nothing outside a `SceneLoading`. */
export function ScenePending() {
  const hold = useContext(Pending)?.hold;
  useEffect(() => hold?.(), [hold]);
  return null;
}
