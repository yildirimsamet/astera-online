import * as THREE from 'three';
import { joined, made, seated, type Seat } from './ringShapes.js';
import { RING_FRAGMENT_END, ringMaterial } from './ringShader.js';

/**
 * THE WATCH ROUND THE WORLD: a true gear train. An inner wheel drives twelve pinions and they drive the wheel outside them,
 * tooth in gap, one tooth a second. The world is the arbor its hands turn on, and they tell the time where the player is.
 * Everything is cut flat in a plane seen from above (x right, y up the dial, z toward the eye) and laid into the ring's plane.
 */
const KIND = { gold: 0, steel: 1, ruby: 2, dial: 3, blue: 4, rose: 5 } as const;
/** What turns a part: nothing, the inner wheel, the outer wheel, its own pinion, the balance, or one of the hands. */
const MOVER = { still: 0, inner: 1, outer: 2, pinion: 3, balance: 4, hour: 5, minute: 6, second: 7 } as const;

/** The train. Pinions spaced evenly mesh with both wheels because `(inner + outer) / pinions` is whole. */
export const TRAIN = { inner: 68, pinion: 10, outer: 88, pinions: 12, tooth: 0.04 } as const;
const pitch = (teeth: number): number => teeth * TRAIN.tooth / 2;
const ORBIT = pitch(TRAIN.inner) + pitch(TRAIN.pinion);
const DIAL = [1.845, 2.02] as const;

type Point = readonly [number, number];
const round = (radius: number, steps: number): Point[] => Array.from({ length: steps }, (_, i) => [Math.cos(i / steps * Math.PI * 2) * radius, Math.sin(i / steps * Math.PI * 2) * radius] as const);
/** The outline of a wheel's teeth, one of them centred at angle 0. `inward` cuts them for a wheel that is driven from inside. */
function toothed(teeth: number, inward = false): Point[] {
  const m = TRAIN.tooth, r = pitch(teeth), step = Math.PI * 2 / teeth;
  const root = inward ? r + m * 1.15 : r - m * 1.15, tip = inward ? r - m * 0.95 : r + m * 0.95;
  return Array.from({ length: teeth }, (_, i) => ([[root, -0.31], [tip, -0.15], [tip, 0.15], [root, 0.31]] as const)
    .map(([radius, at]): Point => [Math.cos((i + at) * step) * radius, Math.sin((i + at) * step) * radius])).flat();
}

function cut(outline: readonly Point[], holes: readonly (readonly Point[])[], thick: number, bevel: number, kind: number, lift = 0): THREE.BufferGeometry {
  const points = (from: readonly Point[]) => from.map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.Shape(points(outline));
  shape.holes = holes.map(hole => new THREE.Path(points(hole)));
  const body = new THREE.ExtrudeGeometry(shape, { depth: thick - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 1 });
  body.translate(0, 0, lift - (thick - bevel * 2) / 2);
  return made(body, kind);
}

/** The windows between a pinion's spokes. */
const windows = (count: number, from: number, to: number, spoke: number): Point[][] => Array.from({ length: count }, (_, i) => {
  const step = Math.PI * 2 / count, start = i * step, out: Point[] = [];
  for (const [radius, order] of [[to, 1], [from, -1]] as const) for (let k = 0; k <= 4; k++) {
    const half = step / 2 - spoke / radius, a = start + (order > 0 ? -half + k / 4 * half * 2 : half - k / 4 * half * 2);
    out.push([Math.cos(a) * radius, Math.sin(a) * radius]);
  }
  return out;
});

const lathed = (profile: readonly Point[], sides: number, kind: number): THREE.BufferGeometry =>
  made(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides).rotateX(Math.PI / 2), kind);

/** A jewel in its gold collar: what a watch's wheels turn on. */
const jewel = (size: number, lift: number, sides: number): THREE.BufferGeometry[] => [
  lathed([[size * 1.05, 0.026 + lift], [size * 1.5, 0.036 + lift], [size * 1.75, 0.020 + lift]], sides, KIND.gold),
  lathed([[0.0005, 0.044 + lift], [size * 0.55, 0.040 + lift], [size * 1.08, 0.027 + lift]], sides, KIND.ruby),
];

const hand = (points: readonly Point[], kind: number, lift: number, simple: boolean): THREE.BufferGeometry =>
  cut([...points, ...[...points].reverse().filter(([x]) => x > 0).map(([x, y]): Point => [-x, y])], [], 0.016, simple ? 0 : 0.005, kind, lift);

