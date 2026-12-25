import * as THREE from 'three';
import { worldMap } from '../legend/legendShader.js';
import { joined, made, seated, type Seat } from './ringShapes.js';
import { RING_FRAGMENT_END, ringMaterial } from './ringShader.js';

/**
 * THE RING WORLD: a valley of land, sea and cities bent all the way round a planet, held between two walls. The sun stands
 * low over it, the planet's own shadow crosses it, and the cities in that night light up. As the ring turns, every place on
 * it has its morning. A shape's point is (how far out, how high, how far along the orbit); its seat gives the angle.
 */
const KIND = { land: 0, wall: 1, hull: 2, ivory: 3, light: 4 } as const;
/** The valley's two shores: the painted picture runs from one to the other (`tools/legend-rings/arcadia.glsl`). */
const SHORE = [1.26, 1.78] as const;
const floorAt = (t: number): Corner => [SHORE[0] + (SHORE[1] - SHORE[0]) * t, -0.045 + 0.125 * t - 0.045 * Math.sin(t * Math.PI)];

type Corner = readonly [out: number, high: number];
/** Once round the band's cut, from the outer shore over the wall and the hull back to the inner one: each corner, and what the face that ends there is made of. */
const CUT: readonly (readonly [number, number, number])[] = [
  [1.795, 0.132, KIND.wall], [1.806, 0.138, KIND.light], [1.840, 0.120, KIND.ivory], [1.848, 0.020, KIND.hull], [1.822, -0.018, KIND.ivory],
  [1.630, -0.118, KIND.hull], [1.612, -0.108, KIND.ivory], [1.520, -0.116, KIND.hull], [1.505, -0.130, KIND.ivory], [1.262, -0.108, KIND.hull],
  [1.226, -0.078, KIND.ivory], [1.222, -0.020, KIND.hull], [1.236, 0.004, KIND.ivory], [1.246, 0.002, KIND.light], [1.260, -0.045, KIND.wall],
];

function band(segments: number, rows: number): THREE.BufferGeometry {
  const place: number[] = [], normal: number[] = [], kinds: number[] = [], seats: number[] = [];
  const across = (from: Corner, to: Corner): Corner => { const long = Math.hypot(to[0] - from[0], to[1] - from[1]); return [-(to[1] - from[1]) / long, (to[0] - from[0]) / long]; };
  const face = (from: Corner, to: Corner, nFrom: Corner, nTo: Corner, kind: number): void => {
    for (let i = 0; i < segments; i++) {
      const a = i / segments * Math.PI * 2, b = (i + 1) / segments * Math.PI * 2;
      for (const [corner, n, angle] of [[from, nFrom, a], [to, nTo, a], [to, nTo, b], [from, nFrom, a], [to, nTo, b], [from, nFrom, b]] as const) {
        place.push(corner[0], corner[1], 0);
        normal.push(n[0], n[1], 0);
        kinds.push(kind);
        // The angle past the last seam is a whole turn, so the picture runs on through it.
        seats.push(angle, 0, 0, 0);
      }
    }
  };
  const slope = (t: number): Corner => across(floorAt(t - 0.01), floorAt(t + 0.01));
  for (let i = 0; i < rows; i++) face(floorAt(i / rows), floorAt((i + 1) / rows), slope(i / rows), slope((i + 1) / rows), KIND.land);
  let from = floorAt(1);
  for (const [out, high, kind] of CUT) { const to: Corner = [out, high], n = across(from, to); face(from, to, n, n, kind); from = to; }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  shape.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  shape.setAttribute('aSeat', new THREE.Float32BufferAttribute(seats, 4));
  return shape;
}

const box = (out: number, high: number, along: number, size: readonly [number, number, number], kind: number): THREE.BufferGeometry =>
  made(new THREE.BoxGeometry(...size).translate(out, high, along), kind);

/** A thin bridge over the valley from wall to wall, a lit rail along its back. */
function arch(simple: boolean): THREE.BufferGeometry {
  const steps = simple ? 4 : 12, parts: THREE.BufferGeometry[] = [];
  const at = (t: number): Corner => [1.241 + 0.560 * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0.132 * t + 0.115 * Math.sin(t * Math.PI) ** 0.8];
  for (let i = 0; i < steps; i++) {
    const a = at(i / steps), b = at((i + 1) / steps), long = Math.hypot(b[0] - a[0], b[1] - a[1]), lean = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (const [size, lift, kind] of [[[long * 1.05, 0.010, 0.026], 0, KIND.ivory], [[long * 1.05, 0.004, 0.008], 0.0065, KIND.light]] as const)
      parts.push(made(new THREE.BoxGeometry(...size).translate(0, lift, 0).rotateZ(lean).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0), kind));
  }
  return joined(parts);
}

