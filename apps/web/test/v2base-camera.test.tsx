import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * THE CAMERA MUST SURVIVE A RE-RENDER (owner 2026-12-02: "bir yere tıkladığımda ekran öylece
 * kalıyor"). drei's controls reconnect whenever `onChange` changes, which drops a finger in mid-drag
 * and leaves them believing it is still down (no pan, no zoom); and a new `position` puts the camera
 * back while its target stays, which turns the view. A resize re-renders the rig from inside.
 */
const seen = vi.hoisted(() => ({ change: [] as unknown[], position: [] as unknown[], zoom: [] as unknown[] }));
const screen = vi.hoisted(() => ({ size: { width: 350, height: 740 }, tell: new Set<() => void>() }));
const get = vi.hoisted(() => () => ({ size: screen.size }));
vi.mock('@react-three/fiber', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useFrame: () => undefined,
    useThree: (pick: (s: unknown) => unknown) => {
      const size = useSyncExternalStore((cb) => { screen.tell.add(cb); return () => screen.tell.delete(cb); }, () => screen.size);
      return pick({ size, get });
    },
  };
});
vi.mock('@react-three/drei', () => ({
  MapControls: (p: { onChange: unknown }) => { seen.change.push(p.onChange); return null; },
  OrthographicCamera: (p: { position: unknown; zoom: unknown }) => { seen.position.push(p.position); seen.zoom.push(p.zoom); return null; },
}));
const { CameraRig } = await import('../src/v2base/CameraRig.js');

afterEach(() => { cleanup(); seen.change.length = 0; seen.position.length = 0; seen.zoom.length = 0; screen.size = { width: 350, height: 740 }; });
const resize = (width: number) => { act(() => { screen.size = { width, height: 740 }; screen.tell.forEach((cb) => { cb(); }); }); };

describe('v2 base camera', () => {
  it('gives its controls the same handler and its camera the same place on every render', () => {
    render(<CameraRig />);
    resize(360);
    resize(390);
    expect(seen.change.length).toBeGreaterThanOrEqual(3);
    expect(new Set(seen.change).size).toBe(1);
    expect(new Set(seen.position).size).toBe(1);
  });

  it('keeps the zoom the player has when the screen changes size', () => {
    render(<CameraRig />);
    resize(390);
    expect(seen.zoom.length).toBeGreaterThanOrEqual(2);
    expect(new Set(seen.zoom).size).toBe(1);
  });
});
