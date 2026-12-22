import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BASE_SIDES, MEYDAN, fieldToWorld } from '@astera/rules/siege2d';
import {
  FOV_Y, ISO, MAX_PITCH, MIN_EYE, MIN_PITCH, TURN_MS, atHeight, distanceOf, eyeOf, gradeStep, groundAt, panned, paintedSeen,
  pinched, screenOf, sightOf, steady, tacticalPose, turnable, turnedAway, turnedToward, turning, twisted, type Pose, type View,
} from '../src/v2base/cameraView.js';
import { FIELD } from '../src/v2base/terrain.js';

/**
 * The base's camera as numbers (owner 2026-12-09: a true 3D camera, "normal 3 boyutlu oyunlarda nasılsa"): perspective,
 * the ground under a finger stays under that finger through pans, pinches, turns and tilts.
 */
const SIZE = { width: 350, height: 740 };
const view: View = { x: 0, z: 0, zoom: 20, pose: ISO };
const RANGE = { min: 10, max: 40 };
const near = (a: { wx: number; wz: number }, b: { wx: number; wz: number }, digits = 6) => { expect(a.wx).toBeCloseTo(b.wx, digits); expect(a.wz).toBeCloseTo(b.wz, digits); };

/** three.js's own perspective camera, put where the view says by its own lookAt: the oracle the numbers are checked against. */
function camOf(v: View): THREE.PerspectiveCamera {
  const eye = eyeOf(v, SIZE);
  const cam = new THREE.PerspectiveCamera(FOV_Y, SIZE.width / SIZE.height, 0.1, 5000);
  cam.position.set(eye.x, eye.y, eye.z);
  // The screen's up, so lookAt is well made straight down too: towards the far ground, tipped by the pitch.
  const { yaw, pitch } = v.pose;
  cam.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
  cam.lookAt(v.x, 0, v.z);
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

  it('at the place it looks at, a tile across is `zoom` pixels, at any tilt', () => {
    for (const pitch of [MIN_PITCH, ISO.pitch, 1.2, MAX_PITCH]) {
      const v: View = { x: 4, z: 1, zoom: 23, pose: { yaw: 0.7, pitch } };
      const a = screenOf(v, SIZE, { x: 4 - 0.5 * Math.cos(0.7), y: 0, z: 1 + 0.5 * Math.sin(0.7) });
      const b = screenOf(v, SIZE, { x: 4 + 0.5 * Math.cos(0.7), y: 0, z: 1 - 0.5 * Math.sin(0.7) });
      expect(b.x - a.x).toBeCloseTo(23, 6);
      expect(b.y).toBeCloseTo(a.y, 6);
    }
  });

  it('is a true perspective: the flat ground recedes, equal steps of it shrink as they go away', () => {
    const v: View = { x: 0, z: 0, zoom: 14, pose: { yaw: 0, pitch: 0.35 } };
    const near1 = screenOf(v, SIZE, { x: 0, y: 0, z: 22 }), near2 = screenOf(v, SIZE, { x: 0, y: 0, z: 20 });
    const far1 = screenOf(v, SIZE, { x: 0, y: 0, z: -20 }), far2 = screenOf(v, SIZE, { x: 0, y: 0, z: -22 });
    expect(near1.y - near2.y).toBeGreaterThan((far1.y - far2.y) * 1.2);
    // Two parallel lines going away come together towards the horizon.
    const wideNear = screenOf(v, SIZE, { x: 3, y: 0, z: 20 }).x - screenOf(v, SIZE, { x: -3, y: 0, z: 20 }).x;
    const wideFar = screenOf(v, SIZE, { x: 3, y: 0, z: -20 }).x - screenOf(v, SIZE, { x: -3, y: 0, z: -20 }).x;
    expect(wideNear).toBeGreaterThan(wideFar * 1.2);
  });

  it('matches three.js’s own camera: every ground point is found back under its pixel, in any pose', () => {
    const poses: Pose[] = [ISO, { yaw: 2.2, pitch: MIN_PITCH + 0.05 }, { yaw: -1, pitch: 1.4 }, ...BASE_SIDES.map(tacticalPose)];
    for (const pose of poses) {
      for (const v of [{ x: -9, z: 4, zoom: 11, pose }, { x: 2, z: 30, zoom: 26, pose }]) {
        for (const g of [new THREE.Vector3(5, 0, -3), new THREE.Vector3(-2, 0, 1)]) {
          const f = seen(v, g);
          near(groundAt(v, SIZE, f.x, f.y), { wx: g.x, wz: g.z }, 4);
          const back = screenOf(v, SIZE, g);
          expect(back.x).toBeCloseTo(f.x, 4);
          expect(back.y).toBeCloseTo(f.y, 4);
        }
      }
    }
  });

  it('a finger above the horizon reads a far point ahead of the eye, never one behind it', () => {
    const v: View = { x: 0, z: 0, zoom: 12, pose: { yaw: 0.4, pitch: MIN_PITCH } };
    const eye = eyeOf(v, SIZE);
    const sky = groundAt(v, SIZE, 175, 5);
    const ahead = (sky.wx - eye.x) * -Math.sin(0.4) + (sky.wz - eye.z) * -Math.cos(0.4);
    expect(ahead).toBeGreaterThan(distanceOf(v, SIZE));
    expect(Number.isFinite(sky.wx) && Number.isFinite(sky.wz)).toBe(true);
  });

  it('a pan carries the ground with the finger, near or far', () => {
    for (const pose of [ISO, { yaw: 1.1, pitch: 0.2 }]) {
      const v: View = { ...view, pose };
      for (const [x, y] of [[100, 200], [200, 650]] as const) {
        const under = groundAt(v, SIZE, x, y);
        near(groundAt(panned(v, SIZE, x, y, 40, -25), SIZE, x + 40, y - 25), under);
      }
    }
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

/**
 * Owner 2026-12-09 night: the base is seen at one fixed isometric angle; two fingers only turn it round, and it stays
 * where it is let go. The compass shows while it is turned away from its first facing.
 */
describe('v2 base view, fixed angle', () => {
  const deg = (d: number) => (d * Math.PI) / 180;
  it('looks down at 55°, from the base\'s corner (owner 2026-12-09: 60° tried, then "55 derece yapalım")', () => {
    expect(ISO.pitch).toBeCloseTo(deg(55), 6);
    expect(ISO.yaw).toBeCloseTo(Math.PI / 4, 6);
  });

  it('a base turned less than a degree either way, or whole turns round, faces its first way; more is turned away', () => {
    expect(turnedAway(0)).toBe(false);
    expect(turnedAway(0.01)).toBe(false);
    expect(turnedAway(-0.01)).toBe(false);
    expect(turnedAway(2 * Math.PI)).toBe(false);
    expect(turnedAway(-4 * Math.PI + 0.005)).toBe(false);
    expect(turnedAway(0.1)).toBe(true);
    expect(turnedAway(Math.PI)).toBe(true);
    expect(turnedAway(-Math.PI / 2)).toBe(true);
  });

  it('the eye stays inside 8°–90° and above the roofs: close in, the lowest tilt rises', () => {
    expect(MIN_PITCH).toBeCloseTo(deg(8), 6);
    expect(MAX_PITCH).toBeCloseTo(deg(90), 6);
    const close: View = { ...view, zoom: 90, pose: { yaw: 0, pitch: MIN_PITCH } };
    const held = steady(close, SIZE);
    expect(eyeOf(held, SIZE).y).toBeCloseTo(MIN_EYE, 4);
    expect(held.pose.pitch).toBeGreaterThan(MIN_PITCH);
    const far: View = { ...view, zoom: 6, pose: { yaw: 0, pitch: MIN_PITCH } };
    expect(steady(far, SIZE).pose.pitch).toBe(MIN_PITCH);
  });

  it('straight down, the screen is a plain map turned by the yaw, with no tumble', () => {
    const v: View = { x: 0, z: 0, zoom: 20, pose: { yaw: 0, pitch: MAX_PITCH } };
    near(groundAt(v, SIZE, 175, 270), { wx: 0, wz: -5 });
    near(groundAt(v, SIZE, 275, 370), { wx: 5, wz: 0 });
  });
});

/** A tap finds the thing standing in its line of sight: from the ground point back up to the eye, one per pixel. */
describe('v2 base view, a line of sight', () => {
  it('runs from the ground under the finger up to the eye', () => {
    const v: View = { x: 2, z: 1, zoom: 18, pose: { yaw: 1.2, pitch: 0.4 } };
    const at = groundAt(v, SIZE, 60, 650), eye = eyeOf(v, SIZE);
    const s = sightOf({ ...at, eye });
    const d = Math.hypot(eye.x - at.wx, eye.y, eye.z - at.wz);
    expect(s.x).toBeCloseTo((eye.x - at.wx) / d, 9);
    expect(s.y).toBeCloseTo(eye.y / d, 9);
    expect(s.z).toBeCloseTo((eye.z - at.wz) / d, 9);
    // A point part way up that line is drawn on the same pixel.
    const p = screenOf(v, SIZE, { x: at.wx + s.x * 3, y: s.y * 3, z: at.wz + s.z * 3 });
    expect(p.x).toBeCloseTo(60, 4);
    expect(p.y).toBeCloseTo(650, 4);
  });
});

/** A ship flies above its shadow: the finger on its hull is a point on the plane at hull height (owner 2026-12-07). */
describe('v2 base view, a finger on a hull', () => {
  it('at height 0 it is the ground under the finger', () => {
    const eye = eyeOf(view, SIZE);
    near(atHeight(groundAt(view, SIZE, 120, 300), 0, eye), groundAt(view, SIZE, 120, 300));
  });

  it('a hull drawn at (x, h, z) is found at (x, z); the plain ground reading lies beyond it, away from the eye', () => {
    const v: View = { x: 3, z: -2, zoom: 24, pose: ISO };
    const finger = seen(v, new THREE.Vector3(7, 2.3, 1.5));
    const plain = groundAt(v, SIZE, finger.x, finger.y);
    near(atHeight(plain, 2.3, eyeOf(v, SIZE)), { wx: 7, wz: 1.5 }, 4);
    const eye = eyeOf(v, SIZE);
    expect(Math.hypot(plain.wx - eye.x, plain.wz - eye.z)).toBeGreaterThan(Math.hypot(7 - eye.x, 1.5 - eye.z));
  });

  it('holds through zoom, pan and turn', () => {
    for (const v of [{ x: -9, z: 4, zoom: 11, pose: ISO }, { x: 0, z: 0, zoom: 40, pose: { yaw: 2, pitch: 0.5 } }]) {
      const finger = seen(v, new THREE.Vector3(-4, 2.3, 6));
      near(atHeight(groundAt(v, SIZE, finger.x, finger.y), 2.3, eyeOf(v, SIZE)), { wx: -4, wz: 6 }, 4);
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
      expect(ours.x, side).toBeCloseTo(theirs.x, 4);
      const left = seen(v, tile(side, 0, MEYDAN.depth / 2)), right = seen(v, tile(side, MEYDAN.width, MEYDAN.depth / 2));
      expect(right.x - left.x, side).toBeCloseTo(MEYDAN.width * 9, 3);
      expect(right.y, side).toBeCloseTo(left.y, 4);
      expect(pose.pitch).toBeGreaterThan(ISO.pitch);
    }
  });

  it('watches every battle from 85°, a touch off straight above, leaning from the attacker’s side (owner 2026-12-22)', () => {
    for (const side of BASE_SIDES) {
      expect(tacticalPose(side).pitch, side).toBeCloseTo((85 * Math.PI) / 180, 9);
      // The near end of the field is the attacker's: a tile there is wider than one at the home side.
      const mid = tile(side, MEYDAN.width / 2, MEYDAN.depth / 2);
      const v: View = { x: mid.x, z: mid.z, zoom: 9, pose: tacticalPose(side) };
      const wide = (y: number) => seen(v, tile(side, MEYDAN.width, y)).x - seen(v, tile(side, 0, y)).x;
      expect(wide(MEYDAN.depth), side).toBeGreaterThan(wide(0));
    }
  });

  it('a finger finds the ground and a hull under it, through pans and pinches, in any pose', () => {
    const poses: Pose[] = [ISO, ...BASE_SIDES.map(tacticalPose), { yaw: 0.3, pitch: 0.8 }];
    for (const pose of poses) {
      for (const v of [{ x: -9, z: 4, zoom: 11, pose }, { x: 2, z: 30, zoom: 26, pose }]) {
        const ground = new THREE.Vector3(5, 0, -3);
        const f = seen(v, ground);
        near(groundAt(v, SIZE, f.x, f.y), { wx: 5, wz: -3 }, 4);
        const hull = seen(v, new THREE.Vector3(-4, 2.3, 6));
        near(atHeight(groundAt(v, SIZE, hull.x, hull.y), 2.3, eyeOf(v, SIZE)), { wx: -4, wz: 6 }, 4);
        const under = groundAt(v, SIZE, 100, 200);
        near(groundAt(panned(v, SIZE, 100, 200, 40, -25), SIZE, 140, 175), under);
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
  it('the ground keeps the base\'s own colours however the base is turned or tilted; it takes the battle grade only on a field', () => {
    // The grade follows which look is asked for (the base's or a field's), over a turn's time, never the camera's tilt.
    expect(gradeStep(1, true, 16)).toBe(1);
    expect(gradeStep(0, true, TURN_MS)).toBe(1);
    expect(gradeStep(1, false, TURN_MS / 2)).toBeCloseTo(0.5, 6);
    expect(gradeStep(0.2, false, TURN_MS)).toBe(0);
  });

  // T-15 (review 2026-12-11): a negative delta (e.g. R3F advance(0) rewinding elapsedTime while away) drove BASE_GRADE
  // deeply negative, turning ground RGB negative and making ACESFilmicToneMapping output pure white (#fff) with no shadows.
  it('never drives the ground grade outside [0, 1] on a negative or zero step', () => {
    expect(gradeStep(1, true, -20_000)).toBe(1);
    expect(gradeStep(0, false, -20_000)).toBe(0);
    expect(gradeStep(0.5, true, -500)).toBe(0.5);
    expect(gradeStep(-10, true, 0)).toBe(0);
    expect(gradeStep(5, false, 0)).toBe(1);
  });
});
