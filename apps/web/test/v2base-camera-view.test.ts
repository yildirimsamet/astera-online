import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AWAY_AT, groundAt, atHeight, panned, pinched, type View, pullAway } from '../src/v2base/cameraView.js';

/** The base's camera as numbers: the ground under a finger stays under that finger through pans and pinches. */
const SIZE = { width: 350, height: 740 };
const view: View = { x: 0, z: 0, zoom: 20 };
const RANGE = { min: 10, max: 40 };
const near = (a: { wx: number; wz: number }, b: { wx: number; wz: number }) => { expect(a.wx).toBeCloseTo(b.wx, 6); expect(a.wz).toBeCloseTo(b.wz, 6); };

describe('v2 base view', () => {
  it('the middle of the screen looks at the view’s own place', () => {
    near(groundAt({ ...view, x: 3, z: -2 }, SIZE, 175, 370), { wx: 3, wz: -2 });
  });

  it('right on the screen is the field’s right corner, down is nearer the eye', () => {
    const right = groundAt(view, SIZE, 275, 370);
    expect(right.wx).toBeGreaterThan(0);
    expect(right.wz).toBeCloseTo(-right.wx, 6);
    const down = groundAt(view, SIZE, 175, 470);
    expect(down.wx).toBeGreaterThan(0);
    expect(down.wz).toBeCloseTo(down.wx, 6);
  });

  it('a pan carries the ground with the finger', () => {
    const under = groundAt(view, SIZE, 100, 200);
    near(groundAt(panned(view, 40, -25), SIZE, 140, 175), under);
  });

  it('a pinch keeps what was between the fingers between them, however far the fingers also travelled', () => {
    const under = groundAt(view, SIZE, 90, 600);
    const next = pinched(view, SIZE, RANGE, { factor: 1.4, x: 90, y: 600, dx: 12, dy: -30 });
    expect(next.zoom).toBeCloseTo(28);
    near(groundAt(next, SIZE, 102, 570), under);
  });

  it('a pinch past the nearest or farthest stops there and still holds the ground', () => {
    const under = groundAt(view, SIZE, 90, 600);
    const next = pinched(view, SIZE, RANGE, { factor: 9, x: 90, y: 600, dx: 0, dy: 0 });
    expect(next.zoom).toBe(40);
    near(groundAt(next, SIZE, 90, 600), under);
  });
});

/** Owner 2026-12-03, item 5: the galaxy lies past the base's furthest view. */
describe('pulling out past the furthest view', () => {
  it('counts only a pinch out that the zoom can no longer answer, and starts over when it can', () => {
    let pull = pullAway(1, false, 0.5);
    expect(pull).toBe(1);
    pull = pullAway(pull, true, 0.9);
    pull = pullAway(pull, true, 0.9);
    expect(pull).toBeCloseTo(0.81);
    expect(pull > AWAY_AT).toBe(true);
    expect(pullAway(pull, true, 0.8) <= AWAY_AT).toBe(true);
    expect(pullAway(pull, false, 1.1)).toBe(1);
    expect(pullAway(pull, true, 1.05)).toBe(1);
  });
});

/** A ship flies above its shadow: the finger on its hull is a point on the plane at hull height (owner 2026-12-07). */
describe('v2 base view, a finger on a hull', () => {
  const YAW = Math.PI / 4;
  const PITCH = Math.atan(1 / Math.SQRT2);
  /** The real camera of CameraRig, looking at (vx, vz) on the ground. */
  const seen = (v: View, world: THREE.Vector3): { x: number; y: number } => {
    const eye = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).multiplyScalar(80);
    const cam = new THREE.OrthographicCamera(-SIZE.width / 2, SIZE.width / 2, SIZE.height / 2, -SIZE.height / 2, -300, 600);
    cam.position.set(eye.x + v.x, eye.y, eye.z + v.z);
    cam.lookAt(v.x, 0, v.z);
    cam.zoom = v.zoom;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    const p = world.clone().project(cam);
    return { x: (p.x * SIZE.width) / 2 + SIZE.width / 2, y: SIZE.height / 2 - (p.y * SIZE.height) / 2 };
  };

  it('at height 0 it is the ground under the finger', () => {
    near(atHeight(groundAt(view, SIZE, 120, 300), 0), groundAt(view, SIZE, 120, 300));
  });

  it('a hull drawn at (x, h, z) is found at (x, z), where the plain ground reading is off by about 1.4 h up the screen', () => {
    const v: View = { x: 3, z: -2, zoom: 24 };
    const hull = new THREE.Vector3(7, 2.3, 1.5);
    const finger = seen(v, hull);
    near(atHeight(groundAt(v, SIZE, finger.x, finger.y), 2.3), { wx: 7, wz: 1.5 });
    const plain = groundAt(v, SIZE, finger.x, finger.y);
    // Its shadow is nearer the eye: both axes of the plain reading sit 2.3 beyond it.
    expect(plain.wx - 7).toBeCloseTo(-2.3, 6);
    expect(plain.wz - 1.5).toBeCloseTo(-2.3, 6);
  });

  it('holds through zoom and pan', () => {
    for (const v of [{ x: -9, z: 4, zoom: 11 }, { x: 0, z: 0, zoom: 40 }]) {
      const finger = seen(v, new THREE.Vector3(-4, 2.3, 6));
      near(atHeight(groundAt(v, SIZE, finger.x, finger.y), 2.3), { wx: -4, wz: 6 });
    }
  });
});
