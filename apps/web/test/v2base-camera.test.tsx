import { act, cleanup, render } from '@testing-library/react';
import { type Ref } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

/**
 * THE CAMERA MUST SURVIVE A RE-RENDER (owner 2026-12-02: "bir yere tıkladığımda ekran öylece kalıyor"). A new
 * `position` or `zoom` prop would put the camera back under the player's finger; and one listener set owns the
 * pointers for the life of the scene, whatever re-renders around it.
 */
const seen = vi.hoisted(() => ({ position: [] as unknown[], fov: [] as unknown[], rotation: [] as unknown[] }));
const screen = vi.hoisted(() => ({ size: { width: 350, height: 740 }, tell: new Set<() => void>() }));
const pane = vi.hoisted((): { current: HTMLElement | null; camera: unknown } => ({ current: null, camera: null }));
const get = vi.hoisted(() => () => ({ size: screen.size, events: { connected: pane.current }, gl: { domElement: pane.current?.firstElementChild } }));
/** The rig's frame step, run by hand (`frames`) where a test needs time to pass. */
const frame = vi.hoisted((): { step: ((state: unknown, dt: number) => void) | null; now: number } => ({ step: null, now: 0 }));
vi.mock('@react-three/fiber', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useFrame: (step: (state: unknown, dt: number) => void) => { frame.step = step; },
    useThree: (pick: (s: unknown) => unknown) => {
      const size = useSyncExternalStore((cb) => { screen.tell.add(cb); return () => screen.tell.delete(cb); }, () => screen.size);
      return pick({ size, get });
    },
  };
});
vi.mock('@react-three/drei', async () => {
  const { useImperativeHandle } = await import('react');
  return {
    PerspectiveCamera: (p: { ref?: Ref<unknown>; position: unknown; fov: unknown; rotation: unknown }) => {
      seen.position.push(p.position); seen.fov.push(p.fov); seen.rotation.push(p.rotation);
      useImperativeHandle(p.ref, () => pane.camera, []);
      return null;
    },
  };
});
const { CameraRig } = await import('../src/v2base/CameraRig.js');
const { FOV_Y, ISO, tacticalPose } = await import('../src/v2base/cameraView.js');
const { FIELD_REACH } = await import('../src/v2base/terrain.js');

