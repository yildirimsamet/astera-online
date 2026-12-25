import * as THREE from 'three';
import { hung, lock, painted, sculpted, together, type Look, type Spine } from './creature.js';
import { chance } from './ringShapes.js';
import { RING_FRAGMENT_END, ringMaterial } from './ringShader.js';

/**
 * THE DRAGON: an eastern dragon, long as the way round, flies after its burning pearl for ever. Its whole body hangs on one
 * spine that the shader bends: a wave starts at the shoulders and runs out through the tail, and an ember light runs with
 * it under the scales. In the body's own space x is to its right, y up its back and z forward, in world radii.
 */
const RIDE = 1.60;
/** The head's own size, and the point of the neck behind which it bends with the spine. */
const HEAD = 0.56, NAPE = -0.20;
const TAIL = 5.15;

/** How thick the body is, `back` radians behind the nape. */
const girth = (back: number): number => {
  const t = back / TAIL;
  return 0.104 + 0.050 * Math.sin(Math.min(1, t / 0.62) * Math.PI) - 0.078 * THREE.MathUtils.smoothstep(t, 0.42, 1);
};

/** A point given forward of the nape rides rigid with it; behind it, it bends with the spine. */
const trailing = (point: THREE.Vector3, from = 0): Spine => {
  const behind = Math.max(0, -point.z);
  point.z = Math.max(0, point.z);
  return [from + behind / RIDE, 0, 0, 0];
};
const onHead = (point: THREE.Vector3): Spine => { point.z -= NAPE; point.multiplyScalar(HEAD); return trailing(point); };

