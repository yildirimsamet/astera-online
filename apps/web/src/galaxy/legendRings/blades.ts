import * as THREE from 'three';
import { joined, made, plate, seated, type Seat } from './ringShapes.js';
import { RING_FRAGMENT_END, ringMaterial } from './ringShader.js';

/**
 * THE GUARD OF BLADES: great swords stand round the world with their points outward, and one after another each draws, turns
 * once in its own hand and falls back into line. A sword is built lying along +Y, pommel at 0 and point at 1.
 */
const KIND = { steel: 0, gold: 1, grip: 2, gem: 3, wheel: 4 } as const;
const GREAT = 12;

/** Half the blade's width along its length: a waist above the guard, a belly, then the point. */
const WIDTHS: readonly (readonly [number, number])[] = [[0.25, 0.058], [0.29, 0.070], [0.40, 0.056], [0.56, 0.058], [0.72, 0.073], [0.82, 0.066], [0.92, 0.036], [1, 0.0005]];

function blade(simple: boolean): THREE.BufferGeometry {
  const places: number[] = [];
  const rows = simple ? WIDTHS.filter((_, i) => i % 2 === 0 || i === WIDTHS.length - 1) : WIDTHS;
  // Edge, bevel, the lip of the fuller, its floor.
  const across = simple ? [[-1, 0], [0, 0.018], [1, 0]] as const : [[-1, 0], [-0.66, 0.015], [-0.30, 0.018], [-0.20, 0.008], [0.20, 0.008], [0.30, 0.018], [0.66, 0.015], [1, 0]] as const;
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i + 1 < across.length; i++) for (const side of [1, -1]) {
    const at = (row: number, col: number): number[] => {
      const [y, w] = rows[row]!, [x, z] = across[col]!;
      return [x * w, y, z * side * Math.min(1, w / 0.04)];
    };
    const [a, b, c, d] = [at(r, i), at(r, i + 1), at(r + 1, i + 1), at(r + 1, i)];
    for (const point of side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) places.push(...point);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  shape.computeVertexNormals();
  return made(shape, KIND.steel);
}

function sword(simple: boolean): THREE.BufferGeometry {
  const wing = (side: number): THREE.BufferGeometry => {
    // Three feathers of a wing, swept toward the point.
    const outline = [[0, 0.196], [0.06, 0.198], [0.125, 0.226], [0.180, 0.290], [0.200, 0.375], [0.160, 0.318], [0.160, 0.362], [0.122, 0.300], [0.120, 0.338], [0.086, 0.282], [0.045, 0.272], [0, 0.290]] as const;
    const shape = plate(outline.map(([x, y]) => [x * side, y] as const), 0.034, simple ? 0 : 0.008);
    return made(shape, KIND.gold);
  };
  const turned = (profile: readonly (readonly [number, number])[], sides: number, kind: number) => made(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides), kind);
  const gem = (size: number, y: number, z: number, flat: number): THREE.BufferGeometry => {
    const stone = new THREE.OctahedronGeometry(size, 0);
    stone.scale(0.8, 1.35, flat);
    stone.translate(0, y, z);
    return made(stone, KIND.gem);
  };
  const parts = [blade(simple), wing(1), wing(-1), gem(0.030, 0.240, 0.014, 0.6), gem(0.030, 0.240, -0.014, 0.6)];
  if (simple) parts.push(turned([[0.012, 0.03], [0.012, 0.21]], 4, KIND.grip));
  else parts.push(
    turned([[0.0135, 0.055], [0.016, 0.13], [0.0135, 0.208]], 8, KIND.grip),
    turned([[0.001, 0.0], [0.020, 0.010], [0.027, 0.028], [0.020, 0.046], [0.0135, 0.056]], 8, KIND.gold),
    turned([[0.0135, 0.196], [0.022, 0.204], [0.022, 0.214], [0.0135, 0.222]], 8, KIND.gold),
  );
  return joined(parts);
}

