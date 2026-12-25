import * as THREE from 'three';
import { worldMap } from '../legend/legendShader.js';
import { hung, sculpted, together, type Spine } from './creature.js';
import { chance, seated, type Seat } from './ringShapes.js';
import { RING_FRAGMENT_END, ringMaterial } from './ringShader.js';

/**
 * THE WHALES' SEA: water bent round a world like a stream with no bed, and three whales on their way through it for ever.
 * They swim as whales do, over and under: each rises through the skin of the sea, hangs over it, and goes in again. The sea
 * knows where they are: it breaks white round a body coming through, and drops are thrown up where it does.
 */
const SHORES = [1.27, 1.93] as const;
const DEEP = 0.060;

/**
 * Where each whale starts, how far out it swims, its size, and how far its leaps are behind the others'. A mother with her calf
 * behind her, and one alone straight across the world from them (owner 2026-12-25). All go at one pace, so it stays that way.
 */
export const WHALES = [
  { start: 1.95, lane: 1.60, size: 0.60, turn: 0.0 },
  { start: 1.15, lane: 1.55, size: 0.36, turn: 0.0 },
  { start: 1.55 + Math.PI, lane: 1.62, size: 0.54, turn: 2.6 },
] as const;
const LEAPS = 4.6, PACE = 0.075;

/** The same way for the whales, the foam and the drops, so they cannot disagree. */
const WAY = /* glsl */ `
  const vec4 WHALES[3] = vec4[3](${WHALES.map(({ start, lane, size, turn }) => `vec4(${[start, lane, size, turn].map(v => v.toFixed(3)).join(', ')})`).join(', ')});
  /** How high a whale's back line stands where it has come so far along. */
  float leap(float gone, vec4 whale) { float s = sin(gone * ${LEAPS.toFixed(2)} + whale.w); return (.40 * s + .07 * sin(gone * ${(LEAPS * 2).toFixed(2)} + whale.w * 2. + .6)) * mix(.50, 1., whale.z * 1.7) * .60 + .020; }
  float gone(vec4 whale) { return uTime * ${PACE.toFixed(3)} + whale.x; }
`;

export function whaleGeometry(model: THREE.Object3D, simple = false): THREE.BufferGeometry {
  const body = sculpted(model, simple ? 'whale-low' : 'whale');
  return together(WHALES.map((_, i) => hung(body, (): Spine => [0, i, 0, 0])));
}