/** A harbour tower standing out from the outer wall, its docks stepped like a spire. */
function tower(simple: boolean): THREE.BufferGeometry {
  const parts = [
    box(1.858, 0.055, 0, [0.040, 0.170, 0.130], KIND.hull), box(1.884, 0.055, 0, [0.024, 0.110, 0.085], KIND.ivory),
    box(1.920, 0.055, 0, [0.060, 0.050, 0.044], KIND.hull), box(1.950, 0.055, 0, [0.020, 0.086, 0.064], KIND.ivory),
    box(1.990, 0.055, 0, [0.070, 0.013, 0.013], KIND.ivory), box(2.026, 0.055, 0, [0.009, 0.020, 0.020], KIND.light),
  ];
  if (!simple) for (const side of [-1, 1]) parts.push(
    box(1.926, 0.055 + side * 0.044, 0, [0.090, 0.008, 0.015], KIND.ivory), box(1.934, 0.055, side * 0.044, [0.105, 0.013, 0.008], KIND.ivory),
    box(1.893, 0.055 + side * 0.060, 0, [0.005, 0.005, 0.076], KIND.light), box(1.958, 0.055 + side * 0.044, 0, [0.022, 0.004, 0.050], KIND.light),
  );
  return joined(parts);
}

/** A slim city spire on the outer wall. */
const spire = (tall: number): THREE.BufferGeometry => joined([
  box(1.822, 0.135 + tall * 0.25, 0, [0.020, tall * 0.5, 0.030], KIND.hull), box(1.822, 0.135 + tall * 0.62, 0, [0.011, tall * 0.5, 0.014], KIND.ivory), box(1.822, 0.135 + tall * 0.9, 0, [0.004, tall * 0.2, 0.004], KIND.light),
]);

const around = (count: number, shift = 0): Seat[] => Array.from({ length: count }, (_, i) => [(i + shift) / count * Math.PI * 2, 0, 0, 0] as const);

export function arcadiaGeometry(simple = false): THREE.BufferGeometry {
  const parts = [band(simple ? 64 : 192, simple ? 2 : 6), seated(arch(simple), around(8)), seated(tower(simple), around(8, 0.5))];
  if (!simple) [0.10, 0.065, 0.085, 0.05].forEach((tall, i) => parts.push(seated(spire(tall), around(16, 0.18 + i * 0.21))));
  return joined(parts);
}

