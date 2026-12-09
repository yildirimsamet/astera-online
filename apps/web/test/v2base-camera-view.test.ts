import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BASE_SIDES, MEYDAN, fieldToWorld } from '@astera/rules/siege2d';
import { ISO, TURN_MS, baseGrade, groundAt, atHeight, panned, paintedSeen, pinched, tacticalPose, turnable, turnedToward, turning, twisted, type Pose, type View } from '../src/v2base/cameraView.js';
import { FIELD } from '../src/v2base/terrain.js';

/** The base's camera as numbers: the ground under a finger stays under that finger through pans and pinches. */
const SIZE = { width: 350, height: 740 };
const view: View = { x: 0, z: 0, zoom: 20, pose: ISO };
const RANGE = { min: 10, max: 40 };
const near = (a: { wx: number; wz: number }, b: { wx: number; wz: number }) => { expect(a.wx).toBeCloseTo(b.wx, 6); expect(a.wz).toBeCloseTo(b.wz, 6); };

/** The real camera of CameraRig, looking at (vx, vz) on the ground from its pose. */
function camOf(v: View): THREE.OrthographicCamera {
  const { yaw, pitch } = v.pose;
  const eye = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(80);
  const cam = new THREE.OrthographicCamera(-SIZE.width / 2, SIZE.width / 2, SIZE.height / 2, -SIZE.height / 2, -300, 600);
  cam.position.set(eye.x + v.x, eye.y, eye.z + v.z);
  cam.lookAt(v.x, 0, v.z);
  cam.zoom = v.zoom;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}
const seen = (v: View, world: THREE.Vector3): { x: number; y: number } => {
  const p = world.clone().project(camOf(v));
  return { x: (p.x * SIZE.width) / 2 + SIZE.width / 2, y: SIZE.height / 2 - (p.y * SIZE.height) / 2 };
};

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

/** A ship flies above its shadow: the finger on its hull is a point on the plane at hull height (owner 2026-12-07). */
describe('v2 base view, a finger on a hull', () => {

  it('at height 0 it is the ground under the finger', () => {
    near(atHeight(groundAt(view, SIZE, 120, 300), 0, ISO), groundAt(view, SIZE, 120, 300));
  });

  it('a hull drawn at (x, h, z) is found at (x, z), where the plain ground reading is off by about 1.4 h up the screen', () => {
    const v: View = { x: 3, z: -2, zoom: 24, pose: ISO };
    const hull = new THREE.Vector3(7, 2.3, 1.5);
    const finger = seen(v, hull);
    near(atHeight(groundAt(v, SIZE, finger.x, finger.y), 2.3, ISO), { wx: 7, wz: 1.5 });
    const plain = groundAt(v, SIZE, finger.x, finger.y);
    // Its shadow is nearer the eye: both axes of the plain reading sit 2.3 beyond it.
    expect(plain.wx - 7).toBeCloseTo(-2.3, 6);
    expect(plain.wz - 1.5).toBeCloseTo(-2.3, 6);
  });

  it('holds through zoom and pan', () => {
    for (const v of [{ x: -9, z: 4, zoom: 11, pose: ISO }, { x: 0, z: 0, zoom: 40, pose: ISO }]) {
      const finger = seen(v, new THREE.Vector3(-4, 2.3, 6));
      near(atHeight(groundAt(v, SIZE, finger.x, finger.y), 2.3, ISO), { wx: -4, wz: 6 });
    }
  });
});