export function bladeGeometry(simple = false): THREE.BufferGeometry {
  const seats: Seat[] = [];
  for (let i = 0; i < GREAT; i++) {
    const angle = i / GREAT * Math.PI * 2;
    // Angle, length, where the pommel stands, which rank.
    seats.push([angle, 0.76, 1.23, 0]);
    seats.push([angle + Math.PI / GREAT, 0.44, 1.29, 1]);
  }
  const swords = seated(sword(simple), seats);
  // The wheel they are sworn to: two thin gold hoops with a lit inscription between them.
  const sides = simple ? 40 : 128;
  const wheel = joined([
    made(new THREE.RingGeometry(1.155, 1.205, sides, 1).rotateX(-Math.PI / 2), KIND.wheel),
    ...(simple ? [] : [1.15, 1.21].map(radius => made(new THREE.TorusGeometry(radius, 0.007, 4, sides).rotateX(-Math.PI / 2), KIND.gold))),
  ]);
  return joined([swords, seated(wheel, [[0, 1, 0, 2]])]);
}

const vertex = /* glsl */ `
  attribute vec4 aSeat;
  attribute float aKind;
  varying float vKind;
  varying vec3 vPlace;
  varying float vDrawn;
  varying float vOwn;
  varying float vEdge;
  varying vec3 vOutward;
  varying vec3 vAcross;
  /** Half the blade's width at one place along it, the same line the shape was cut to. */
  float halfWidth(float y) {
    float w = mix(.070, .056, smoothstep(.29, .42, y));
    w = mix(w, .073, smoothstep(.50, .74, y));
    return mix(w, .0005, smoothstep(.74, 1.02, y));
  }
  void main() {
    vKind = aKind;
    vEdge = 0.;
    vOutward = vAcross = vec3(0.);
    vPlace = position;
    vOwn = aSeat.x;
    vDrawn = 0.;
    if (aSeat.w > 1.5) {
      vPlace.xz = spin(position.xz, 0.);
      vec3 hoop = position, face = normal;
      hoop.xz = spin(hoop.xz, uTime * .045);
      face.xz = spin(face.xz, uTime * .045);
      stand(hoop, face);
      return;
    }
    float angle = aSeat.x + uTime * .045;
    // The salute runs round the ring: each sword in turn is thrust out, turned once, and let back.
    float turn = fract(uTime / 9. - aSeat.x / TAU);
    float drawn = smoothstep(0., .035, turn) * (1. - smoothstep(.10, .19, turn));
    float roll = smoothstep(.02, .15, turn) * TAU;
    vDrawn = drawn;
    float pitch = mix(.62, -.62, aSeat.w) + .06 * sin(uTime * .8 + aSeat.x * 3.) + roll;
    float out_ = aSeat.z + .075 * drawn + .012 * sin(uTime * 1.1 + aSeat.x * 5.);
    vEdge = abs(position.x) / max(halfWidth(position.y), .004);
    vec3 p = position * aSeat.y, n = normal;
    p.xz = spin(p.xz, pitch); n.xz = spin(n.xz, pitch);
    // Lying along the radius: its length runs outward, its flat across the orbit.
    vec3 away = vec3(cos(angle), 0., sin(angle)), side = vec3(-sin(angle), 0., cos(angle));
    float rise = .02 * sin(uTime * .9 + aSeat.x * 2.);
    vec3 place = away * (out_ + p.y) + side * p.x + vec3(0., p.z + rise, 0.);
    vOutward = inRoom(away);
    vAcross = inRoom(side * cos(pitch) + vec3(0., sin(pitch), 0.));
    stand(place, away * n.y + side * n.x + vec3(0., n.z, 0.));
  }
`;

