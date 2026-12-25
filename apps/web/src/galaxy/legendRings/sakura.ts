import * as THREE from 'three';
import { lock } from './creature.js';
import { chance, type Seat } from './ringShapes.js';
import { RING_FRAGMENT_END, ringMaterial } from './ringShader.js';

/**
 * THE CHERRY WREATH: old boughs wound round one another all the way about a world, in full flower. A gust goes round it;
 * where it passes, the blossom leans with it and lets petals go, and the paper lanterns hung in it swing. Every point knows what
 * it hangs from (`aSeat`: that place, and its own beat) and where on its leaf or bough it lies (`aLeaf`: across, along, how
 * loosely it hangs, what it is).
 */
const KIND = { bark: 0, petal: 1, bud: 2, paper: 3, lacquer: 4, gold: 5, drift: 6 } as const;
const RIDE = 1.58;
type Rgb = readonly [number, number, number];

type Leaf = readonly [across: number, along: number, sway: number];
/** Grows as it is written: a wreath is a hundred thousand corners, and a list of them would be too slow to make on a phone. */
class Wreath {
  #room = 1 << 14;
  #points = 0;
  #corners = 0;
  #place = new Float32Array(this.#room * 3);
  #normal = new Int8Array(this.#room * 4);
  #paint = new Uint8Array(this.#room * 4);
  #leaf = new Float32Array(this.#room * 4);
  #seat = new Float32Array(this.#room * 4);
  #index = new Uint32Array(this.#room * 3);