const vertex = /* glsl */ `
  attribute vec4 aSeat;
  attribute float aKind;
  varying float vKind;
  varying vec3 vPlace;
  varying float vTurn;
  varying vec3 vRound;
  varying vec3 vAway;
  void main() {
    vKind = aKind;
    vPlace = position;
    float angle = aSeat.x + uTime * .022;
    vTurn = (aSeat.x + position.z / position.x) / TAU;
    vec3 away = vec3(cos(angle), 0., sin(angle)), side = vec3(-sin(angle), 0., cos(angle));
    vRound = inRoom(side);
    vAway = inRoom(away);
    stand(away * position.x + side * position.z + vec3(0., position.y, 0.), away * normal.x + side * normal.z + vec3(0., normal.y, 0.));
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uColour;
  uniform sampler2D uForm;
  uniform sampler2D uHull;
  varying float vKind;
  varying vec3 vPlace;
  varying float vTurn;
  varying vec3 vRound;
  varying vec3 vAway;
  /** The form picture holds two strips: slopes and cities below, water and cloud above. */
  vec2 lower(vec2 at) { return vec2(at.x, clamp(at.y, .02, .98) * .5); }
  vec2 upper(vec2 at) { return vec2(at.x, clamp(at.y, .02, .98) * .5 + .5); }
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    float facing = clamp(dot(n, toEye), 0., 1.);
    float light = sunlit();
    vec3 colour;
    if (vKind < .5) {
      vec2 at = vec2(vTurn, (vPlace.x - ${SHORE[0].toFixed(3)}) / ${(SHORE[1] - SHORE[0]).toFixed(3)});
      vec3 ground = texture2D(uColour, at).rgb, form = texture2D(uForm, lower(at)).rgb;
      float water = texture2D(uForm, upper(at)).r;
      vec2 drift = vec2(uTime * .0011, 0.), sunward = vec2(dot(vRound, uLowKey), dot(vAway, uLowKey)) * vec2(.0024, .045);
      float cloud = texture2D(uForm, upper(at + drift)).g, shade = texture2D(uForm, upper(at + drift + sunward)).g;
      vec2 slope = (form.rg - .5) * 2.;
      vec3 hill = normalize(n - vRound * slope.x * 1.1 - vAway * slope.y * 1.1);
      float high = dot(n, uLowKey);
      float day = smoothstep(-.02, .20, high) * light;
      float lit = clamp(dot(hill, uLowKey) * 1.7 + .16, 0., 1.6) * day;
      // Low sun is red: morning runs along the land ahead of the light.
      vec3 sun = mix(vec3(1.35, .46, .16), vec3(1.32, 1.20, 1.04), smoothstep(.02, .62, min(high * 2.2, light)));
      colour = ground * (sun * lit * (1. - .55 * shade) * 1.25 + vec3(.012, .022, .048));
      vec3 half_ = normalize(uLowKey + toEye);
      colour += sun * water * day * (1. - cloud) * (pow(max(0., dot(n, half_)), 48.) * .9 + pow(max(0., dot(n, half_)), 8.) * .10);
      colour = mix(colour, sun * (.10 + 1.7 * max(0., high)) * light + vec3(.014, .022, .045), cloud * .92);
      colour += vec3(1.75, 1.02, .42) * form.b * (1. - smoothstep(.0, .35, day)) * (1. - cloud * .8) * 1.5;
      // Air lies in the valley: deeper along the walls and where the eye runs along the ground.
      float banks = smoothstep(.36, .5, abs(at.y - .5));
      colour = mix(colour, vec3(.16, .42, .95) * (.02 + .75 * day), .05 + .16 * banks + .42 * pow(1. - facing, 4.));
    } else if (vKind < 2.5) {
      bool wall = vKind < 1.5;
      vec2 at = wall ? vec2(vTurn * 24., vPlace.y * 5.) : vec2(vTurn * 9., vPlace.x > 1.8 ? vPlace.y * 1.6 + .3 : vPlace.x * 1.6);
      vec3 plates = texture2D(uHull, at).rgb;
      vec3 face = normalize(n + (plates.b - .5) * .22 * vRound);
      vec3 seen = studio(reflect(-toEye, face));
      float sun = max(0., dot(face, uKey));
      vec3 body = mix(vec3(.050, .060, .082), vec3(.32, .34, .38), smoothstep(.2, .8, plates.b));
      colour = (body * (.16 + 1.15 * sun) + seen * mix(.10, .26, plates.b)) * (.12 + .88 * plates.r * plates.r) * mix(.35, 1., light);
      colour += vec3(1.6, 1.05, .50) * plates.g * .85 * mix(1., .55, light);
      if (!wall && vPlace.x > 1.52 && vPlace.x < 1.612 && vPlace.y < -.1) {
        // Ships' light running in the trench down the middle of the hull.
        float run = fract(vTurn * 36. - uTime * .16), other = fract(vTurn * 36. + uTime * .12);
        colour += vec3(.25, .85, 1.5) * (exp(-run * 9.) * strip(vPlace.x - 1.588, .008) + exp(-other * 9.) * strip(vPlace.x - 1.544, .008)) * 1.6;
      }
    } else if (vKind < 3.5) {
      vec3 seen = studio(reflect(-toEye, n));
      float sun = max(0., dot(n, uKey));
      colour = (vec3(.62, .64, .68) * (.10 + .95 * sun) + seen * .22 + vec3(.3, .45, .7) * pow(1. - facing, 4.) * .4) * mix(.32, 1., light);
    } else {
      float pulse = .75 + .25 * sin(vTurn * TAU * 20. - uTime * 1.4);
      colour = vec3(.30, .92, 1.55) * pulse;
    }
    gl_FragColor = vec4(colour, 1.);
    ${RING_FRAGMENT_END}
  }
`;

export function arcadiaMaterial(colour: THREE.Texture, form: THREE.Texture, hull: THREE.Texture): THREE.ShaderMaterial {
  const plates = worldMap(hull);
  plates.wrapT = THREE.RepeatWrapping;
  const material = ringMaterial(vertex, fragment, { uColour: { value: worldMap(colour, true) }, uForm: { value: worldMap(form) }, uHull: { value: plates } });
  material.side = THREE.DoubleSide;
  return material;
}