function open(hands = { current: {} }, pose = ISO, turned?: (away: boolean) => void) {
  const box = document.createElement('div');
  box.appendChild(document.createElement('canvas'));
  document.body.appendChild(box);
  pane.current = box;
  pane.camera = new THREE.PerspectiveCamera();
  return render(<CameraRig hands={hands} pose={pose} {...(turned ? { turned } : {})} />);
}
const cam = () => { if (pane.camera instanceof THREE.PerspectiveCamera) return pane.camera; throw new Error('no camera'); };
const finger = (type: string, id: number, x: number, y: number, target: EventTarget = pane.current!.firstElementChild!) => {
  act(() => { target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }), { pointerId: id, pointerType: 'touch' })); });
};
const mouse = (type: string, x: number, y: number, button: number, target: EventTarget = pane.current!.firstElementChild!) => {
  act(() => { target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button }), { pointerId: 9, pointerType: 'mouse' })); });
};
/** The camera's own look: how far down from the horizon, which way round, and how far its right leans off level. */
const look = () => {
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(cam().quaternion);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam().quaternion);
  return { pitch: Math.asin(-forward.y), yaw: Math.atan2(-forward.x, -forward.z), roll: right.y };
};
/** Two fingers side by side, dragged up (dy < 0) or down together, in a phone's small steps (one finger at a time). */
const shove = (dy: number) => {
  finger('pointerdown', 1, 120, 400);
  finger('pointerdown', 2, 230, 400);
  const steps = Math.ceil(Math.abs(dy) / 6);
  for (let k = 1; k <= steps; k++) { finger('pointermove', 1, 120, 400 + (dy * k) / steps); finger('pointermove', 2, 230, 400 + (dy * k) / steps); }
  finger('pointerup', 1, 120, 400 + dy, window);
  finger('pointerup', 2, 230, 400 + dy, window);
};
/** A second of the game's frames (60 of them), the clock going with them. */
const frames = (seconds = 1) => {
  for (let i = 0; i < seconds * 60; i++) { frame.now += 1000 / 60; act(() => { frame.step?.({}, 1 / 60); }); }
};
beforeEach(() => { vi.spyOn(performance, 'now').mockImplementation(() => frame.now); });
/** Two fingers on either side of the middle twisted round it by `deg` degrees, then let go. */
const twist = (deg: number) => {
  finger('pointerdown', 1, 100, 370);
  finger('pointerdown', 2, 250, 370);
  const steps = 8;
  for (let k = 1; k <= steps; k++) {
    const a = ((deg * Math.PI) / 180) * (k / steps);
    finger('pointermove', 1, 175 - 75 * Math.cos(a), 370 - 75 * Math.sin(a));
    finger('pointermove', 2, 175 + 75 * Math.cos(a), 370 + 75 * Math.sin(a));
  }
  finger('pointerup', 1, 0, 0, window);
  finger('pointerup', 2, 0, 0, window);
};
/** Two fingers spread apart (`k` > 1) or pinched together about the middle. */
const spread = (k: number) => {
  finger('pointerdown', 1, 135, 370);
  finger('pointerdown', 2, 215, 370);
  for (let i = 1; i <= 8; i++) { const r = 40 * (1 + ((k - 1) * i) / 8); finger('pointermove', 1, 175 - r, 370); finger('pointermove', 2, 175 + r, 370); }
  finger('pointerup', 1, 0, 0, window);
  finger('pointerup', 2, 0, 0, window);
};
afterEach(() => { cleanup(); pane.current?.remove(); seen.position.length = 0; seen.fov.length = 0; seen.rotation.length = 0; screen.size = { width: 350, height: 740 }; });
const resize = (width: number) => { act(() => { screen.size = { width, height: 740 }; screen.tell.forEach((cb) => { cb(); }); }); };

