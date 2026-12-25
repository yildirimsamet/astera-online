import type * as THREE from 'three';
import { SOLID_FRAGMENT_END, SOLID_VERTEX, solidMaterial } from './legendShader.js';
import { FACES, stoneFaces } from './prismStone.js';

/** The world's own space: light is followed inside the stone there, where its faces never move. */
const inside = SOLID_VERTEX
  .replace('varying vec2 vUv;', 'varying vec3 vEye;\n  varying vec3 vFace;\n  varying mat3 vTurn;\n  varying vec2 vUv;')
  .replace('mat4 world = modelMatrix * instanceMatrix;', `mat4 world = modelMatrix * instanceMatrix;
    float size = length(world[0].xyz);
    vTurn = mat3(world) / size;
    vFace = normal;
    vEye = (cameraPosition - world[3].xyz) * vTurn / size;`);

/**
 * The room the stone stands in, as a jeweller lights one: dark, with a few hard lamps and two long strips, a cold side and
 * a warm side. Small bright lamps are what makes a stone flash as it turns.
 */
const ROOM = /* glsl */ `
  varying vec3 vEye;
  varying vec3 vFace;
  varying mat3 vTurn;
  float square(float x) { return x * x; }
  float lamp(vec3 d, vec3 at, float tight) { return smoothstep(tight, tight + (1. - tight) * .35, dot(d, at)); }
  vec3 room(vec3 d) {
    vec3 c = mix(vec3(.003, .003, .014), vec3(.022, .040, .10), smoothstep(-.7, .9, d.y));
    c += vec3(.26, .03, .22) * smoothstep(.55, 1., dot(d, vec3(.80, -.42, .43)));
    c += vec3(.01, .20, .34) * smoothstep(.55, 1., dot(d, vec3(-.77, -.27, -.58)));
    // A lit ceiling seen through slats: bright and dark in turn is what a cut stone breaks into sparkle.
    float slats = smoothstep(-.15, .25, sin(d.x * 7. + d.z * 4.5 + 1.)) * smoothstep(.05, .75, dot(d, vec3(-.30, .86, .41)));
    c += vec3(.62, .74, .92) * slats;
    c += vec3(.30, .22, .42) * smoothstep(-.1, .3, sin(d.y * 9. - d.x * 5.)) * smoothstep(.2, .9, dot(d, vec3(.44, -.79, .43)));
    c += vec3(6.4, 6.1, 5.7) * lamp(d, vec3(-.514, .771, .377), .968);
    c += vec3(3.4, 4.2, 5.4) * lamp(d, vec3(.72, .60, -.35), .984);
    c += vec3(5.2, 3.5, 2.) * lamp(d, vec3(.31, -.20, .93), .989);
    c += vec3(3.4, 4.0, 5.2) * lamp(d, vec3(-.62, -.66, -.42), .986);
    c += vec3(3.8, 3.4, 4.6) * lamp(d, vec3(-.93, .22, .29), .991);
    c += vec3(3.8, 4.4, 4.6) * lamp(d, vec3(.12, .96, -.25), .991);
    c += vec3(1.9, 2.1, 2.5) * (1. - smoothstep(.012, .030, abs(dot(d, vec3(.36, .55, .75)) - .38))) * step(-.2, d.y);
    c += vec3(1.6, 1.3, 1.9) * (1. - smoothstep(.010, .024, abs(dot(d, vec3(-.71, .10, .70)) + .22)));
    return c;
  }
`;