  point(x: number, y: number, z: number, nx: number, ny: number, nz: number, rgb: Rgb, leaf: Leaf, kind: number, seat: Seat): void {
    if (this.#points === this.#room) {
      this.#room *= 2;
      const grown = <T extends Float32Array | Int8Array | Uint8Array>(next: T, from: T): T => { next.set(from); return next; };
      this.#place = grown(new Float32Array(this.#room * 3), this.#place);
      this.#normal = grown(new Int8Array(this.#room * 4), this.#normal);
      this.#paint = grown(new Uint8Array(this.#room * 4), this.#paint);
      this.#leaf = grown(new Float32Array(this.#room * 4), this.#leaf);
      this.#seat = grown(new Float32Array(this.#room * 4), this.#seat);
    }
    const i = this.#points++, three = i * 3, four = i * 4;
    this.#place[three] = x; this.#place[three + 1] = y; this.#place[three + 2] = z;
    this.#normal[four] = nx * 127; this.#normal[four + 1] = ny * 127; this.#normal[four + 2] = nz * 127;
    this.#paint[four] = rgb[0] * 255; this.#paint[four + 1] = rgb[1] * 255; this.#paint[four + 2] = rgb[2] * 255;
    this.#leaf[four] = leaf[0]; this.#leaf[four + 1] = leaf[1]; this.#leaf[four + 2] = leaf[2]; this.#leaf[four + 3] = kind;
    for (let k = 0; k < 4; k++) this.#seat[four + k] = seat[k]!;
  }
  /** Corners name the points of the piece that starts at `from`. */
  corners(order: readonly number[] | THREE.TypedArray, from: number): void {
    if (this.#corners + order.length > this.#index.length) { const next = new Uint32Array(Math.max(this.#index.length * 2, this.#corners + order.length)); next.set(this.#index); this.#index = next; }
    for (const corner of order) this.#index[this.#corners++] = from + corner;
  }
  get size(): number { return this.#points; }

  /** One finished piece in the ring's own space. */
  add(shape: THREE.BufferGeometry, kind: number, seat: Seat, rgb: Rgb, leaf: (index: number, y: number) => Leaf): void {
    const place = shape.getAttribute('position'), normal = shape.getAttribute('normal'), from = this.#points;
    for (let i = 0; i < place.count; i++) this.point(place.getX(i), place.getY(i), place.getZ(i), normal.getX(i), normal.getY(i), normal.getZ(i), rgb, leaf(i, place.getY(i)), kind, seat);
    this.corners(shape.index?.array ?? Array.from({ length: place.count }, (_, i) => i), from);
  }
  done(): THREE.BufferGeometry {
    const out = new THREE.BufferGeometry(), n = this.#points;
    out.setAttribute('position', new THREE.BufferAttribute(this.#place.slice(0, n * 3), 3));
    out.setAttribute('normal', new THREE.BufferAttribute(this.#normal.slice(0, n * 4), 4, true));
    out.setAttribute('aPaint', new THREE.BufferAttribute(this.#paint.slice(0, n * 4), 4, true));
    out.setAttribute('aLeaf', new THREE.BufferAttribute(this.#leaf.slice(0, n * 4), 4));
    out.setAttribute('aSeat', new THREE.BufferAttribute(this.#seat.slice(0, n * 4), 4));
    out.setIndex(new THREE.BufferAttribute(this.#index.slice(0, this.#corners), 1));
    return out;
  }
}

/** Where a bough runs: round the world, winding about its neighbours, never quite evenly. */
function bough(index: number, turn: number, target = new THREE.Vector3()): THREE.Vector3 {
  const a = turn * Math.PI * 2, wind = a * 5 + index * 2.094 + Math.sin(a * 2 + index) * 0.5;
  const wide = 0.088 + 0.030 * Math.sin(a * 3 + index * 1.7);
  const r = RIDE + Math.cos(wind) * wide + 0.030 * Math.sin(a * 4 + 1.1), y = Math.sin(wind) * wide * 0.85 + 0.035 * Math.sin(a * 3 + 0.4);
  return target.set(Math.cos(a) * r, y, Math.sin(a) * r);
}

const BARK: Rgb = [0.052, 0.022, 0.018];

function boughs(wreath: Wreath, simple: boolean): void {
  const steps = simple ? 60 : 150, sides = simple ? 4 : 6;
  for (const index of [0, 1, 2]) {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 72 }, (_, i) => bough(index, i / 72)), true);
    const tube = new THREE.TubeGeometry(path, steps, 1, sides, true), place = tube.getAttribute('position'), normal = tube.getAttribute('normal');
    const middle = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      path.getPointAt(i / steps % 1, middle);
      const knot = chance(i % steps, index), thick = (index === 0 ? 0.042 : 0.031) * (0.86 + 0.26 * Math.sin(i * 0.31 + index)) + (knot > 0.90 ? 0.011 : 0);
      for (let s = 0; s <= sides; s++) {
        const at = i * (sides + 1) + s, ridge = 1 + 0.16 * Math.sin(s / sides * Math.PI * 6 + i * 0.35);
        place.setXYZ(at, middle.x + normal.getX(at) * thick * ridge, middle.y + normal.getY(at) * thick * ridge, middle.z + normal.getZ(at) * thick * ridge);
      }
    }
    wreath.add(tube, KIND.bark, [0, 0, 0, 0], BARK, at => [at % (sides + 1) / sides, Math.floor(at / (sides + 1)) / steps * 90, 0]);
  }
}

interface Blossom { readonly points: readonly Readonly<{ at: readonly [number, number, number]; heart: boolean; across: number; along: number }>[]; readonly corners: readonly number[] }
/** Five notched petals, cupped, round a heart of stamens; it looks along +z. */
function blossom(simple: boolean): Blossom {
  const points: Blossom['points'][number][] = [], corners: number[] = [];
  // Across, along, how far it curls up; one edge of a petal lies over its neighbour's.
  const outline: readonly (readonly [number, number, number])[] = simple ? [[0, 0.04, 0], [0.46, 0.66, 0.16], [0, 0.94, 0.14], [-0.46, 0.66, 0.16]]
    : [[0, 0.02, 0], [0.50, 0.67, 0.22], [0.20, 1.0, 0.27], [0, 0.88, 0.15], [-0.20, 1.0, 0.27], [-0.50, 0.67, 0.17]];
  const faces = simple ? [0, 1, 2, 0, 2, 3] : [0, 1, 5, 1, 3, 5, 1, 2, 3, 3, 4, 5];
  for (let petal = 0; petal < 5; petal++) {
    const turn = petal / 5 * Math.PI * 2, c = Math.cos(turn), s = Math.sin(turn);
    corners.push(...faces.map(corner => corner + petal * outline.length));
    for (const [x, y, z] of outline) points.push({ at: [c * x - s * y, s * x + c * y, z], heart: false, across: x, along: y });
  }
  if (!simple) for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + 0.3, x = Math.cos(a), y = Math.sin(a), first = points.length;
    corners.push(first, first + 1, first + 2);
    for (const at of [[x * 0.06 - y * 0.03, y * 0.06 + x * 0.03, 0.04], [x * 0.06 + y * 0.03, y * 0.06 - x * 0.03, 0.04], [x * 0.27, y * 0.27, 0.30]] as const) points.push({ at, heart: true, across: 2, along: at[2] * 3 });
  }
  return { points, corners };
}

function lantern(wreath: Wreath, simple: boolean, hook: THREE.Vector3, index: number): void {
  const seat: Seat = [hook.x, hook.y, hook.z, index * 1.9], drop = 0.085 + 0.030 * chance(index, 5), size = 0.92 + 0.25 * chance(index, 6);
  const turned = (profile: readonly (readonly [number, number])[], kind: number, rgb: Rgb): void => {
    const shape = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r * size, y * size)), simple ? 7 : 11);
    shape.translate(hook.x, hook.y - drop - 0.062 * size, hook.z);
    wreath.add(shape, kind, seat, rgb, (_, y) => [0, (y - hook.y + drop) / size, 1]);
  };
  const rows = simple ? 5 : 11;
  const paper = Array.from({ length: rows }, (_, i) => {
    const t = i / (rows - 1), rib = simple ? 0 : i % 2 === 0 ? -0.0016 : 0.0016;
    return [0.026 + 0.034 * Math.sin(t * Math.PI) ** 0.62 + rib, -0.056 + 0.112 * t] as const;
  });
  const cord = new THREE.CylinderGeometry(0.0022, 0.0022, drop + 0.01, 3, 1, true).translate(hook.x, hook.y - drop / 2, hook.z);
  turned(paper, KIND.paper, [1, 0.50, 0.20]);
  wreath.add(cord, KIND.lacquer, seat, [0.35, 0.04, 0.05], () => [0, 0, 0.5]);
  if (simple) return;
  turned([[0.001, 0.068], [0.024, 0.066], [0.030, 0.056], [0.026, 0.052]], KIND.gold, [0.9, 0.6, 0.2]);
  turned([[0.026, -0.052], [0.030, -0.057], [0.022, -0.066], [0.001, -0.067]], KIND.gold, [0.9, 0.6, 0.2]);
  turned([[0.004, -0.066], [0.0075, -0.080], [0.0055, -0.086], [0.011, -0.130], [0.001, -0.128]], KIND.lacquer, [0.75, 0.05, 0.10]);
}

export function sakuraGeometry(simple = false): THREE.BufferGeometry {
  const wreath = new Wreath(), flower = blossom(simple), clusters = simple ? 64 : 146;
  boughs(wreath, simple);
  const twist = new THREE.Quaternion(), spinning = new THREE.Quaternion(), place = new THREE.Matrix4(), point = new THREE.Vector3(), lean = new THREE.Vector3(), out = new THREE.Vector3(), centre = new THREE.Vector3(), scale = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < clusters; i++) {
    // A twig leaves its bough outward from the wreath's middle, and flowers at its end.
    const turn = (i + chance(i, 1) * 0.9) / clusters, a = turn * Math.PI * 2, root = bough(i % 3, turn), middle = new THREE.Vector3(Math.cos(a) * RIDE, 0, Math.sin(a) * RIDE);
    const away = root.clone().sub(middle).normalize().addScaledVector(new THREE.Vector3(chance(i, 2) - 0.5, chance(i, 3) - 0.35, chance(i, 4) - 0.5), 1.1).normalize();
    const round = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), long = 0.05 + 0.15 * chance(i, 5) ** 1.4;
    const tip = root.clone().addScaledVector(away, long).addScaledVector(round, (chance(i, 6) - 0.5) * 0.12);
    const reach = Math.hypot(tip.x, tip.z), keep = THREE.MathUtils.clamp(reach, 1.31, 1.88) / reach;
    tip.x *= keep; tip.z *= keep;
    if (!simple) {
      const elbow = root.clone().lerp(tip, 0.5).addScaledVector(round, (chance(i, 7) - 0.5) * 0.06), sides = 3;
      wreath.add(lock([root, elbow, tip], t => 0.013 * (1 - t * 0.7), 3, sides), KIND.bark, [0, 0, 0, 0], BARK, at => [at % sides / sides, Math.floor(at / sides) * 0.8 + i, 0]);
    }
    const many = simple ? 4 : 5 + Math.floor(chance(i, 8) * 3), wide = 0.034 + 0.030 * chance(i, 9);
    const hue = chance(i, 10);
    for (let f = 0; f < many; f++) {
      const own = i * 11 + f, z = 1 - 1.75 * (f + 0.4) / many, ring = Math.sqrt(1 - z * z), b = f * 2.399 + i;
      out.set(Math.cos(b) * ring, Math.sin(b) * ring, z).applyQuaternion(twist.setFromUnitVectors(Z, away)).normalize();
      centre.copy(root).lerp(tip, 0.45 + 0.55 * (1 - f / many)).addScaledVector(out, wide * (0.7 + 0.6 * chance(own, 16)));
      const size = (simple ? 0.068 : 0.046) * (0.70 + 0.62 * chance(own, 12)), tone = chance(own, 13) * 0.6 + hue * 0.4;
      place.compose(centre, twist.setFromUnitVectors(Z, out).multiply(spinning.setFromAxisAngle(Z, chance(own, 14) * 6.28)), scale.setScalar(size));
      const seat: Seat = [centre.x, centre.y, centre.z, chance(own, 15) * 6.28], from = wreath.size;
      for (const { at: [x, y, z], heart, across, along } of flower.points) {
        const t = Math.min(1, along), light = t ** 0.7;
        point.set(x, y, z).applyMatrix4(place);
        // A petal is cupped: it leans in toward the heart.
        lean.set(-0.5 * x, -0.5 * y, 1).normalize().applyQuaternion(twist);
        wreath.point(point.x, point.y, point.z, lean.x, lean.y, lean.z,
          heart ? [1, 0.42 + 0.35 * t, 0.16] : [0.98, 0.10 + 0.74 * light - 0.42 * tone * t, 0.26 + 0.64 * light - 0.28 * tone * t], [across, along, 0.4 + 0.6 * along], KIND.petal, seat);
      }
      wreath.corners(flower.corners, from);
    }
    if (!simple && i % 2 === 0) for (let b = 0; b < 2; b++) {
      const shape = new THREE.OctahedronGeometry(0.011, 0).scale(0.8, 0.8, 1.5);
      const at = tip.clone().lerp(root, 0.35 + 0.3 * b).addScaledVector(away, 0.02).addScaledVector(round, 0.02 * (b * 2 - 1));
      shape.applyMatrix4(place.compose(at, twist.setFromUnitVectors(Z, away), scale.setScalar(1)));
      wreath.add(shape, KIND.bud, [at.x, at.y, at.z, i], [0.80, 0.05, 0.20], () => [0, 0.5, 0.3]);
    }
  }
  for (let i = 0; i < 9; i++) {
    const turn = (i + 0.35 + 0.3 * chance(i, 31)) / 9, hook = bough(i % 3, turn);
    hook.y -= 0.03;
    lantern(wreath, simple, hook, i);
  }
  // Petals on the wind: each seat is a journey, told by the shader.
  const petal = new THREE.BufferGeometry();
  petal.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0.62, 0.1, 0.22, 0, 0.8, 0.05, 0, -1, 0, 0, 0.8, 0.05, -0.62, 0.1, 0.22], 3));
  petal.computeVertexNormals();
  for (let i = 0; i < (simple ? 40 : 230); i++) wreath.add(petal, KIND.drift, [chance(i, 41), chance(i, 42), chance(i, 43), chance(i, 44)], [0.98, 0.50 + 0.25 * chance(i, 45), 0.66 + 0.18 * chance(i, 45)], () => [0, 1, 0]);
  return wreath.done();
}

const vertex = /* glsl */ `
  attribute vec3 aPaint;
  attribute vec4 aLeaf;
  attribute vec4 aSeat;
  varying vec3 vPaint;
  varying vec4 vLeaf;
  varying float vGust;
  varying vec3 vRound;
  /** The gust: how hard the wind blows at this place on the wreath. */
  float gust(float a) { float g = .5 + .5 * cos(a + uTime * .55); return g * g * g; }
  vec3 turned(vec3 p, vec3 axis, float angle) { float c = cos(angle); return p * c + cross(axis, p) * sin(angle) + axis * dot(axis, p) * (1. - c); }
  void main() {
    vPaint = aPaint; vLeaf = aLeaf;
    vec3 p = position, n = normal;
    if (aLeaf.w > 5.5) {
      float age = fract(aSeat.y + uTime * (.028 + .020 * aSeat.z)), start = aSeat.x * TAU, a = start + age * (.7 + .8 * aSeat.w);
      float r = ${RIDE.toFixed(3)} + (aSeat.w - .5) * .30 + age * (aSeat.z - .35) * .42 + .03 * sin(uTime * .9 + start * 9.);
      vec3 at = vec3(cos(a) * r, (aSeat.z - .5) * .16 - age * .20 + .035 * sin(uTime * 1.2 + start * 7.), sin(a) * r);
      vec3 axis = normalize(vec3(aSeat.z - .5, .4, aSeat.w - .5));
      float tumble = uTime * (.35 + .55 * aSeat.w) + start * 20.;
      float size = (.019 + .014 * aSeat.w) * smoothstep(0., .08, age) * (1. - smoothstep(.82, 1., age));
      p = at + turned(position, axis, tumble) * size; n = turned(normal, axis, tumble);
      vGust = .5;
    } else if (aLeaf.w > .5) {
      float a = atan(aSeat.z, aSeat.x), g = gust(a);
      vGust = g;
      vec3 arm = p - aSeat.xyz;
      vec3 out_ = normalize(vec3(aSeat.x, 0., aSeat.z)), round = vec3(-out_.z, 0., out_.x);
      if (aLeaf.w > 1.5 && aLeaf.w < 2.5 || aLeaf.w < 1.5) {
        // A light breeze: flowers beside one another lean together, in a slow wave that runs along the bough; each petal
        // follows a little late. The wind sets how far, never how fast.
        float wave = uTime * .85 - a * 5. + aSeat.y * 6., own = aSeat.w * .16;
        arm += round * aLeaf.z * ((.004 + .010 * g) * sin(wave + own) + .012 * g);
        arm += n * aLeaf.z * (.0025 + .0045 * g) * sin(wave * 1.3 + own * 2. - aLeaf.y * 1.6);
      } else {
        // A lantern hangs from its hook and swings away from the wind.
        float swing = .10 * sin(uTime * 1.15 + aSeat.w) + g * (.26 + .10 * sin(uTime * 2.3 + aSeat.w));
        arm = turned(arm, out_, swing * aLeaf.z); n = turned(n, out_, swing);
      }
      p = aSeat.xyz + arm;
    } else vGust = 0.;
    float whole = uTime * .018;
    p.xz = spin(p.xz, whole); n.xz = spin(n.xz, whole);
    vRound = inRoom(vec3(-p.z, 0., p.x));
    stand(p, n);
  }
`;
const fragment = /* glsl */ `
  varying vec3 vPaint;
  varying vec4 vLeaf;
  varying float vGust;
  varying vec3 vRound;
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    if (!gl_FrontFacing) n = -n;
    float light = sunlit(), kind = floor(vLeaf.w + .5), sun = dot(n, uKey), facing = clamp(dot(n, toEye), 0., 1.);
    vec3 colour;
    if (kind < .5) {
      // Old cherry bark: dark, banded across, silver where the light rakes it.
      float band = sin(vLeaf.y * 14. + sin(vLeaf.x * TAU * 2. + vLeaf.y) * 1.8), crack = sin(vLeaf.x * TAU * 6. + sin(vLeaf.y * 2.1) * 1.6);
      vec3 face = normalize(n + vRound * band * .45);
      colour = vPaint * (.75 + .45 * smoothstep(-.2, .9, band)) * (1. - .55 * smoothstep(.5, 1., crack)) * (.30 + 2.1 * max(0., dot(face, uKey)));
      colour += vec3(.045, .055, .085) * max(0., dot(face, vec3(.72, .28, -.635))) + vec3(.34, .12, .18) * pow(1. - facing, 3.) * .32;
      colour *= mix(.45, 1., light);
    } else if (kind < 1.5 || kind > 5.5) {
      // A petal lets the light through: the side away from the lamp glows with it.
      float through = max(0., -sun) * .60 + .34, across = abs(vLeaf.x);
      float vein = kind < 1.5 && across < 1. ? .92 + .08 * cos(across * 60.) : 1.;
      colour = vPaint * vein * (vec3(.32, .27, .36) + vec3(1.02, .96, .93) * (max(0., sun) * .85 + through * .62));
      colour += vec3(1., .62, .78) * pow(1. - facing, 3.) * .18;
      colour *= mix(.46, 1., light);
      colour += vPaint * vec3(1., .5, .6) * vGust * .10;
    } else if (kind < 2.5) {
      colour = vPaint * (.35 + 1.1 * max(0., sun)) * mix(.45, 1., light);
    } else if (kind < 3.5) {
      // Paper lit from within: brightest at the flame's height, darker on each bamboo rib.
      float rib = .5 + .5 * cos(vLeaf.y * 280.), flame = 1. - smoothstep(.0, .085, abs(vLeaf.y + .070));
      float flicker = .93 + .07 * sin(uTime * 7. + vRound.x * 9.) * sin(uTime * 4.3 + vRound.z * 7.);
      colour = mix(vec3(1.0, .20, .035), vec3(1.55, .92, .42), flame * (.35 + .65 * facing)) * (.72 + .28 * rib) * flicker;
    } else if (kind < 4.5) {
      colour = vPaint * (.25 + 1.1 * max(0., sun)) + studio(reflect(-toEye, n)) * .10;
      colour *= mix(.5, 1., light);
    } else colour = gold(n, toEye) * mix(.5, 1., light);
    gl_FragColor = vec4(colour, 1.);
    ${RING_FRAGMENT_END}
  }
`;

export function sakuraMaterial(): THREE.ShaderMaterial {
  const material = ringMaterial(vertex, fragment);
  material.side = THREE.DoubleSide;
  return material;
}