describe('v2 base camera', () => {
  it('gives its camera the same place, turn and lens on every render', () => {
    open();
    resize(360);
    resize(390);
    for (const list of [seen.position, seen.rotation, seen.fov]) {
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
    const before = { p: cam().position.clone(), q: cam().quaternion.clone() };
    finger('pointerdown', 2, 260, 500);
    finger('pointermove', 2, 260, 500);
    expect(cam().position.distanceTo(before.p)).toBeCloseTo(0);
    expect(cam().quaternion.angleTo(before.q)).toBeCloseTo(0);
  });

  /** Owner 2026-12-08 (chat, C7): "zoom out sınırına ulaşınca galaksi ekranına otomatik geçişi kapatalım. Bottom menüdeki buton ile yapılsın." */
  it('pulling out past the furthest view holds there: the base is never left by a pinch', () => {
    const away = vi.fn<() => void>();
    const tap = vi.fn<(at: { wx: number; wz: number }) => void>();
    open({ current: Object.assign({ tap }, { away }) });
    const wheel = () => { act(() => { pane.current!.firstElementChild!.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 400, clientX: 175, clientY: 370 })); }); };
    for (let i = 0; i < 12; i++) wheel();
    const furthest = cam().position.clone();
    for (let i = 0; i < 30; i++) wheel();
    expect(away).not.toHaveBeenCalled();
    expect(cam().position.distanceTo(furthest)).toBeCloseTo(0, 6);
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

  /** Owner 2026-12-09: "normal 3 boyutlu oyunlarda nasılsa öyle": a perspective eye, upright whatever it does. */
  it('is a perspective eye with a strategy game\'s narrow lens, coming down to the base at its isometric angle', () => {
    open();
    frames();
    expect(seen.fov[0]).toBe(FOV_Y);
    expect(look().pitch).toBeCloseTo(ISO.pitch, 6);
    expect(look().roll).toBeCloseTo(0, 6);
  });

  /** Owner 2026-12-09 night: one fixed isometric angle; two fingers turn the base round, and it stays where let go. */
  it('keeps the isometric angle coming in and going out; two fingers dragged up together never tilt it', () => {
    open();
    frames();
    expect(look().pitch).toBeCloseTo(ISO.pitch, 6);
    spread(1.8);
    frames();
    expect(look().pitch).toBeCloseTo(ISO.pitch, 6);
    shove(-120);
    frames();
    expect(look().pitch).toBeCloseTo(ISO.pitch, 6);
    spread(0.4);
    spread(0.4);
    frames();
    expect(look().pitch).toBeCloseTo(ISO.pitch, 6);
    expect(look().roll).toBeCloseTo(0, 6);
  });

  it('a twist turns the base by as much as the fingers turned, it stays there when let go, and says it is turned away', () => {
    const turned = vi.fn();
    open({ current: {} }, ISO, turned);
    frames();
    twist(40);
    const let_go = look().yaw;
    expect(Math.abs(let_go - ISO.yaw)).toBeGreaterThan(0.3);
    frames(2);
    expect(look().yaw).toBeCloseTo(let_go, 6);
    expect(look().pitch).toBeCloseTo(ISO.pitch, 6);
    expect(turned).toHaveBeenLastCalledWith(true);
  });

  it('turned away, `home` brings the base back round to its first facing and says so', () => {
    const turned = vi.fn();
    const hands = { current: {} };
    const view = open(hands, ISO, turned);
    twist(80);
    frames();
    expect(look().yaw).not.toBeCloseTo(ISO.yaw, 2);
    view.rerender(<CameraRig hands={hands} pose={ISO} turned={turned} home={1} />);
    frames();
    expect(look().yaw).toBeCloseTo(ISO.yaw, 6);
    expect(turned).toHaveBeenLastCalledWith(false);
  });

  it('turned and pinched far out, it is still upright: no tumble, no roll', () => {
    open();
    spread(0.3);
    twist(80);
    frames();
    expect(Number.isFinite(look().yaw)).toBe(true);
    expect(Math.abs(look().roll)).toBeLessThan(1e-6);
  });

  it('a desk\'s right button turns the base dragged across, never tilts it, and it stays where let go', () => {
    open();
    frames();
    const before = look();
    mouse('pointerdown', 175, 370, 2);
    mouse('pointermove', 235, 370, 2);
    expect(look().yaw).not.toBeCloseTo(before.yaw, 2);
    mouse('pointermove', 235, 300, 2);
    expect(look().pitch).toBeCloseTo(before.pitch, 6);
    const let_go = look().yaw;
    mouse('pointerup', 235, 300, 2, window);
    frames();
    expect(look().yaw).toBeCloseTo(let_go, 6);
  });

  it('on a battle\'s field, seen square on, fingers neither turn nor tilt the view (owner 2026-12-08)', () => {
    open({ current: {} }, tacticalPose('S'));
    const before = cam().quaternion.clone();
    shove(-120);
    expect(cam().quaternion.angleTo(before)).toBeCloseTo(0, 6);
  });
});

describe('the camera a clip is filmed with', () => {
  it('stands where it is told from the first frame, without a landing, a glide or a turn', () => {
    const box = document.createElement('div');
    box.appendChild(document.createElement('canvas'));
    document.body.appendChild(box);
    pane.current = box;
    pane.camera = new THREE.PerspectiveCamera();
    const pose = tacticalPose('S');
    render(<CameraRig still hands={{ current: {} }} pose={pose} reach={FIELD_REACH} focus={{ x: 4, z: 60, zoom: 9 }} />);
    const at = cam().position.clone(), first = look();
    expect(first.pitch).toBeCloseTo(pose.pitch, 5);
    act(() => { for (let i = 0; i < 30; i++) frame.step?.({}, 1 / 30); });
    expect(cam().position.distanceTo(at)).toBeLessThan(1e-6);
    expect(look().pitch).toBeCloseTo(first.pitch, 6);
  });
});