/** The sea's skin above and below, meeting in a thin lip at each shore. */
export function seaGeometry(simple = false): THREE.BufferGeometry {
  const round = simple ? 72 : 240, across = simple ? 5 : 14;
  const place: number[] = [], index: number[] = [];
  for (const side of [1, -1]) {
    const base = place.length / 3;
    for (let i = 0; i <= round; i++) for (let j = 0; j <= across; j++) place.push(i / round, side, 0.5 - 0.5 * Math.cos(j / across * Math.PI));
    for (let i = 0; i < round; i++) for (let j = 0; j < across; j++) {
      const a = base + i * (across + 1) + j, b = a + across + 1;
      index.push(...side > 0 ? [a, b + 1, a + 1, a, b, b + 1] : [a, a + 1, b + 1, a, b + 1, b]);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  shape.setIndex(index);
  return shape;
}

/** Drops torn from the sea: some off a whale coming through, some off the shores, falling for ever outward. */
export function sprayGeometry(simple = false): THREE.BufferGeometry {
  const drop = new THREE.OctahedronGeometry(1, 0), seats: Seat[] = [];
  const thrown = simple ? 14 : 130, torn = simple ? 40 : 260;
  for (let whale = 0; whale < WHALES.length; whale++) for (let i = 0; i < thrown; i++) seats.push([whale, chance(i, whale + 1), chance(i, whale + 21), chance(i, whale + 41)]);
  for (let i = 0; i < torn; i++) seats.push([3 + i % 2, chance(i, 61), chance(i, 71), chance(i, 81)]);
  return seated(drop, seats);
}

const whaleVertex = /* glsl */ `
  attribute vec4 aPaint;
  attribute vec4 aFx;
  attribute vec4 aSpine;
  varying vec4 vPaint;
  varying vec4 vFx;
  varying vec3 vSkin;
  varying float vWhale;
  varying vec3 vRight;
  ${WAY}
  vec3 way(float s, vec4 whale) { float a = 2.2 - s; return vec3(cos(a) * whale.y, leap(s, whale), sin(a) * whale.y); }
  void main() {
    vec4 whale = WHALES[int(aSpine.y + .5)];
    vPaint = aPaint; vFx = aFx; vSkin = position; vWhale = aSpine.y;
    vec3 p = position, n = normal;
    float beat = uTime * 1.15 / (.6 + whale.z) + whale.x * 3.;
    // The stroke grows toward the flukes; the flippers row after it.
    float tail = max(0., .15 - p.z);
    float stroke = tail * tail * .26 * sin(beat - tail * 1.6);
    p.y += stroke;
    n.z += tail * .5 * sin(beat - tail * 1.6) * n.y;
    float row = aFx.z * aFx.z;
    p.y += row * .16 * sin(beat * .5 - .8 - row);
    p.z -= row * .05 * cos(beat * .5);
    p *= whale.z; 
    float s = gone(whale) + p.z / whale.y;
    vec3 at = way(s, whale), ahead = normalize(way(s + .03, whale) - way(s - .03, whale));
    vec3 right = normalize(cross(vec3(0., 1., 0.), ahead)), up = cross(ahead, right);
    // It rolls a little as it goes over the top.
    vec2 roll = spin(vec2(1., 0.), .34 * sin(gone(whale) * ${LEAPS.toFixed(2)} * .5 + whale.w));
    vec3 r2 = right * roll.x + up * roll.y, u2 = up * roll.x - right * roll.y;
    vRight = inRoom(r2);
    stand(at + r2 * p.x + u2 * p.y, r2 * n.x + u2 * n.y + ahead * n.z);
  }
`;
const whaleFragment = /* glsl */ `
  varying vec4 vPaint;
  varying vec4 vFx;
  varying vec3 vSkin;
  varying float vWhale;
  varying vec3 vRight;
  float own(vec2 cell) { return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    float light = sunlit();
    // The throat opens in long pleats.
    float pleat = vSkin.x * 150., fine = 1. - smoothstep(.6, 2.2, fwidth(pleat));
    n = normalize(n + vRight * cos(pleat) * vFx.w * .55 * fine);
    vec3 paint = vPaint.rgb * (1. - .55 * vFx.w * fine * (1. - smoothstep(-1., -.1, sin(pleat))));
    float sun = max(0., dot(n, uKey)), facing = clamp(dot(n, toEye), 0., 1.);
    vec3 seen = studio(reflect(-toEye, n));
    // Lighter and more violet than the water, or a whale is lost in it from afar.
    vec3 colour = paint * vec3(1.85, 1.45, 1.55) * (vec3(.16, .24, .40) + vec3(1.30, 1.26, 1.16) * sun) * vPaint.a;
    colour += seen * (.05 + .30 * pow(1. - facing, 3.)) * vPaint.a;
    colour += vec3(.16, .42, .80) * pow(1. - facing, 2.5) * .80;
    colour *= mix(.42, 1., light);
    // A night sky in its hide: stars, and the thin roads between them, lit one after another from snout to flukes.
    vec2 sky = vec2(vSkin.z * 13., atan(vSkin.x, vSkin.y) * 3.4 + vWhale * 7.);
    vec2 cell = floor(sky), f = fract(sky);
    vec2 star = .5 + .34 * (vec2(own(cell), own(cell + 7.)) * 2. - 1.);
    vec2 after = cell + vec2(1., 0.), next = vec2(1., 0.) + .5 + .34 * (vec2(own(after), own(after + 7.)) * 2. - 1.);
    float bright = own(cell + 13.), px = fwidth(sky.x) + .001;
    float far = length(f - star), size = mix(.05, .15, bright * bright);
    float point = 1. - smoothstep(size * .45, size + px * .6, far);
    vec2 road = next - star;
    float t = clamp(dot(f - star, road) / dot(road, road), 0., 1.);
    float line = (1. - smoothstep(.012, .030 + px * .7, length(f - star - road * t))) * step(.42, own(cell + 23.));
    float wave = pow(.5 + .5 * sin(vSkin.z * 5. + uTime * 1.1 + vWhale * 2.), 3.);
    float lit = vFx.y < .82 ? vFx.y : 0.;
    colour += vec3(.30, .92, 1.25) * lit * (point * (.55 + 1.6 * wave) * 1.35 + line * (.12 + .75 * wave));
    if (vFx.y > .9) colour = vec3(.7, 1.5, 1.7);
    gl_FragColor = vec4(colour, 1.);
    ${RING_FRAGMENT_END}
  }
`;

const seaVertex = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vRound;
  varying vec3 vAway;
  varying float vSide;
  varying float vCrest;
  float swell(float a, float t) {
    return (sin(a * 7. - uTime * .55 + t * 2.6) * .56 + sin(a * 12. + uTime * .43 - t * 4.) * .30 + sin(a * 23. - uTime * .9 + t * 7.) * .14);
  }
  void main() {
    float a = position.x * TAU, t = position.z, body = sqrt(max(0., 4. * t * (1. - t)));
    // The shores wander and curl, as running water does.
    float inner = ${SHORES[0].toFixed(3)} + .016 * sin(a * 5. - uTime * .30) + .007 * sin(a * 13. + uTime * .42);
    float outer = ${SHORES[1].toFixed(3)} + .020 * sin(a * 4. + uTime * .26 + 1.) + .009 * sin(a * 11. - uTime * .5);
    float r = mix(inner, outer, t), h = swell(a, t), lift = .022 * h;
    vec3 away = vec3(cos(a), 0., sin(a)), side = vec3(-sin(a), 0., cos(a));
    float y = position.y * ${DEEP.toFixed(3)} * body + lift;
    float slope = (swell(a + .02, t) - swell(a - .02, t)) * .022 / (.04 * r);
    float bank = ${DEEP.toFixed(3)} * (2. - 4. * t) / max(body, .25) / (outer - inner);
    vec3 n = normalize(vec3(0., position.y, 0.) - away * bank - side * slope * position.y);
    vAt = vec2(position.x, t); vSide = position.y; vCrest = h * position.y;
    vRound = inRoom(side); vAway = inRoom(away);
    stand(away * r + vec3(0., y, 0.), n);
  }
`;
const seaFragment = /* glsl */ `
  uniform sampler2D uWater;
  varying vec2 vAt;
  varying vec3 vRound;
  varying vec3 vAway;
  varying float vSide;
  varying float vCrest;
  ${WAY}
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    float light = sunlit(), shore = min(vAt.y, 1. - vAt.y);
    // The stream draws its own surface out along the way it runs.
    vec3 broad = texture2D(uWater, vec2(vAt.x * 3. + uTime * .0042, vAt.y)).rgb, fine = texture2D(uWater, vec2(vAt.x * 7. + uTime * .012, 1. - vAt.y)).rgb;
    vec2 slope = (broad.rg - .5) * 1.4 + (fine.rg - .5) * .6;
    vec3 face = normalize(n - vRound * slope.x * .20 - vAway * slope.y * .34);
    float lace = broad.b * .62 + fine.b * .50;

    // White water: round every body in the skin of the sea, and trailing behind it.
    float white = 0., r = length(vOut), angle = vAt.x * TAU;
    for (int i = 0; i < 3; i++) {
      vec4 whale = WHALES[i];
      float s = gone(whale), half_ = whale.z / whale.y;
      float back = mod(angle - 2.2 + s + half_ + 3.1416, TAU) - 3.1416;   // how far behind its snout this water lies
      if (back < -.12 || back > 1.5) continue;
      float along = back / (half_ * 2.), off = abs(r - whale.y);
      float wide = whale.z * .20 * smoothstep(-.02, .22, along) * (1. - smoothstep(.45, 1., along)) + whale.z * .04;
      float through = 1. - smoothstep(wide * .8 + .02, wide * 1.5 + .055, abs(leap(s + half_ - back, whale)));
      float ring = 1. - smoothstep(.0, .055 + whale.z * .06, abs(off - wide * 1.05));
      float wake = (1. - smoothstep(.0, .05, abs(off - whale.z * (.10 + max(0., along - .4) * .42)))) * smoothstep(.45, .9, along) * (1. - smoothstep(.9, 2.6, along));
      float body = smoothstep(.0, .06, along) * (1. - step(1.02, along));
      white += through * ring * body * 1.5 + wake * .55 + through * body * (1. - smoothstep(wide, wide * 1.6 + .05, off)) * .5;
    }
    white = clamp(white, 0., 1.6);

    float facing = clamp(dot(face, toEye), 0., 1.), fresnel = .02 + .98 * pow(1. - facing, 5.);
    float sun = max(0., dot(face, uKey)), depth = smoothstep(.0, .42, shore);
    // Light goes in, and comes out greener where the water is thin: along the shores and through the crests.
    float thin = clamp((1. - depth) * .85 + max(0., vCrest) * .42 + slope.y * .30, 0., 1.);
    vec3 colour = mix(vec3(.002, .022, .115), vec3(.004, .36, .47), thin * thin) * (.38 + 1.15 * sun);
    vec3 back_ = reflect(-toEye, face);
    vec3 sky = mix(vec3(.010, .035, .10), vec3(.16, .38, .62), smoothstep(-.2, .9, back_.y));
    colour += sky * (fresnel * .85 + .035);
    colour += vec3(1.5, 1.42, 1.25) * smoothstep(.955, .992, dot(back_, uKey)) + vec3(.35, .60, .85) * smoothstep(.90, .985, dot(back_, vec3(.72, .28, -.635)));
    // Sun on moving water: sparks that come and go.
    vec3 chop = normalize(n - vRound * slope.x * .85 - vAway * slope.y * .85);
    float spark = smoothstep(.968, .998, dot(chop, normalize(uKey + toEye))) * light;
    colour += vec3(1.5, 1.55, 1.45) * spark;
    float hem = 1. - smoothstep(.0, .10, shore);
    float foam = smoothstep(.60, 1.05, lace + hem * .46) * mix(.34, .90, hem);
    float broken = smoothstep(.26, .86, lace + (white - .75) * .50);
    foam = clamp(max(foam, min(white, 1.) * broken), 0., 1.);
    colour = mix(colour, vec3(.60, .86, .98) * (.28 + .80 * sun), foam);
    colour += vec3(.01, .42, .60) * white * .16;
    colour *= mix(.30, 1., light);
    // Drops of night light carried in it.
    colour += vec3(.10, .75, 1.) * smoothstep(.72, .95, fine.b) * (1. - light * .75) * .55;
    float torn = smoothstep(.0, .075, shore - (1. - lace) * .022);
    float alpha = mix(.50, .96, clamp(fresnel + depth * .22, 0., 1.)) + foam * .5 + spark * .5;
    gl_FragColor = vec4(colour, clamp(alpha, 0., 1.) * torn);
    ${RING_FRAGMENT_END}
  }
`;

const sprayVertex = /* glsl */ `
  attribute vec4 aSeat;
  varying float vLife;
  ${WAY}
  void main() {
    vec3 at; float size;
    if (aSeat.x < 2.5) {
      vec4 whale = WHALES[int(aSeat.x + .5)];
      // It is thrown where the body stands in the skin of the sea, and falls back into it.
      float age = fract(uTime * (.36 + .12 * aSeat.w) + aSeat.y * 7.), birth = uTime - age * 2.4;
      float s = gone(whale) - (uTime - birth) * ${PACE.toFixed(3)} + (.92 - 1.75 * aSeat.y) * whale.z / whale.y;
      float high = leap(s, whale), out_ = step(abs(high), whale.z * .20 + .03);
      float a = 2.2 - s, side = aSeat.z < .5 ? -1. : 1.;
      float r = whale.y + side * whale.z * (.13 + .10 * aSeat.w + age * (.18 + .34 * aSeat.z));
      float up = age * (1. - age) * 4. * whale.z * (.16 + .52 * aSeat.w * aSeat.w) * (fract(aSeat.y * 53.) < .72 ? 1. : -1.);
      at = vec3(cos(a) * r, up, sin(a) * r);
      size = (.0060 + .013 * aSeat.z * aSeat.w) * (.6 + whale.z) * out_ * smoothstep(0., .08, age) * (1. - age * .75);
      vLife = 1. - age;
    } else {
      float age = fract(uTime * (.045 + .04 * aSeat.w) + aSeat.y * 5.), a = aSeat.z * TAU - uTime * .02;
      bool far = aSeat.x > 3.5;
      float r = far ? ${SHORES[1].toFixed(3)} - .02 + age * (.05 + .07 * aSeat.w) : ${SHORES[0].toFixed(3)} + .02 - age * (.03 + .05 * aSeat.w);
      at = vec3(cos(a) * r, .034 * sin(aSeat.y * 40. + age * 3.) , sin(a) * r);
      size = (.0035 + .0075 * aSeat.w * aSeat.w) * smoothstep(0., .1, age) * (1. - age);
      vLife = .5;
    }
    stand(at + position * size, position);
  }
`;
const sprayFragment = /* glsl */ `
  varying float vLife;
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    vec3 colour = vec3(.30, .62, .78) * (.35 + .8 * max(0., dot(n, uKey))) + studio(reflect(-toEye, n)) * .55;
    gl_FragColor = vec4(colour * mix(.45, 1., sunlit()), 1.);
    ${RING_FRAGMENT_END}
  }
`;

export const whaleMaterial = (): THREE.ShaderMaterial => ringMaterial(whaleVertex, whaleFragment);
export const sprayMaterial = (): THREE.ShaderMaterial => ringMaterial(sprayVertex, sprayFragment);
export function seaMaterial(water: THREE.Texture): THREE.ShaderMaterial {
  const material = ringMaterial(seaVertex, seaFragment, { uWater: { value: worldMap(water) } });
  material.transparent = true;
  return material;
}