/** Savaş kalbi §10.3 A: on a field the camera turns so the fight runs up the phone, the attacker's strip at the bottom. */
describe('v2 battle view, the tactical camera', () => {
  const tile = (side: (typeof BASE_SIDES)[number], x: number, y: number) => {
    const at = fieldToWorld(side, x, y);
    return new THREE.Vector3(at.x - FIELD, 0, at.y - FIELD);
  };

  it('on every field the depth runs straight up the screen: the attacker’s strip below, the home side above, across left to right', () => {
    for (const side of BASE_SIDES) {
      const pose = tacticalPose(side);
      const mid = tile(side, MEYDAN.width / 2, MEYDAN.depth / 2);
      const v: View = { x: mid.x, z: mid.z, zoom: 9, pose };
      const theirs = seen(v, tile(side, MEYDAN.width / 2, MEYDAN.deploy / 2));
      const ours = seen(v, tile(side, MEYDAN.width / 2, MEYDAN.depth - MEYDAN.deploy / 2));
      expect(ours.y, side).toBeGreaterThan(theirs.y + 100);
      expect(ours.x, side).toBeCloseTo(theirs.x, 6);
      const left = seen(v, tile(side, 0, MEYDAN.depth / 2)), right = seen(v, tile(side, MEYDAN.width, MEYDAN.depth / 2));
      expect(right.x - left.x, side).toBeCloseTo(MEYDAN.width * 9, 4);
      expect(right.y, side).toBeCloseTo(left.y, 6);
      expect(pose.pitch).toBeGreaterThan(ISO.pitch);
    }
  });

  it('a finger finds the ground and a hull under it, through pans and pinches, in any pose', () => {
    const poses: Pose[] = [ISO, ...BASE_SIDES.map(tacticalPose), { yaw: 0.3, pitch: 0.8 }];
    for (const pose of poses) {
      for (const v of [{ x: -9, z: 4, zoom: 11, pose }, { x: 2, z: 30, zoom: 26, pose }]) {
        const ground = new THREE.Vector3(5, 0, -3);
        const f = seen(v, ground);
        near(groundAt(v, SIZE, f.x, f.y), { wx: 5, wz: -3 });
        const hull = seen(v, new THREE.Vector3(-4, 2.3, 6));
        near(atHeight(groundAt(v, SIZE, hull.x, hull.y), 2.3, pose), { wx: -4, wz: 6 });
        const under = groundAt(v, SIZE, 100, 200);
        near(groundAt(panned(v, 40, -25), SIZE, 140, 175), under);
        const pinch = pinched(v, SIZE, RANGE, { factor: 1.3, x: 120, y: 500, dx: 10, dy: -20 });
        near(groundAt(pinch, SIZE, 130, 480), groundAt(v, SIZE, 120, 500));
        expect(pinch.pose).toBe(pose);
      }
    }
  });

  it('turns the short way round, and arrives', () => {
    const west = tacticalPose('W'), north = tacticalPose('N');
    const half = turnedToward(ISO, west, 0.5);
    expect(half.yaw).toBeCloseTo((ISO.yaw + west.yaw) / 2, 6);
    expect(half.pitch).toBeCloseTo((ISO.pitch + west.pitch) / 2, 6);
    // 45° to 180°: 135° on, not 225° back.
    expect(turnedToward(ISO, north, 0.5).yaw).toBeCloseTo(ISO.yaw + (3 * Math.PI) / 8, 6);
    expect(turnedToward({ yaw: Math.PI - 0.1, pitch: 1 }, { yaw: -Math.PI + 0.1, pitch: 1 }, 0.5).yaw % (2 * Math.PI)).toBeCloseTo(Math.PI, 6);
    expect(turnedToward(ISO, west, 1)).toEqual(west);
  });

  it('a turn takes TURN_MS, eased: slow away, slow in, so the painted base fades over its first quarter', () => {
    const west = tacticalPose('W');
    expect(turning(ISO, west, 0)).toEqual(ISO);
    expect(turning(ISO, west, TURN_MS)).toBe(west);
    expect(turning(ISO, west, TURN_MS * 2)).toBe(west);
    const mid = turning(ISO, west, TURN_MS / 2);
    expect(mid.yaw).toBeCloseTo((ISO.yaw + west.yaw) / 2, 6);
    const early = turning(ISO, west, TURN_MS * 0.1);
    expect(Math.abs(early.yaw - ISO.yaw)).toBeLessThan(Math.abs(west.yaw - ISO.yaw) * 0.05);
    const back = (q: { yaw: number; pitch: number }) => ({ x: Math.sin(q.yaw) * Math.cos(q.pitch), y: Math.sin(q.pitch), z: Math.cos(q.yaw) * Math.cos(q.pitch) });
    // Still partly there a sixth of a second in: a fade, not a pop.
    expect(paintedSeen(back(turning(ISO, west, 160)))).toBeGreaterThan(0.2);
    expect(paintedSeen(back(turning(ISO, west, TURN_MS / 2)))).toBe(0);
  });

  it('the painted base is seen only from its own angle: whole at the base’s pose, gone on every field', () => {
    const back = (p: Pose) => ({ x: Math.sin(p.yaw) * Math.cos(p.pitch), y: Math.sin(p.pitch), z: Math.cos(p.yaw) * Math.cos(p.pitch) });
    expect(paintedSeen(back(ISO))).toBeCloseTo(1, 6);
    for (const side of BASE_SIDES) expect(paintedSeen(back(tacticalPose(side))), side).toBe(0);
    const steps = [0, 0.05, 0.1, 0.2, 0.4].map((k) => paintedSeen(back(turnedToward(ISO, tacticalPose('W'), k))));
    for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeLessThanOrEqual(steps[i - 1]!);
    expect(steps[1]!).toBeGreaterThan(0);
  });
});

/** Owner 2026-12-08: "savaşın filo vs filo aşaması hariç üs üzerinde ekranı döndürebilmeliyim". */
describe('v2 base view, turned by two fingers', () => {
  const size = { width: 350, height: 760 };
  const view: View = { x: 3, z: -2, zoom: 20, pose: ISO };
  it('turns round the point between the fingers: the ground there stays under them', () => {
    const before = groundAt(view, size, 120, 300);
    const after = groundAt(twisted(view, size, 0.6, 120, 300), size, 120, 300);
    expect(after.wx).toBeCloseTo(before.wx, 6);
    expect(after.wz).toBeCloseTo(before.wz, 6);
  });
  it('the ground turns with the fingers: a spot under one finger is under it after the twist', () => {
    const turn = 0.5;
    const spot = groundAt(view, size, 220, 300);
    const next = twisted(view, size, turn, 120, 300);
    // The finger went round the middle (120, 300) by `turn` on the screen (y down: clockwise on screen is +).
    const fx = 120 + 100 * Math.cos(turn), fy = 300 + 100 * Math.sin(turn);
    // Tilted, the ground is squashed up the screen, so it follows the finger closely, not exactly; but it goes its way round.
    const near = (p: { wx: number; wz: number }) => Math.hypot(p.wx - spot.wx, p.wz - spot.wz);
    const along = near(groundAt(next, size, fx, fy));
    const against = near(groundAt(next, size, fx, 300 - 100 * Math.sin(turn)));
    expect(along).toBeLessThan(against / 2);
    expect(next.pose.pitch).toBe(ISO.pitch);
  });
  it('the base and its siege turn; a field seen square on does not', () => {
    expect(turnable(ISO)).toBe(true);
    expect(turnable({ yaw: 2, pitch: ISO.pitch })).toBe(true);
    for (const side of BASE_SIDES) expect(turnable(tacticalPose(side))).toBe(false);
  });
  it('the ground keeps the base\'s own colours whichever way it is turned; only a field\'s steep look takes the battle grade', () => {
    expect(baseGrade(ISO)).toBe(1);
    expect(baseGrade({ yaw: 2.4, pitch: ISO.pitch })).toBe(1);
    expect(baseGrade(tacticalPose('S'))).toBe(0);
  });
});