const stone = /* glsl */ `
  uniform vec4 uFaces[${String(FACES)}];
  ${ROOM}
  /** Where a ray inside the stone meets its next face. */
  float leave(vec3 from, vec3 way, out vec3 face) {
    float best = 9.;
    face = vec3(0., 1., 0.);
    for (int i = 0; i < ${String(FACES)}; i++) {
      float toward = dot(uFaces[i].xyz, way);
      if (toward > 1e-4) {
        float t = (uFaces[i].w - dot(uFaces[i].xyz, from)) / toward;
        if (t < best && t > -1e-3) { best = t; face = uFaces[i].xyz; }
      }
    }
    return best;
  }
  /** The heart: a small burning crystal at the middle of the stone, seen again in every facet that looks at it. */
  vec3 heart(vec3 from, vec3 way, float reach, float beat) {
    float along = clamp(-dot(from, way), 0., reach);
    vec3 near = from + way * along;
    float d = length(near);
    float star = abs(near.x) + abs(near.y) + abs(near.z);
    vec3 c = vec3(1.1, .04, .36) * exp(-d * d * 30.) * (.22 + .3 * beat);
    c += mix(vec3(1.1, .05, .30), vec3(1.7, .95, 1.2), (1. - smoothstep(.02, .17, star))) * (1. - smoothstep(.185, .20, star)) * (.4 + .5 * beat);
    return c;
  }
  void main() {
    vec3 n = normalize(vFace);
    vec3 look = normalize(vPlace - vEye);
    float facing = clamp(-dot(look, n), 0., 1.);
    float mirror = .09 + .91 * pow(1. - facing, 5.);
    // Two quick beats and a rest.
    float at = fract(uTime * .42);
    float beat = .55 + .75 * (exp(-square((at - .10) / .055)) + .7 * exp(-square((at - .27) / .07)));

    // The lamps stay with the galaxy while the stone turns, so its facets flash one after another.
    vec3 colour = room(vTurn * reflect(look, n)) * mirror;
    vec3 way = refract(look, n, 1. / 1.9), from = vPlace;
    float left = 1. - mirror, gone = 0.;
    vec3 tint = vec3(1.);
    for (int bounce = 0; bounce < 3; bounce++) {
      vec3 face;
      float t = leave(from, way, face);
      colour += heart(from, way, t, beat) * left * tint;
      from += way * t;
      gone += t;
      tint = exp(-gone * vec3(.34, .22, .10));
      // Each colour bends its own way as it leaves: that parting is the stone's fire.
      vec3 r = refract(way, -face, 1.78), g = refract(way, -face, 1.86), b = refract(way, -face, 1.96);
      vec3 out_ = vec3(0.);
      if (dot(r, r) > 0.) out_.r = room(vTurn * r).r;
      if (dot(g, g) > 0.) out_.g = room(vTurn * g).g;
      if (dot(b, b) > 0.) out_.b = room(vTurn * b).b;
      float pass = dot(g, g) > 0. ? 1. - pow(1. - clamp(dot(g, face), 0., 1.), 5.) : 0.;
      colour += out_ * left * tint * max(pass, .12);
      left *= 1. - pass * .86;
      way = reflect(way, face);
    }
    colour += room(vTurn * way) * left * tint * .35;
    // The cut itself: a hair of light along every edge.
    float edge = fwidth(vUv.x);
    colour += vec3(.75, .85, 1.1) * smoothstep(1. - max(.022, edge * 1.4), 1., vUv.x) * (.12 + .5 * mirror);
    gl_FragColor = vec4(colour, 1.);
    ${SOLID_FRAGMENT_END}
  }
`;

const spire = /* glsl */ `
  ${ROOM}
  void main() {
    vec3 n = normalize(vFace);
    vec3 look = normalize(vPlace - vEye);
    float facing = clamp(-dot(look, n), 0., 1.);
    float mirror = .08 + .92 * pow(1. - facing, 4.);
    vec3 colour = room(vTurn * reflect(look, n)) * mirror * 1.2;
    vec3 r = refract(look, n, .60), b = refract(look, n, .53);
    vec3 back = reflect(r, normalize(n + .35 * sin(vPlace.yzx * 23.)));
    colour += vec3(room(vTurn * r).r, room(vTurn * normalize(r + b)).g, room(vTurn * b).b) * .42 * (1. - mirror);
    colour += room(vTurn * back) * .30 * (1. - mirror);
    // Lit from the heart: rose at the root, clear ice at the tip.
    float at = fract(uTime * .42);
    float beat = .6 + .6 * (exp(-square((at - .14) / .06)) + .7 * exp(-square((at - .31) / .075)));
    colour += mix(vec3(.80, .05, .40), vec3(.03, .09, .20), smoothstep(.1, .8, vUv.x)) * mix(beat, 1., vUv.x) * .4;
    gl_FragColor = vec4(colour, 1.);
    ${SOLID_FRAGMENT_END}
  }
`;

export const stoneMaterial = (): THREE.ShaderMaterial => solidMaterial(stone, { uFaces: { value: stoneFaces() } }, inside);
export const spireMaterial = (): THREE.ShaderMaterial => solidMaterial(spire, {}, inside);