export function chronosGeometry(simple = false): THREE.BufferGeometry {
  const bevel = simple ? 0 : 0.007, parts: THREE.BufferGeometry[] = [];
  const seat = (shape: THREE.BufferGeometry, ...seats: Seat[]): void => { parts.push(seated(shape, seats)); };
  seat(cut(toothed(TRAIN.inner), [round(1.215, simple ? 48 : 128)], 0.05, bevel, KIND.gold), [MOVER.inner, 0, 0, 0]);
  seat(cut(round(1.84, simple ? 64 : 160), [toothed(TRAIN.outer, true)], 0.05, bevel, KIND.steel), [MOVER.outer, 0, 0, 0]);

  const front = TRAIN.pinions * 3 / 4;
  const places = Array.from({ length: TRAIN.pinions }, (_, i) => i).filter(i => i !== front);
  const own = (i: number): Seat => [MOVER.pinion, i / TRAIN.pinions * Math.PI * 2, ORBIT, i];
  for (const [even, kind, spokes] of [[0, KIND.rose, 5], [1, KIND.gold, 3]] as const) {
    const wheel = cut(toothed(TRAIN.pinion), simple ? [] : windows(spokes, 0.055, 0.128, spokes === 3 ? 0.020 : 0.011), 0.045, bevel, kind);
    seat(joined([wheel, ...(simple ? [] : jewel(0.026, 0, 12))]), ...places.filter(i => i % 2 === even).map(own));
  }
  // At six o'clock the balance beats: the heart of the watch, in its own cage.
  const heart: Seat = [MOVER.balance, front / TRAIN.pinions * Math.PI * 2, ORBIT, 1], cage: Seat = [MOVER.still, front / TRAIN.pinions * Math.PI * 2, ORBIT, 1];
  seat(joined([cut(round(0.165, simple ? 16 : 40), [round(0.142, simple ? 16 : 40)], 0.034, simple ? 0 : 0.006, KIND.gold, 0.012), cut([[-0.15, -0.010], [0.15, -0.010], [0.15, 0.010], [-0.15, 0.010]], [], 0.016, 0, KIND.gold, 0.012),
    ...(simple ? [] : round(0.172, 10).map(([x, y]) => made(new THREE.SphereGeometry(0.011, 6, 4).translate(x, y, 0.012), KIND.blue)))]), heart);
  if (!simple) {
    const coil = Array.from({ length: 90 }, (_, i) => { const a = i / 90 * Math.PI * 9, r = 0.028 + 0.085 * i / 90; return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.034); });
    seat(made(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 130, 0.0024, 3), KIND.blue), heart);
    const ribs = [0, 1, 2].map(i => cut([[-0.012, 0], [-0.009, 0.215], [0.009, 0.215], [0.012, 0]], [], 0.014, 0.003, KIND.steel, 0.062).rotateZ(i * Math.PI * 2 / 3));
    seat(joined([...ribs, ...jewel(0.030, 0.036, 14)]), cage);
    seat(cut(round(0.232, 40), [round(0.212, 40)], 0.024, 0.005, KIND.steel, 0.058), cage);
  }

  const centre: Seat = [MOVER.still, 0, 0, 0];
  seat(cut(round(DIAL[1], simple ? 64 : 160), [round(DIAL[0], simple ? 64 : 160)], 0.030, 0, KIND.dial), centre);
  if (!simple) for (const radius of DIAL) seat(made(new THREE.TorusGeometry(radius, 0.0085, 4, 160).translate(0, 0, 0.014), KIND.gold), centre);
  // Applied hour marks: a double one at twelve.
  for (let hour = 0; hour < 12; hour++) for (const beside of hour === 0 ? [-0.030, 0.030] : [0]) {
    const wide = hour % 3 === 0 ? 0.019 : 0.014, long = hour % 3 === 0 ? 0.064 : 0.050;
    seat(cut([[beside - wide, 1.932 - long], [beside + wide, 1.932 - long], [beside + wide, 1.932 + long], [beside - wide, 1.932 + long]], [], 0.030, simple ? 0 : 0.008, KIND.gold, 0.026).rotateZ(-hour / 12 * Math.PI * 2), centre);
  }

  seat(hand([[0.030, 1.17], [0.024, 1.30], [0.075, 1.40], [0.070, 1.47], [0.020, 1.57], [0.001, 1.72]], KIND.blue, 0.072, simple), [MOVER.hour, 0, 0, 0]);
  seat(hand([[0.026, 1.17], [0.018, 1.50], [0.054, 1.62], [0.050, 1.69], [0.014, 1.80], [0.001, 1.965]], KIND.blue, 0.092, simple), [MOVER.minute, 0, 0, 0]);
  seat(joined([hand([[0.013, 1.165], [0.008, 1.80], [0.001, 2.0]], KIND.ruby, 0.112, simple), made(new THREE.OctahedronGeometry(0.040, 0).scale(0.8, 1.5, 0.7).translate(0, 1.79, 0.112), KIND.ruby)]), [MOVER.second, 0, 0, 0]);
  if (!simple) seat(cut(round(1.185, 128), [round(1.160, 128)], 0.13, 0.008, KIND.rose, 0.05), centre);
  return joined(parts);
}