function trunk(simple: boolean): THREE.BufferGeometry {
  const rows = simple ? 84 : 230, sides = simple ? 7 : 16, from = 0.14;
  const place: number[] = [], normal: number[] = [], index: number[] = [], spines: Spine[] = [];
  for (let i = 0; i <= rows; i++) {
    const back = from + (TAIL + 0.03 - from) * i / rows, r = girth(back);
    for (let s = 0; s <= sides; s++) {
      // The seam lies under the belly.
      const a = -Math.PI / 2 + s / sides * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
      place.push(x * r * 0.94, y * r * 1.06, 0);
      normal.push(x, y, 0);
      spines.push([back, 0, 0, 0]);
      if (i < rows && s < sides) { const p = i * (sides + 1) + s, q = p + sides + 1; index.push(p, q + 1, p + 1, p, q, q + 1); }
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  shape.setIndex(index);
  const skin = painted(shape, point => {
    const up = point.y / Math.hypot(point.x, point.y);
    return { rgb: [0.36 - 0.31 * Math.max(0, up) ** 1.3, 0.008 - 0.004 * Math.max(0, up), 0.012], gloss: 0.62, scale: 1 };
  });
  let next = 0;
  return hung(skin, () => spines[next++]!);
}

/** The flames down the back: each a curved blade, tall behind the head, low at the tail. */
function crest(simple: boolean): THREE.BufferGeometry[] {
  const count = simple ? 34 : 68;
  return Array.from({ length: count }, (_, i) => {
    const back = 0.30 + (TAIL - 0.34) * i / count, r = girth(back) * 1.02;
    const tall = (0.105 - 0.055 * i / count) * (i % 2 === 0 ? 1 : 0.72);
    const path = [[0, r - 0.02, 0.035], [0, r + tall * 0.42, 0.005], [0, r + tall, -tall * 0.85]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const blade = lock(path, t => 0.034 * (1 - t) ** 0.8 + 0.001, simple ? 2 : 4, simple ? 3 : 4, 0.22);
    return hung(painted(blade, point => {
      const t = Math.max(0, Math.min(1, (point.y - r) / tall));
      return { rgb: [0.70 + 0.28 * t, 0.10 + 0.50 * t, 0.02 + 0.13 * t], gloss: 0.7, glow: 0.10 + 0.30 * t, sway: t * 0.25 };
    }), point => { const own = point.z; point.z = 0; return [back - own / RIDE, 0, 0, 0]; });
  });
}

/** Whiskers from the muzzle, and a mane streaming off the skull. */
function hair(simple: boolean): THREE.BufferGeometry[] {
  const all: THREE.BufferGeometry[] = [];
  const strand = (path: readonly (readonly number[])[], steps: number, thick: number, flat: number, loose: number, tint: (t: number) => Look['rgb'], glow = 0): void => {
    const points = path.map(([x, y, z]) => new THREE.Vector3(x, y, z)), sides = simple ? 3 : 4;
    const shape = lock(points, t => thick * Math.min(1, 0.55 + t * 3) * (1 - t) ** 0.75 + 0.002, steps, sides, flat);
    all.push(hung(painted(shape, (_, i) => { const t = Math.floor(i / sides) / steps; return { rgb: tint(t), gloss: 0.75, glow: glow * t, sway: t * loose }; }), onHead));
  };
  const golden = (t: number): Look['rgb'] => [0.95, 0.58 - 0.16 * t, 0.16];
  for (const side of [-1, 1]) {
    strand([[0.10, 0.09, 0.60], [0.24, 0.10, 0.66], [0.40, 0.16, 0.46], [0.44, 0.10, 0.04], [0.52, 0.20, -0.42], [0.46, 0.10, -0.95]].map(([x, y, z]) => [x! * side, y!, z!]), simple ? 7 : 34, 0.019, 0.8, 1, golden, 0.25);
    const locks = simple ? 4 : 17;
    for (let i = 0; i < locks; i++) {
      const own = chance(i, side + 4), other = chance(i, side + 9), share = (i + own * 0.8) / locks, a = 1.52 - share * 2.1;
      const long = 0.62 + 0.80 * other, x = Math.cos(a) * 0.150 * side, y = 0.06 + Math.sin(a) * 0.165, curl = (own - 0.5) * 0.16;
      // Dark at the root, gold where the wind has it.
      const dark = 0.30 + 0.45 * chance(i, side + 14);
      strand([[x * 0.8, y * 0.85, -0.04], [x * 1.55, y * 1.25 + 0.05, -0.20], [x * (1.7 + own * 0.8), y * 1.3 + 0.04 + curl, -0.05 - long * 0.42], [x * (1.5 + own * 1.2), y * 1.15 - curl, -0.06 - long * 0.72], [x * (1.7 + other * 1.4), y * 1.2 + 0.06 + curl * 1.6, -0.08 - long]],
        simple ? 5 : 11, simple ? 0.060 : 0.026 + 0.016 * other, 0.42, 0.8, t => [0.34 * dark + 0.80 * t ** 1.3, 0.012 + 0.44 * t ** 1.5, 0.014 + 0.08 * t * t], 0.30);
    }
  }
  return all;
}

export function dragonGeometry(model: THREE.Object3D, simple = false): THREE.BufferGeometry {
  const part = (name: string): THREE.BufferGeometry => sculpted(model, simple ? `${name}-low` : name);
  const claw = part('claw'), plume = part('plume');
  const legs = [[0.92, 1, 0.30], [0.98, -1, 0.30], [3.12, 1, 0.27], [3.20, -1, 0.27]].map(([back, side, size], leg) => {
    const shape = claw.clone();
    if (side! < 0) { shape.scale(-1, 1, 1); const order = shape.index!; for (let i = 0; i < order.count; i += 3) { const a = order.getX(i); order.setX(i, order.getX(i + 1)); order.setX(i + 1, a); } }
    return hung(shape, point => { point.multiplyScalar(size!); point.x += side! * girth(back!) * 0.50; point.y -= girth(back!) * 0.35; return [back!, 1, leg * 1.7, 0]; });
  }).map(shape => {
    // Their skin is smooth: the scales are laid along the trunk.
    const fx = shape.getAttribute('aFx'), paint = shape.getAttribute('aPaint');
    for (let i = 0; i < fx.count; i++) { fx.setW(i, 0); if (paint.getY(i) < 0.2) paint.setXYZ(i, paint.getX(i) * 0.55, paint.getY(i) * 0.5, paint.getZ(i) * 0.6); }
    return shape;
  });
  return together([
    hung(part('head'), onHead), trunk(simple), ...crest(simple), ...hair(simple), ...legs,
    hung(plume, point => { point.multiplyScalar(0.40); return trailing(point, TAIL); }),
  ]);
}

/** The burning pearl it hunts: a ball of nacre in a wake of flame. */
export function pearlGeometry(simple = false): THREE.BufferGeometry {
  const AHEAD = -0.60;
  const ball = painted(new THREE.SphereGeometry(0.078, simple ? 12 : 28, simple ? 8 : 18), { rgb: [1, 0.90, 0.72], gloss: 1, scale: 0 });
  const flames = Array.from({ length: simple ? 5 : 9 }, (_, i) => {
    const a = i * 2.399, own = chance(i, 9), x = Math.cos(a), y = Math.sin(a), long = 0.24 + 0.26 * own;
    const path = [[x * 0.058, y * 0.058, 0.026], [x * 0.092, y * 0.092, -0.030], [x * 0.076, y * 0.076, -long * 0.5], [x * 0.030 + 0.03 * own, y * 0.030 + 0.05 * own, -long]].map(([px, py, pz]) => new THREE.Vector3(px, py, pz));
    const sides = 4, steps = simple ? 5 : 10;
    return painted(lock(path, t => 0.040 * Math.sin(Math.min(1, t * 1.02 + 0.16) * Math.PI) ** 0.8 * (1 - t * 0.5) + 0.001, steps, sides, 0.30),
      (_, at) => { const t = Math.floor(at / sides) / steps; return { rgb: [1, 0.72 - 0.52 * t, 0.26 - 0.22 * t], gloss: 0.2, glow: 1, sway: t * 0.8 }; });
  });
  return together([ball, ...flames].map(shape => hung(shape, () => [AHEAD, 2, 0, 0])));
}

const vertex = /* glsl */ `
  attribute vec4 aPaint;
  attribute vec4 aFx;
  attribute vec4 aSpine;
  varying vec4 vPaint;
  varying vec4 vFx;
  varying vec3 vSkin;
  varying vec3 vFace;
  varying vec3 vRight;
  varying vec3 vAhead;
  varying float vKind;
  varying float vBack;
  /** Where the spine is, so far behind the nape: the whole way round, swung by a wave that runs to the tail. */
  vec3 way(float back) {
    float angle = 2.3 - uTime * .085 + back, loose = .35 + .65 * smoothstep(0., 1.4, back);
    float swing = back * 4.4 - uTime * .85;
    float r = ${RIDE.toFixed(3)} + .085 * loose * sin(swing);
    return vec3(cos(angle) * r, .165 * loose * sin(swing + 1.25), sin(angle) * r);
  }
  void main() {
    vPaint = aPaint; vFx = aFx; vKind = aSpine.y;
    float back = aSpine.x;
    vec3 p = position, n = normal;
    vBack = back - p.z / ${RIDE.toFixed(3)};
    if (aSpine.y > .5 && aSpine.y < 1.5) {
      // The legs swim: each reaches and pulls in its turn.
      float pull = sin(uTime * 1.1 + aSpine.z) * .22;
      p.yz = spin(p.yz, pull); n.yz = spin(n.yz, pull);
    }
    float free = aFx.z * aFx.z;
    p.x += free * .070 * sin(uTime * 2.3 - vBack * 9. + p.y * 9.);
    p.y += free * .085 * sin(uTime * 1.9 - vBack * 8. + p.x * 8.);
    if (aSpine.x < -.1) p.y += .05 * sin(uTime * .9);
    // The head looks about it, a little outward: it knows it is watched.
    float turned = smoothstep(.0, .16, p.z) * step(-.1, back) * (.26 + .14 * sin(uTime * .37));
    float nod = smoothstep(.0, .16, p.z) * step(-.1, back) * (.05 + .09 * sin(uTime * .85));
    p.xz = spin(p.xz, turned); n.xz = spin(n.xz, turned);
    p.yz = spin(p.yz, nod); n.yz = spin(n.yz, nod);
    vec3 at = way(back), ahead = normalize(way(back - .02) - way(back + .02));
    vec3 right = normalize(cross(vec3(0., 1., 0.), ahead)), up = cross(ahead, right);
    // It leans into its turns.
    float lean = .38 * sin(back * 4.4 - uTime * .85) * smoothstep(.2, 1.2, back) * step(-.1, back);
    vec2 roll = spin(vec2(1., 0.), lean);
    vec3 r2 = right * roll.x + up * roll.y, u2 = up * roll.x - right * roll.y;
    vSkin = position; vFace = normal;
    vRight = inRoom(r2);
    vAhead = inRoom(ahead);
    stand(at + r2 * p.x + u2 * p.y + ahead * p.z, r2 * n.x + u2 * n.y + ahead * n.z);
  }
`;

const fragment = /* glsl */ `
  varying vec4 vPaint;
  varying vec4 vFx;
  varying vec3 vSkin;
  varying vec3 vFace;
  varying vec3 vRight;
  varying vec3 vAhead;
  varying float vKind;
  varying float vBack;
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    if (!gl_FrontFacing) n = -n;
    vec3 paint = vPaint.rgb;
    float light = sunlit(), gloss = vFx.x, ember = 0., open = vPaint.a;
    float breath = pow(.5 + .5 * sin(vBack * 2.35 - uTime * 1.25), 6.);
    if (vFx.w > .02) {
      float belly = smoothstep(.62, .74, -normalize(vFace).y);
      // Scales lie like roof tiles, each over the one behind it.
      float around = atan(vSkin.x, vSkin.y) / TAU * 26., along = vBack * 34.;
      float row = floor(along);
      vec2 f = vec2(fract(around + .5 * mod(row, 2.)) - .5, fract(along));
      float bow = 4. * f.x * f.x * .62;
      bool under = f.y < bow;
      vec2 tile = under ? vec2(f.x > 0. ? f.x - .5 : f.x + .5, f.y + 1.) : f;
      float edge = tile.y - 4. * tile.x * tile.x * .62;
      float px = fwidth(along), fine = 1. - smoothstep(.22, .75, px);
      float tip = under ? 1. - smoothstep(.0, .24, bow - f.y) : 0.;
      float root = under ? 0. : 1. - smoothstep(.0, .30, edge);
      vec3 tiled = normalize(n + vRight * tile.x * 1.7 * sign(vSkin.y + .02) - vAhead * (tile.y - .55) * .55);
      vec3 plated = normalize(n - vAhead * (fract(vBack * 21.) - .5) * .9);
      float seam = 1. - smoothstep(.02, .16, fract(vBack * 21.));
      float own = fract(sin(dot(vec2(floor(around + .5 * mod(row, 2.)), row), vec2(12.9, 78.2))) * 43758.5);
      vec3 hide = paint * (.62 + .62 * own) + vec3(.62, .25, .045) * tip * tip * tip * .55;
      hide *= 1. - .78 * root;
      vec3 plate_ = mix(vec3(.80, .46, .13), vec3(.96, .72, .34), smoothstep(.3, 1., fract(vBack * 21.))) * (1. - .72 * seam);
      float k = vFx.w * fine;
      n = normalize(mix(n, mix(tiled, plated, belly), k));
      paint = mix(paint, mix(hide, plate_, belly), mix(vFx.w * .45, vFx.w, fine));
      gloss = mix(gloss, mix(.72, .85, belly), vFx.w);
      ember = (root * (1. - belly) + seam * belly * .5) * vFx.w * fine * (.02 + 1.25 * breath);
    }
    float sun = max(0., dot(n, uKey)), facing = clamp(dot(n, toEye), 0., 1.);
    vec3 seen = studio(reflect(-toEye, n));
    vec3 colour = paint * (vec3(.20, .17, .20) + vec3(1.55, 1.40, 1.22) * sun) * open;
    // Lacquer: the lamps slide over it in its own colour, and stand white only where they are brightest.
    float lum = dot(seen, vec3(.3, .5, .2));
    colour += (seen * paint * 1.25 + seen * smoothstep(.9, 2.6, lum) * .11) * gloss * gloss * open;
    colour += vec3(.50, .085, .030) * pow(1. - facing, 4.) * .55;
    colour *= mix(.40, 1., light);
    colour += vec3(1.9, .36, .04) * ember;
    colour = mix(colour, vPaint.rgb * 1.55, clamp(vFx.y * (.55 + .45 * breath + step(.95, vFx.y)), 0., 1.));
    if (vFx.y > .9 && vKind < .5) {
      // A slit pupil in the burning eye.
      vec3 eye = vec3(abs(vSkin.x), vSkin.yz) / ${HEAD.toFixed(3)} - vec3(.176, .148, .205 - ${NAPE.toFixed(3)});
      float slit = length(eye.yz * vec2(.34, 1.)), iris = length(eye.yz);
      colour = mix(vec3(2.1, 1.25, .25), vec3(1.25, .22, .02), smoothstep(.010, .036, iris)) * smoothstep(.0045, .0085, slit);
    }
    if (vKind > 1.5) {
      if (vFx.y < .5) {
        // Nacre: the colours of the sea slide over it as it turns.
        float swirl = sin(vSkin.y * 60. + sin(vSkin.x * 44. + uTime * .8) * 1.8 + uTime * .5);
        vec3 sheen = .5 + .5 * cos(TAU * (facing * 1.1 + swirl * .10) + vec3(0., 1.9, 3.9));
        colour = mix(vec3(1., .86, .62), sheen, .32) * (.55 + .75 * facing) + studio(reflect(-toEye, n)) * .35;
      } else colour = mix(vec3(1.9, 1.15, .34), vPaint.rgb * vec3(1.5, 1.0, .8), smoothstep(.0, .62, vFx.z));
    }
    gl_FragColor = vec4(colour, 1.);
    ${RING_FRAGMENT_END}
  }
`;

export function dragonMaterial(): THREE.ShaderMaterial {
  const material = ringMaterial(vertex, fragment);
  material.side = THREE.DoubleSide;
  return material;
}