const fragment = /* glsl */ `
  varying float vKind;
  varying vec3 vPlace;
  varying float vDrawn;
  varying float vOwn;
  varying float vEdge;
  varying vec3 vOutward;
  varying vec3 vAcross;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
  /** Letters cut into the fuller: each a few strokes on a three by five grid, never the same two running. */
  float runes(vec2 at) {
    vec2 cell = vec2(floor(at.y / .048), 0.);
    vec2 p = vec2(at.x / .0085, fract(at.y / .048) * 6. - 3.);
    if (abs(p.y) > 2.3 || abs(p.x) > 1.25) return 0.;
    float ink = 0.;
    float a = hash(cell + 1.), b = hash(cell + 2.), c = hash(cell + 3.);
    float stem = abs(p.x - (a > .5 ? -.75 : .0));
    ink = max(ink, 1. - smoothstep(.16, .34, stem));
    ink = max(ink, 1. - smoothstep(.16, .36, abs(p.y - (b * 3. - 1.5) - p.x * (c > .5 ? 1.1 : -1.1))));
    ink = max(ink, (1. - smoothstep(.16, .36, abs(p.y + (c * 3. - 1.5) + p.x * (a > .5 ? .9 : -.9)))) * step(.3, b));
    return ink;
  }
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    if (!gl_FrontFacing) n = -n;
    float facing = clamp(dot(n, toEye), 0., 1.);
    float sun = max(0., dot(n, uKey)), light = mix(.35, 1., sunlit());
    float rim = pow(1. - facing, 4.);
    vec3 colour;
    if (vKind < .5) {
      // Polished steel, drawn along its length. Each face bows a little, so a glint slides down it instead of filling it.
      float side = abs(vPlace.x);
      vec3 bowed = normalize(n + vOutward * (vPlace.y - .62) * 1.5 + vAcross * vPlace.x * 5.);
      vec3 seen = studio(reflect(-toEye, bowed));
      float floor_ = 1. - smoothstep(.0125, .0150, side);
      colour = seen * vec3(.74, .86, 1.05) * 1.05 + vec3(.010, .015, .030) + vec3(.10, .125, .18) * sun;
      colour = mix(colour, vec3(.006, .012, .035) + seen * .12, floor_);
      // The ground edge: a hair of pure light.
      colour += vec3(.75, .9, 1.15) * smoothstep(.72, .98, vEdge) * (.35 + .65 * sun);
      colour *= light;
      colour += vec3(.35, .6, 1.) * rim * .30;
      float lit = .5 + .5 * sin(vPlace.y * 9. - uTime * 2.2 + vOwn * 4.);
      vec3 cold = vec3(.16, .80, 1.6);
      float along = smoothstep(.27, .31, vPlace.y) * (1. - smoothstep(.80, .90, vPlace.y));
      float soft = 1. - smoothstep(.0025, .009, fwidth(vPlace.y));
      float ink = runes(vPlace.xy) * along;
      colour = mix(colour, cold * (.7 + .8 * lit + 1.4 * vDrawn), ink * soft);
      // From far away the letters run together into one lit line.
      colour += cold * floor_ * along * mix(.42 + .4 * lit, .05, soft) + cold * vDrawn * (.10 + .6 * floor_ * along);
    } else if (vKind < 1.5) {
      colour = gold(normalize(n + vOutward * (vPlace.y - .27) * 5. + vAcross * vPlace.x * 4.), toEye) * light;
    } else if (vKind < 2.5) {
      float wire = smoothstep(.55, .9, sin(vPlace.y * 420. + atan(vPlace.z, vPlace.x) * 2.) * .5 + .5);
      colour = mix(vec3(.028, .035, .075) * (.4 + 1.6 * sun), vec3(.7, .5, .22) * (.25 + sun), wire * .7) * light + vec3(.1, .13, .2) * rim;
    } else if (vKind > 3.5) {
      float around = atan(vPlace.z, vPlace.x) / TAU, r = length(vPlace.xz);
      float ink = runes(vec2((r - 1.18) * .55, around * 4.8)) * (1. - smoothstep(.004, .012, fwidth(around) * 4.8));
      float run = pow(max(0., .5 + .5 * cos((around - uTime / 9.) * TAU)), 12.);
      colour = vec3(.004, .007, .020) + vec3(.16, .80, 1.6) * (ink * (.65 + 1.3 * run) + .035 + .45 * run);
    } else {
      vec3 seen = studio(reflect(-toEye, n));
      colour = vec3(.10, .55, 1.1) * (.6 + .5 * sin(uTime * 1.7 + vOwn * 7.) * .5 + 1.4 * vDrawn) + seen * .5;
    }
    gl_FragColor = vec4(colour, 1.);
    ${RING_FRAGMENT_END}
  }
`;

export function bladeMaterial(): THREE.ShaderMaterial {
  const material = ringMaterial(vertex, fragment);
  material.side = THREE.DoubleSide;
  return material;
}