const vertex = /* glsl */ `
  attribute vec4 aSeat;
  attribute float aKind;
  /** The player's own clock: hours, minutes and seconds as parts of a turn. */
  uniform vec3 uHands;
  varying float vKind;
  varying vec2 vPlace;
  varying vec2 vOwn;
  varying vec3 vAlong;
  varying vec3 vAcross;
  varying float vHeart;
  const float INNER = ${TRAIN.inner.toFixed(1)}, PINION = ${TRAIN.pinion.toFixed(1)}, OUTER = ${TRAIN.outer.toFixed(1)};
  /** One tooth a second: a quick step, a little past, and back. */
  float ticks(float t) {
    float f = fract(t);
    return floor(t) + smoothstep(0., .16, f) + .10 * sin(clamp((f - .10) / .30, 0., 1.) * 9.42) * exp(-f * 9.);
  }
  float pinionTurn(float at, float inner) { return at + TAU * .5 - TAU * .5 / PINION + INNER / PINION * (at - inner); }
  void main() {
    vKind = aKind;
    float inner = -ticks(uTime) * TAU / INNER;
    float mover = aSeat.x, turn = 0.;
    if (mover > .5 && mover < 1.5) turn = inner;
    else if (mover > 1.5 && mover < 2.5) turn = -(TAU / OUTER) * (.5 - PINION * pinionTurn(0., inner) / TAU);
    else if (mover > 2.5 && mover < 3.5) turn = pinionTurn(aSeat.y, inner);
    else if (mover > 3.5 && mover < 4.5) turn = 2.5 * sin(uTime * TAU * .5);
    else if (mover > 4.5 && mover < 5.5) turn = -uHands.x * TAU;
    else if (mover > 5.5 && mover < 6.5) turn = -uHands.y * TAU;
    else if (mover > 6.5) turn = -uHands.z * TAU;
    vHeart = mover > 3.5 && mover < 4.5 ? 1. : 0.;
    vec2 flat_ = spin(position.xy, turn);
    vOwn = position.xy;
    vec2 face = spin(normal.xy, turn);
    vec2 at = flat_ + vec2(cos(aSeat.y), sin(aSeat.y)) * aSeat.z;
    vPlace = at;
    // The brushing follows each wheel's own middle.
    vec2 away = length(position.xy) > 1e-4 ? spin(normalize(position.xy), turn) : vec2(1., 0.);
    vAlong = inRoom(vec3(away.x, 0., -away.y));
    vAcross = inRoom(vec3(-away.y, 0., -away.x));
    stand(vec3(at.x, position.z, -at.y), vec3(face.x, normal.z, -face.y));
  }
`;

