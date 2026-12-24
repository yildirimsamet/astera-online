import * as THREE from 'three';
import { Builder } from './shapeBuilder.js';

/** THE CAPITAL'S SKYLINE: towers in clusters all over the ball, a crown of great spires round its head, and the ships between them. */
export const CITY_KIND = { wall: 0, roof: 1, spire: 2, jewel: 3 } as const;

const chance = (index: number, salt: number): number => {
  const value = Math.sin(index * 157.3 + salt * 263.9) * 43758.5453;
  return value - Math.floor(value);
};

/** The middle of a district: the same rule the ground was painted by (`tools/legend-worlds/sovereign.glsl`, `middleOf`). */
export const DISTRICTS = 150;
export function districtMiddle(i: number): THREE.Vector3 {
  const y = 1 - (i + 0.5 + 0.38 * Math.sin(i * 1.7)) / DISTRICTS * 2, turn = i * 2.399963 + 0.16 * Math.sin(i * 2.3), wide = Math.sqrt(Math.max(0, 1 - y * y));
  return new THREE.Vector3(Math.cos(turn) * wide, y, Math.sin(turn) * wide);
}

/** A shaft that narrows by steps: each step is [height, half width]. uv.x is the height up the whole shaft. */
function shaft(mesh: Builder, foot: THREE.Vector3, up: THREE.Vector3, steps: readonly (readonly [number, number])[], sides: number, turn: number, kind: number, own: number): void {
  const x = new THREE.Vector3().crossVectors(up, Math.abs(up.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
  const z = new THREE.Vector3().crossVectors(x, up);
  const top = steps[steps.length - 1]![0];
  const ring = ([height, wide]: readonly [number, number]) => Array.from({ length: sides }, (_, k) => {
    const around = turn + k / sides * Math.PI * 2;
    return foot.clone().addScaledVector(up, height).addScaledVector(x, Math.cos(around) * wide).addScaledVector(z, Math.sin(around) * wide);
  });
  for (let i = 1; i < steps.length; i++) {
    const below = steps[i - 1]!, above = steps[i]!;
    const a = ring(below), b = ring(above), t0 = below[0] / top, t1 = above[0] / top;
    const flat = above[0] === below[0];
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      if (above[1] === 0) mesh.triangle(a[k]!, b[k]!, a[next]!, [t0, t1, t0], kind, own);
      else mesh.quad(a[k]!, b[k]!, b[next]!, a[next]!, [t0, t1, t1, t0], flat ? CITY_KIND.roof : kind, own);
    }
  }
}

export function cityGeometry(simple = false): THREE.BufferGeometry {
  const mesh = new Builder();
  for (let c = 0; c < DISTRICTS; c += simple ? 2 : 1) {
    const middle = districtMiddle(c);
    const members = simple ? 1 : 3 + Math.floor(chance(c, 2) * 4);
    const x = new THREE.Vector3().crossVectors(middle, new THREE.Vector3(0.2, 0.9, 0.4)).normalize(), z = new THREE.Vector3().crossVectors(middle, x);
    for (let m = 0; m < members; m++) {
      const id = c * 7 + m, main = m === 0;
      const away = main ? 0 : 0.022 + 0.026 * chance(id, 3), turn = m * 2.1 + c;
      const up = middle.clone().addScaledVector(x, Math.cos(turn) * away).addScaledVector(z, Math.sin(turn) * away).normalize();
      const tall = main ? 0.055 + 0.10 * chance(c, 4) ** 3 : 0.022 + 0.045 * chance(id, 4), wide = main ? 0.012 + 0.005 * chance(c, 5) : 0.006 + 0.005 * chance(id, 5);
      const foot = up.clone().multiplyScalar(0.99);
      const steps: readonly (readonly [number, number])[] = main
        ? [[0, wide * 1.7], [tall * 0.22, wide * 1.7], [tall * 0.22, wide * 1.15], [tall * 0.68, wide * 0.95], [tall * 0.68, wide * 0.6], [tall, wide * 0.45], [tall * 1.5, 0]]
        : [[0, wide], [tall, wide * 0.86], [tall, 0]];
      shaft(mesh, foot, up, steps, main ? 6 : 4, chance(id, 6) * 3, CITY_KIND.wall, chance(id, 7));
    }
  }
  // The crown: eight great spires round the head of the world, every other one taller, each holding a jewel.
  const points = 8;
  for (let i = 0; i < points; i++) {
    const turn = i / points * Math.PI * 2, great = i % 2 === 0, lat = 0.90;
    const root = new THREE.Vector3(Math.cos(turn) * Math.cos(lat), Math.sin(lat), Math.sin(turn) * Math.cos(lat));
    // They lean in towards the pole's own axis, as the points of a crown do.
    const up = root.clone().lerp(new THREE.Vector3(0, 1, 0), 0.34).normalize();
    const tall = great ? 0.50 : 0.32, wide = great ? 0.064 : 0.046;
    const foot = root.clone().multiplyScalar(0.95);
    shaft(mesh, foot, up, [[0, wide * 1.9], [tall * 0.16, wide * 1.7], [tall * 0.20, wide * 1.05], [tall * 0.52, wide * 0.72], [tall * 0.55, wide * 1.05], [tall * 0.60, wide * 0.6], [tall * 0.86, wide * 0.26]], simple ? 5 : 8, turn, CITY_KIND.spire, chance(i, 9));
    const gem = wide * (great ? 0.62 : 0.56), heart = foot.clone().addScaledVector(up, tall * 0.86 + gem);
    shaft(mesh, heart.clone().addScaledVector(up, -gem * 1.3), up, [[0, 0.0001], [gem * 1.2, gem], [gem * 3.2, 0]], 6, turn, CITY_KIND.jewel, chance(i, 10));
    // Two buttresses a side tie each spire to the city.
    if (!simple) for (const side of [-1, 1]) {
      const beside = new THREE.Vector3(Math.cos(turn + side * 0.16) * Math.cos(lat - 0.02), Math.sin(lat - 0.02), Math.sin(turn + side * 0.16) * Math.cos(lat - 0.02));
      shaft(mesh, beside.clone().multiplyScalar(0.96), beside.clone().lerp(up, 0.6).normalize(), [[0, wide * 0.7], [tall * 0.30, wide * 0.42], [tall * 0.46, 0]], 5, turn, CITY_KIND.spire, chance(i + side * 20 + 20, 9));
    }
  }
  // The palace on the very top: a drum, a dome and one needle above everything else in the city.
  const pole = new THREE.Vector3(0, 1, 0), round = simple ? 8 : 16;
  shaft(mesh, pole.clone().multiplyScalar(0.96), pole, [[0, 0.25], [0.06, 0.25], [0.06, 0.20], [0.12, 0.19], [0.12, 0.15], [0.19, 0.135], [0.245, 0.10], [0.28, 0.045], [0.33, 0.028], [0.35, 0.042], [0.37, 0.022], [0.62, 0]], round, 0, CITY_KIND.spire, 0.5);
  return mesh.build();
}

/** The ships: each a thin streak on its own great circle. normal = the circle's axis, uv.x = along the streak, uv.y = its own chance. */
export function trafficGeometry(simple = false): THREE.BufferGeometry {
  const ships = simple ? 26 : 90;
  const places: number[] = [], axes: number[] = [], uvs: number[] = [];
  for (let i = 0; i < ships; i++) {
    // A handful of busy lanes, a few ships to each, and strays between.
    const lane = i % 9, stray = i % 5 === 0 ? 0.5 : 0.02;
    const axis = new THREE.Vector3(chance(lane, 1) - 0.5, chance(lane, 2) * 0.9 + 0.25, chance(lane, 3) - 0.5)
      .add(new THREE.Vector3(chance(i, 4) - 0.5, chance(i, 5) - 0.5, chance(i, 6) - 0.5).multiplyScalar(stray)).normalize();
    const own = chance(i, 7), high = 1.045 + (lane % 3) * 0.035 + 0.01 * chance(i, 8);
    for (const [along, side] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]] as const) {
      places.push(along, side, high);
      axes.push(axis.x, axis.y, axis.z);
      uvs.push(along, own);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(axes, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.2);
  return geometry;
}
