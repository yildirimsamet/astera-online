import { Component, useState, type ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { installContextRestoreGuard } from '../src/lib/webglResilience.js';
import { installImageRetry, retryImageOnce } from '../src/lib/imageRetry.js';
import { GpuLossBoundary } from '../src/v2base/GpuLossBoundary.js';

/**
 * AN IPHONE TAKES THE GPU BACK, AND THE GAME FELL OVER (Sentry WEB-N/P/Q/R, 2026-12-21, iOS 18.7 Safari).
 *
 * · WEB-N: a building type mounted in the moment the context was gone but before its `webglcontextlost`
 *   event ran; its room light compiled a shader on the dead context and the throw took the app to the crash screen.
 * · WEB-Q/R: Safari handed the context back and took it again at once; the `webglcontextrestored` event then ran
 *   three.js's re-init and the galaxy's light bake on a dead context, and both threw.
 * · WEB-P: one ground image failed to load on the phone (the file was fine on the server) and the scene threw.
 */

const canvasWith = (lost: () => boolean): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'getContext', { value: () => ({ isContextLost: lost }) });
  document.body.appendChild(canvas);
  return canvas;
};

afterEach(() => { document.body.innerHTML = ''; });

describe('a restore that arrives on a context already lost again is dropped', () => {
  const restoreSeenBy = (lost: boolean): boolean => {
    const stop = installContextRestoreGuard(window);
    const canvas = canvasWith(() => lost);
    let seen = false;
    canvas.addEventListener('webglcontextrestored', () => { seen = true; });
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    stop();
    return seen;
  };

  it('never reaches the renderer while the context is dead (its loss event follows, then a real restore)', () => {
    expect(restoreSeenBy(true)).toBe(false);
  });

  it('passes a real restore through untouched', () => {
    expect(restoreSeenBy(false)).toBe(true);
  });
});

describe('a ground image that fails once is fetched again', () => {
  const loader = new THREE.ImageLoader();
  type Calls = { url: string; failed: boolean }[];
  const fakeLoad = (fails: number, calls: Calls): THREE.ImageLoader['load'] => (url, onLoad, _onProgress, onError) => {
    const image = document.createElement('img');
    const failed = calls.length < fails;
    calls.push({ url, failed });
    if (failed) onError?.(new Event('error'));
    else onLoad?.(image);
    return image;
  };
  const now = (fn: () => void): void => { fn(); };

  it('a second try that loads is what the scene gets; no error is told', () => {
    const calls: Calls = [];
    const onLoad = vi.fn();
    const onError = vi.fn();
    retryImageOnce(fakeLoad(1, calls), now).call(loader, '/assets/v2base/ground/deck.webp', onLoad, undefined, onError);
    expect(calls.map((c) => c.url)).toEqual(['/assets/v2base/ground/deck.webp', '/assets/v2base/ground/deck.webp']);
    expect(onLoad).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('tries once more only: a second failure is told as before', () => {
    const calls: Calls = [];
    const onError = vi.fn();
    retryImageOnce(fakeLoad(5, calls), now).call(loader, 'x.webp', undefined, undefined, onError);
    expect(calls).toHaveLength(2);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('waits before the second try instead of hammering a dropped network', () => {
    vi.useFakeTimers();
    try {
      const calls: Calls = [];
      retryImageOnce(fakeLoad(1, calls)).call(loader, 'x.webp');
      expect(calls).toHaveLength(1);
      vi.advanceTimersByTime(1000);
      expect(calls).toHaveLength(2);
    } finally { vi.useRealTimers(); }
  });

  it('is installed on three once, however many scenes ask', () => {
    const load = (): unknown => Object.getOwnPropertyDescriptor(THREE.ImageLoader.prototype, 'load')?.value;
    const before = load();
    installImageRetry();
    const once = load();
    installImageRetry();
    expect(once).not.toBe(before);
    expect(load()).toBe(once);
  });
});

class Floor extends Component<{ children: ReactNode }, { error: string | null }> {
  override state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) { return { error: error instanceof Error ? error.message : 'x' }; }
  override render() { return this.state.error ? <p>crash: {this.state.error}</p> : this.props.children; }
}

describe('a scene that throws while the GPU is gone waits for it instead of crashing', () => {
  const setup = (lostAtFirst: boolean) => {
    let lost = lostAtFirst;
    let throws = true;
    const canvas = canvasWith(() => lost);
    const restored = vi.fn();
    const Scene = () => {
      const [n] = useState(() => Math.random());
      if (throws) throw new Error('shaderSource: must be an instance of WebGLShader');
      return <p>scene {n > -1 ? 'up' : ''}</p>;
    };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<Floor><GpuLossBoundary canvas={canvas} onRestored={restored}><Scene /></GpuLossBoundary></Floor>);
    return { canvas, restored, heal: () => { lost = false; throws = false; } };
  };

  it('shows nothing while the context is lost, then builds the scene again on restore', () => {
    const { canvas, restored, heal } = setup(true);
    expect(screen.queryByText(/crash/)).toBeNull();
    expect(screen.queryByText(/scene/)).toBeNull();
    heal();
    act(() => { canvas.dispatchEvent(new Event('webglcontextrestored')); });
    expect(restored).toHaveBeenCalledTimes(1);
    expect(screen.getByText('scene up')).toBeTruthy();
  });

  it('a throw with the GPU alive is a real bug and still reaches the crash floor', () => {
    setup(false);
    expect(screen.getByText(/crash: shaderSource/)).toBeTruthy();
  });
});

describe('the guards are where the scenes are', () => {
  const source = (path: string): string => readFileSync(resolve(__dirname, '../src', path), 'utf8');
  it('the restore guard is on from boot, without pulling three.js into the first page', () => {
    expect(source('main.tsx')).toMatch(/installContextRestoreGuard\(window\)/);
    expect(source('lib/webglResilience.ts')).not.toMatch(/from 'three'/);
  });
  it('the base scene stands inside the loss boundary and forgets its room light on restore', () => {
    const scene = source('v2base/BaseScene.tsx');
    expect(scene).toMatch(/<GpuLossBoundary canvas=\{gl\.domElement\} onRestored=\{\(\) => \{ forgetRoomLight\(gl\); \}\}>/);
    expect(scene).toMatch(/^installImageRetry\(\);$/m);
    expect(source('galaxy/GalaxyCanvas.tsx')).toMatch(/^installImageRetry\(\);$/m);
  });
});
