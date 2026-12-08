import { act, cleanup, render } from '@testing-library/react';
import { type Ref } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

/**
 * THE CAMERA MUST SURVIVE A RE-RENDER (owner 2026-12-02: "bir yere tıkladığımda ekran öylece kalıyor"). A new
 * `position` or `zoom` prop would put the camera back under the player's finger; and one listener set owns the
 * pointers for the life of the scene, whatever re-renders around it.
 */
const seen = vi.hoisted(() => ({ position: [] as unknown[], zoom: [] as unknown[], rotation: [] as unknown[] }));
const screen = vi.hoisted(() => ({ size: { width: 350, height: 740 }, tell: new Set<() => void>() }));
const pane = vi.hoisted((): { current: HTMLElement | null; camera: unknown } => ({ current: null, camera: null }));
const get = vi.hoisted(() => () => ({ size: screen.size, gl: { domElement: pane.current?.firstElementChild } }));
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
vi.mock('@react-three/drei', async () => {
  const { useImperativeHandle } = await import('react');
  return {
    OrthographicCamera: (p: { ref?: Ref<unknown>; position: unknown; zoom: unknown; rotation: unknown }) => {
      seen.position.push(p.position); seen.zoom.push(p.zoom); seen.rotation.push(p.rotation);
      useImperativeHandle(p.ref, () => pane.camera, []);
      return null;
    },
  };
});
const { CameraRig } = await import('../src/v2base/CameraRig.js');

function open(hands = { current: {} }) {
  const box = document.createElement('div');
  box.appendChild(document.createElement('canvas'));
  document.body.appendChild(box);
  pane.current = box;
  pane.camera = new THREE.OrthographicCamera();
  return render(<CameraRig hands={hands} />);
}
const cam = () => { if (pane.camera instanceof THREE.OrthographicCamera) return pane.camera; throw new Error('no camera'); };
const finger = (type: string, id: number, x: number, y: number, target: EventTarget = pane.current!.firstElementChild!) => {
  act(() => { target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }), { pointerId: id, pointerType: 'touch' })); });
};
afterEach(() => { cleanup(); pane.current?.remove(); seen.position.length = 0; seen.zoom.length = 0; seen.rotation.length = 0; screen.size = { width: 350, height: 740 }; });
const resize = (width: number) => { act(() => { screen.size = { width, height: 740 }; screen.tell.forEach((cb) => { cb(); }); }); };

describe('v2 base camera', () => {
  it('gives its camera the same place, turn and zoom on every render', () => {
    open();
    resize(360);
    resize(390);
    for (const list of [seen.position, seen.rotation, seen.zoom]) {
      expect(list.length).toBeGreaterThanOrEqual(3);
      expect(new Set(list).size).toBe(1);
    }
  });

  it('a finger that presses past the field pans as well as one on it', () => {
    open();
    const before = cam().position.clone();
    finger('pointerdown', 1, 340, 120);
    finger('pointermove', 1, 320, 120);
    finger('pointermove', 1, 280, 120);
    expect(cam().position.x).not.toBeCloseTo(before.x);
    finger('pointerup', 1, 280, 120, window);
  });

  it('a second finger landing moves nothing', () => {
    open();
    finger('pointerdown', 1, 100, 300);
    finger('pointermove', 1, 130, 300);
    finger('pointermove', 1, 150, 300);
    const before = { p: cam().position.clone(), z: cam().zoom };
    finger('pointerdown', 2, 260, 500);
    finger('pointermove', 2, 260, 500);
    expect(cam().position.distanceTo(before.p)).toBeCloseTo(0);
    expect(cam().zoom).toBe(before.z);
  });

  /** Owner 2026-12-08 (chat, C7): "zoom out sınırına ulaşınca galaksi ekranına otomatik geçişi kapatalım. Bottom menüdeki buton ile yapılsın." */
  it('pulling out past the furthest view holds there: the base is never left by a pinch', () => {
    const away = vi.fn<() => void>();
    const tap = vi.fn<(at: { wx: number; wz: number }) => void>();
    open({ current: Object.assign({ tap }, { away }) });
    const wheel = () => { act(() => { pane.current!.firstElementChild!.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 400, clientX: 175, clientY: 370 })); }); };
    for (let i = 0; i < 12; i++) wheel();
    const furthest = cam().zoom;
    for (let i = 0; i < 30; i++) wheel();
    expect(away).not.toHaveBeenCalled();
    expect(cam().zoom).toBe(furthest);
  });

  it('a still press reports the ground it is on', () => {
    const tap = vi.fn();
    open({ current: { tap } });
    finger('pointerdown', 1, 175, 370);
    finger('pointerup', 1, 175, 370, window);
    expect(tap).toHaveBeenCalledOnce();
    expect(tap.mock.calls[0]?.[0]).toMatchObject({ wx: expect.closeTo(0, 5) as number, wz: expect.closeTo(0, 5) as number });
  });

  it('a press on a mark over a roof never taps the ground under it', () => {
    const tap = vi.fn();
    open({ current: { tap } });
    const mark = document.createElement('button');
    pane.current!.appendChild(mark);
    finger('pointerdown', 1, 175, 370, mark);
    finger('pointerup', 1, 175, 370, window);
    expect(tap).not.toHaveBeenCalled();
  });

  it('notifies panning(true) while panning and panning(false) when the finger lifts still', () => {
    const panning = vi.fn();
    open({ current: { panning } });
    finger('pointerdown', 1, 200, 300);
    expect(panning).not.toHaveBeenCalled();
    finger('pointermove', 1, 230, 300);
    expect(panning).toHaveBeenLastCalledWith(true);
    finger('pointerup', 1, 230, 300, window);
    expect(panning).toHaveBeenLastCalledWith(false);
  });
});
