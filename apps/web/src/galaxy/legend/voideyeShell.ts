import * as THREE from 'three';
import { Builder } from './shapeBuilder.js';

/**
 * THE SHELL ROUND THE EYE: two lids of overlapping obsidian scales and a crown of horns. Everything is built looking along
 * +Z, with the lids hinged on the X axis; the shader turns the whole head and swings the lids.
 */
export const EYE = 0.86;
export const SHELL_KIND = { upper: 0, lower: 1, upperInside: 2, lowerInside: 3, horn: 4, back: 5 } as const;
/** How far each lid stands from the middle of the eye when it is open, in radians round the hinge. */
export const LID = { upper: 0.33, lower: 0.47 } as const;

const chance = (index: number, salt: number): number => {
  const value = Math.sin(index * 91.7 + salt * 217.3) * 43758.5453;
  return value - Math.floor(value);
};
/** `along` runs from one corner of the eye (0) to the other (PI); `swing` turns round the hinge, 0 straight ahead, up is positive. */
const place = (along: number, swing: number, radius: number): THREE.Vector3 =>
  new THREE.Vector3(Math.cos(along), Math.sin(along) * Math.sin(swing), Math.sin(along) * Math.cos(swing)).multiplyScalar(radius);

const CORNER = 0.34;

function lid(mesh: Builder, side: 1 | -1, simple: boolean): void {
  const kind = side > 0 ? SHELL_KIND.upper : SHELL_KIND.lower;
  const open = side > 0 ? LID.upper : LID.lower;
  const rows = simple ? 3 : 5, across = simple ? 5 : 9;
  const deep = (2.35 - open) / rows;
  for (let row = 0; row < rows; row++) {
    const count = across + (row % 2);
    for (let i = 0; i < count; i++) {
      const wide = (Math.PI - CORNER * 2) / count;
      const from = CORNER + i * wide, to = from + wide, middle = (from + to) / 2;
      const own = chance(row * 31 + i, side + 2);
      // Lashes: the scales over the eye itself end in longer points.
      const point = deep * (row === 0 ? 0.42 : 0.34) * (0.8 + 0.5 * own);
      const front = open + row * deep, back = front + deep * 1.25;
      const high = 0.985 + 0.02 * own + 0.012 * (rows - row), low = 0.945;
      const at = (along: number, swing: number, radius: number) => place(along, side * swing, radius);
      const gap = wide * 0.035;
      const tip = at(middle, front - point, high + 0.012), left = at(from + gap, front + deep * 0.12, high - 0.012), right = at(to - gap, front + deep * 0.12, high - 0.012);
      const ridge = at(middle, front + deep * 0.45, high + 0.045), backLeft = at(from + gap, back, low), backRight = at(to - gap, back, low), backMiddle = at(middle, back, low + 0.02);
      const under = (from_: THREE.Vector3) => from_.clone().multiplyScalar(0.915 / from_.length());
      const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, uv: readonly [number, number, number]) => {
        if (side > 0) mesh.triangle(a, b, c, uv, kind, own); else mesh.triangle(a, c, b, [uv[0], uv[2], uv[1]], kind, own);
      };
      // Seen from outside with the lid above: `from` is on the right.
      face(tip, left, ridge, [0, 0, 0.45]);
      face(tip, ridge, right, [0, 0.45, 0]);
      face(left, backLeft, ridge, [0, 1, 0.45]);
      face(backLeft, backMiddle, ridge, [1, 1, 0.45]);
      face(ridge, backMiddle, backRight, [0.45, 1, 1]);
      face(ridge, backRight, right, [0.45, 1, 0]);
      face(tip, under(tip), left, [0, 0.1, 0]);
      face(left, under(tip), under(left), [0, 0.1, 0.1]);
      face(tip, right, under(tip), [0, 0, 0.1]);
      face(right, under(right), under(tip), [0, 0.1, 0.1]);
    }
  }
  // The dark flesh the scales grow from: it closes every gap between them.
  const inside = side > 0 ? SHELL_KIND.upperInside : SHELL_KIND.lowerInside;
  const steps = simple ? 8 : 20, turns = simple ? 5 : 8;
  for (let i = 0; i < steps; i++) for (let k = 0; k < turns; k++) {
    const a0 = i / steps * Math.PI, a1 = (i + 1) / steps * Math.PI;
    const s0 = open + 0.02 + k / turns * (2.5 - open), s1 = open + 0.02 + (k + 1) / turns * (2.5 - open);
    const at = (along: number, swing: number) => place(along, side * swing, 0.905);
    const corners = [at(a0, s0), at(a0, s1), at(a1, s1), at(a1, s0)] as const;
    const t0 = k / turns, t1 = (k + 1) / turns;
    if (side > 0) mesh.quad(corners[0], corners[1], corners[2], corners[3], [t0, t1, t1, t0], inside, 0);
    else mesh.quad(corners[0], corners[3], corners[2], corners[1], [t0, t0, t1, t1], inside, 0);
  }
}