const fragment = /* glsl */ `
  varying float vKind;
  varying vec2 vPlace;
  varying vec2 vOwn;
  varying vec3 vAlong;
  varying vec3 vAcross;
  varying float vHeart;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    if (!gl_FrontFacing) n = -n;
    vec3 along = normalize(vAlong), across = normalize(vAcross);
    float light = mix(.32, 1., sunlit()), sun = max(0., dot(n, uKey));
    float level = smoothstep(.8, .95, abs(dot(n, normalize(cross(along, across)))));
    float r = length(vOwn), a = atan(vOwn.y, vOwn.x);
    vec3 colour;
    if (vKind < .5 || vKind > 4.5) {
      // Sunray brushing: a wheel is polished from its middle out, so its light turns like a fan.
      float ray = hash(vec2(floor(a * 140.), 3.)) - .5;
      vec3 face = normalize(n + level * (along * .34 + across * (ray * .16 + .22 * sin(a * 2.))));
      if (r > 1.2 && r < 1.34 && vKind < .5) {
        // Engine-turned waves on the inner wheel.
        float wave = sin(r * 210. + 1.6 * sin(a * 68.));
        face = normalize(n + level * (along * wave * .30 + across * .16 * cos(a * 68.) * wave));
      }
      colour = gold(face, toEye);
      if (vKind > 4.5) colour *= vec3(1.06, .74, .72);
      colour *= light;
    } else if (vKind < 1.5) {
      // Dark ruthenium in broad stripes, each one leaning its own way.
      float stripe = fract(a * 88. / TAU * .5) - .5;
      vec3 face = normalize(n + level * (across * stripe * .62 + along * .12));
      vec3 seen = studio(reflect(-toEye, face));
      colour = (seen * vec3(.62, .68, .80) + vec3(.020, .024, .036) + vec3(.07, .08, .10) * sun) * light;
    } else if (vKind < 2.5) {
      vec3 seen = studio(reflect(-toEye, n)), deep = studio(refract(-toEye, n, .57));
      colour = vec3(.55, .008, .035) + vec3(1.1, .05, .12) * deep + seen * .55;
      colour *= mix(.6, 1., light);
    } else if (vKind < 3.5) {
      // Aventurine glass: a night sky of copper stars, with the minutes printed on it.
      float R = length(vPlace), turn = atan(vPlace.x, vPlace.y) / TAU;
      vec3 seen = studio(reflect(-toEye, n));
      colour = vec3(.004, .012, .050) + vec3(.01, .04, .14) * smoothstep(1.84, 2.02, R) + seen * vec3(.014, .020, .040);
      vec2 grid = vec2(turn * 760., R * 118.), cell = floor(grid);
      float own = hash(cell), px = fwidth(R) * 118.;
      vec2 off = (vec2(hash(cell + 3.), hash(cell + 5.)) - .5) * .7;
      float speck = step(.72, own) * (1. - smoothstep(.06 + .16 * hash(cell + 11.), .24 + .16 * hash(cell + 11.) + px * .2, length(fract(grid) - .5 - off)));
      float wink = pow(max(0., sin(own * 90. + dot(toEye, vec3(23., 31., 17.)) + uTime * 1.3)), 6.);
      colour += mix(vec3(.55, .72, 1.2), vec3(1.2, .80, .45), hash(cell + 9.)) * speck * (.10 + 1.5 * wink);
      float minute = abs(fract(turn * 60. + .5) - .5) / 60. * TAU * R;
      float fifth = step(abs(fract(turn * 12. + .5) - .5) * 5., .5);
      float mark = (1. - smoothstep(.0028, .0028 + fwidth(R), minute)) * step(1.978, R) * step(R, 2.006) * (1. - fifth);
      colour = mix(colour, vec3(1., .78, .42) * .9, mark);
      colour *= mix(.55, 1., light);
    } else {
      // Steel blued by fire.
      vec3 face = normalize(n + level * across * .5 * sign(vOwn.x) + along * .25 * level);
      vec3 seen = studio(reflect(-toEye, face));
      colour = (seen * vec3(.22, .55, 1.5) + vec3(.010, .045, .22) + vec3(.03, .12, .45) * sun) * light;
    }
    gl_FragColor = vec4(colour, 1.);
    ${RING_FRAGMENT_END}
  }
`;

export function chronosMaterial(): THREE.ShaderMaterial {
  const material = ringMaterial(vertex, fragment, { uHands: { value: new THREE.Vector3() } });
  material.side = THREE.DoubleSide;
  return material;
}

/** The hands at one moment, as parts of a turn; the second hand steps with the train. */
export function handsAt(now: Date): readonly [number, number, number] {
  const seconds = now.getSeconds(), minutes = now.getMinutes() + seconds / 60, hours = now.getHours() % 12 + minutes / 60;
  const f = now.getMilliseconds() / 1000, step = Math.min(1, f / 0.16);
  return [hours / 12, minutes / 60, (seconds - 1 + step * step * (3 - 2 * step)) / 60];
}
