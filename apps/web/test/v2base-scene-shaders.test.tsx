import { act, cleanup, render } from '@testing-library/react';
import { Suspense, use } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProgress } from '@react-three/drei';

interface SceneState {
  gl: {
    compileAsync: (scene: THREE.Object3D, camera: THREE.Camera, targetScene?: THREE.Scene) => Promise<THREE.Object3D>;
    compile: (scene: THREE.Object3D, camera: THREE.Camera) => Set<THREE.Material>;
    render: (scene: THREE.Object3D, camera: THREE.Camera) => void;
  };
  scene: THREE.Scene;
  camera: THREE.Camera;
  invalidate: () => void;
  get: () => SceneState;
}
const fiber = vi.hoisted(() => ({ read: vi.fn<() => SceneState>(), frame: vi.fn<(callback: () => void, priority?: number) => void>() }));
vi.mock('@react-three/fiber', () => ({
  useThree: (select: (state: SceneState) => unknown) => select(fiber.read()),
  useFrame: fiber.frame,
}));

const { AfterOpening, SceneLoading, ScenePending, SceneShaders, SCENE_HOLD_MS, SCENE_SETTLE_MS } = await import('../src/v2base/sceneReady.js');

/**
 * Optimisation 2026-12-18 (docs/v2-optimizasyon-plani-2026-12-15.md): a battle opening compiled 57 programs one by one
 * in its first frames (~350 ms on a desktop, longer on a phone). Behind the dust they are compiled together once the
 * pictures have loaded, and the scene is not drawn until then, so no frame stops to build one.
 */
const compileAsync = vi.fn<SceneState['gl']['compileAsync']>();
const compile = vi.fn<SceneState['gl']['compile']>();
const draw = vi.fn<SceneState['gl']['render']>();
let finish: (value: THREE.Object3D) => void = () => undefined;
/** Whether the last render held the scene's drawing (a priority frame callback takes over fiber's own draw). */
const holding = () => fiber.frame.mock.calls.some(([, priority]) => priority === 1);

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  useProgress.setState({ active: false });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
  compileAsync.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  compile.mockReturnValue(new Set());
  const state: SceneState = { gl: { compileAsync, compile, render: draw }, scene, camera: new THREE.PerspectiveCamera(), invalidate: vi.fn(), get: () => state };
  fiber.read.mockReturnValue(state);
});
afterEach(() => { cleanup(); vi.useRealTimers(); useProgress.setState({ active: false }); });

describe('the scene waits for its shaders', () => {
  it('holds the drawing from the start and compiles only once the pictures have settled', async () => {
    useProgress.setState({ active: true });
    render(<SceneShaders onWarm={vi.fn()} />);
    expect(holding()).toBe(true);
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS * 3); });
    expect(compileAsync).not.toHaveBeenCalled();
    // The loading flag is read a microtask late (`useLoadingActive`).
    await act(async () => { useProgress.setState({ active: false }); await Promise.resolve(); });
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    act(() => { vi.advanceTimersByTime(1); });
    expect(compileAsync).toHaveBeenCalledTimes(1);
  });

  it('draws and says so once, when the shaders are ready', async () => {
    const onWarm = vi.fn();
    render(<SceneShaders onWarm={onWarm} />);
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    act(() => { vi.advanceTimersByTime(1); });
    expect(compileAsync).toHaveBeenCalledTimes(1);
    expect(onWarm).not.toHaveBeenCalled();
    fiber.frame.mockClear();
    await act(async () => { finish(new THREE.Scene()); await Promise.resolve(); await Promise.resolve(); });
    expect(onWarm).toHaveBeenCalledTimes(1);
    expect(holding()).toBe(false);
  });

  it('draws the scene once unseen before it says so, so the first frame on screen has nothing left to check or upload', async () => {
    // Measured 2026-12-18: the first frame after compiling still read 33 program logs and uploaded 109 textures (~470 ms).
    const onWarm = vi.fn(() => { expect(draw).toHaveBeenCalledTimes(1); });
    render(<SceneShaders onWarm={onWarm} />);
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    act(() => { vi.advanceTimersByTime(1); });
    expect(draw).not.toHaveBeenCalled();
    await act(async () => { finish(new THREE.Scene()); await Promise.resolve(); await Promise.resolve(); });
    expect(onWarm).toHaveBeenCalledTimes(1);
  });

  it('never holds the scene past the hold limit, even if compiling never ends', () => {
    const onWarm = vi.fn();
    render(<SceneShaders onWarm={onWarm} />);
    act(() => { vi.advanceTimersByTime(SCENE_HOLD_MS - 1); });
    expect(onWarm).not.toHaveBeenCalled();
    fiber.frame.mockClear();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onWarm).toHaveBeenCalledTimes(1);
    expect(holding()).toBe(false);
  });
});