/** A horn: thick at the root, ridged, sweeping back to a needle. uv.x runs from root to tip. */
function horn(mesh: Builder, root: THREE.Vector3, bend: THREE.Vector3, long: number, thick: number, own: number, simple: boolean): void {
  const steps = simple ? 3 : 7, sides = simple ? 4 : 6;
  const out = root.clone().normalize();
  const spine = (t: number) => root.clone().addScaledVector(out, long * t).addScaledVector(bend, long * 0.62 * t * t);
  const ring = (t: number): THREE.Vector3[] => {
    const way = out.clone().addScaledVector(bend, 1.24 * t).normalize();
    const x = new THREE.Vector3().crossVectors(way, bend).normalize(), y = new THREE.Vector3().crossVectors(way, x);
    const wide = thick * Math.pow(1 - t, 0.85) * (t > 0 && t < 1 ? 1 + 0.09 * Math.sin(t * 34) : 1.25);
    return Array.from({ length: sides }, (_, k) => {
      const turn = k / sides * Math.PI * 2;
      return spine(t).addScaledVector(x, Math.cos(turn) * wide * 0.72).addScaledVector(y, Math.sin(turn) * wide * (k * 4 === sides ? 1.35 : 1));
    });
  };
  for (let step = 0; step < steps; step++) {
    const t0 = step / steps, t1 = (step + 1) / steps, a = ring(t0), b = ring(t1);
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      if (step === steps - 1) mesh.triangle(a[k]!, a[next]!, spine(1), [t0, t0, 1], SHELL_KIND.horn, own);
      else mesh.quad(a[k]!, a[next]!, b[next]!, b[k]!, [t0, t0, t1, t1], SHELL_KIND.horn, own);
    }
  }
}

/** The crown, clockwise from the brow: where each horn stands round the head (degrees), how far back, how long, how thick. */
const CROWN = [
  { round: 90, back: 0.12, long: 0.40, thick: 0.10 }, { round: 66, back: 0.02, long: 0.62, thick: 0.115 }, { round: 114, back: 0.02, long: 0.62, thick: 0.115 },
  { round: 40, back: -0.08, long: 0.74, thick: 0.13 }, { round: 140, back: -0.08, long: 0.74, thick: 0.13 },
  { round: 4, back: 0.10, long: 0.50, thick: 0.15 }, { round: 176, back: 0.10, long: 0.50, thick: 0.15 },
  { round: -34, back: -0.05, long: 0.42, thick: 0.09 }, { round: 214, back: -0.05, long: 0.42, thick: 0.09 },
  { round: -62, back: 0, long: 0.32, thick: 0.075 }, { round: 242, back: 0, long: 0.32, thick: 0.075 }, { round: 270, back: 0.05, long: 0.40, thick: 0.085 },
] as const;

export function shellGeometry(simple = false): THREE.BufferGeometry {
  const mesh = new Builder();
  lid(mesh, 1, simple);
  lid(mesh, -1, simple);
  CROWN.forEach(({ round, back, long, thick }, i) => {
    const turn = round * Math.PI / 180;
    const out = new THREE.Vector3(Math.cos(turn), Math.sin(turn), back).normalize();
    // Horns sweep up and away, so the whole head leans into its stare.
    const bend = new THREE.Vector3(-Math.cos(turn) * 0.35, 0.9 * Math.sign(Math.sin(turn) + 0.75), -0.35).projectOnPlane(out).normalize();
    horn(mesh, out.clone().multiplyScalar(0.9), bend, long, thick, chance(i, 5), simple);
  });
  return mesh.build();
}