/**
 * The scene loads in a waterfall: the ground, then the buildings React mounts after it, then their models, then the ships.
 * Between two steps nothing is loading for a moment, and the dust used to part there over a half-built base (measured
 * 2026-12-18: parted at 1.8 s, ships still arriving at 4.6 s). A part still waiting under its `Suspense` now counts.
 */
describe('the scene waits for every part still on its way', () => {
  it('does not compile while a part of the scene is still suspended, though nothing is loading', async () => {
    let arrive: () => void = () => undefined;
    const coming = new Promise<void>((resolve) => { arrive = resolve; });
    function Late() { use(coming); return null; }
    render(
      <SceneLoading>
        <SceneShaders onWarm={vi.fn()} />
        <Suspense fallback={<ScenePending />}><Late /></Suspense>
      </SceneLoading>,
    );
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS * 4); });
    expect(compileAsync).not.toHaveBeenCalled();
    await act(async () => { arrive(); await coming; });
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    act(() => { vi.advanceTimersByTime(1); });
    expect(compileAsync).toHaveBeenCalledTimes(1);
  });

  it('a waiting part outside any scene counts for nothing', () => {
    expect(() => render(<Suspense fallback={<ScenePending />}><span /></Suspense>)).not.toThrow();
  });
});

/** Owner 2026-12-22, D13-1: what the first look at the base does not need must not hold it back. */
describe('what waits for the opening', () => {
  const sheet = vi.fn(() => null);
  function Sheet() { return sheet(); }
  beforeEach(() => { sheet.mockClear(); });

  it('is not asked for while the dust covers the scene, and is once it has opened', () => {
    render(<SceneLoading covered><SceneShaders onWarm={vi.fn()} /><AfterOpening><Sheet /></AfterOpening></SceneLoading>);
    expect(sheet).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(SCENE_HOLD_MS); });
    expect(sheet).toHaveBeenCalled();
  });

  it('is there at once in a scene no dust covers', () => {
    render(<SceneLoading><AfterOpening><Sheet /></AfterOpening></SceneLoading>);
    expect(sheet).toHaveBeenCalled();
  });
});

/** A clip filmed over a half-loaded field came out empty (2026-12-25): no player waits on it, so it waits for all of it. */
describe('a scene being filmed', () => {
  it('is held past the limit until its pictures and shaders are there', async () => {
    useProgress.setState({ active: true });
    const onWarm = vi.fn();
    render(<SceneShaders patient onWarm={onWarm} />);
    act(() => { vi.advanceTimersByTime(SCENE_HOLD_MS * 2); });
    expect(compileAsync).not.toHaveBeenCalled();
    expect(onWarm).not.toHaveBeenCalled();
    await act(async () => { useProgress.setState({ active: false }); await Promise.resolve(); });
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    act(() => { vi.advanceTimersByTime(1); });
    act(() => { vi.advanceTimersByTime(SCENE_HOLD_MS * 2); });
    expect(onWarm).not.toHaveBeenCalled();
    await act(async () => { finish(new THREE.Scene()); await Promise.resolve(); await Promise.resolve(); });
    expect(onWarm).toHaveBeenCalledTimes(1);
  });
});
