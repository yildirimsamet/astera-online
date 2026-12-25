import type * as THREE from 'three';
import { INSTANCE_LIGHT, SCAR_SLOT, SOLID_FRAGMENT_END, solidMaterial, worldMap } from './legendShader.js';
import { EYE, LID } from './voideyeShell.js';

/**
 * The head turns to whoever is looking, a breath behind and never quite still; the eye inside it glances aside now and then,
 * and the lids blink. Every world keeps its own time, so a sky full of them does not blink together.
 */
const HEAD = /* glsl */ `
  attribute float aKind;
  uniform float uTime;
  uniform vec3 uKey;
  varying vec2 vUv;
  varying float vKind;
  varying vec3 vPlace;
  varying vec3 vFace;
  varying vec3 vEye;
  varying vec3 vKey;
  varying vec3 vGaze;
  varying float vShut;
  varying float vWide;
  varying float vOwn;
  ${INSTANCE_LIGHT.vertexPars}
  #include <fog_pars_vertex>
  float pick(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  void main() {
    ${INSTANCE_LIGHT.vertex}
    vUv = uv;
    vKind = aKind;
    mat4 world = modelMatrix * instanceMatrix;
    vec3 middle = world[3].xyz;
    float size = length(world[0].xyz);
    float own = fract(dot(middle, vec3(.137, .291, .173)));
    float time = uTime + own * 60.;
    vOwn = own;

    vec3 ahead = normalize(cameraPosition - middle);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 right = normalize(cross(up, ahead));
    up = cross(ahead, right);
    ahead = normalize(ahead + right * (.13 * sin(time * .37) + .05 * sin(time * .91)) + up * (.07 * sin(time * .29 + 1.) + .03));
    right = normalize(cross(up, ahead));
    up = cross(ahead, right);
    float roll = .06 * sin(time * .23);
    mat3 head = mat3(right * cos(roll) + up * sin(roll), up * cos(roll) - right * sin(roll), ahead);

    // A blink every few seconds, sometimes two at once: down fast, up slower.
    float beat = time / 4.6, blink = floor(beat), at = fract(beat) * 4.6;
    float shut = smoothstep(0., .08, at) * (1. - smoothstep(.12, .30, at));
    shut = max(shut, step(.66, pick(blink)) * smoothstep(.34, .42, at) * (1. - smoothstep(.46, .66, at)));
    vShut = shut;
    // A glance: a quick dart aside, a short look, and back to you.
    float turn = time / 3.1, now = floor(turn), t = fract(turn) * 3.1;
    float aside = step(.45, pick(now + 7.)) * smoothstep(.0, .06, t - .9) * (1. - smoothstep(1.68, 1.75, t));
    vec2 glance = (vec2(pick(now + 3.), pick(now + 5.)) - .5) * vec2(.62, .26) * aside;
    vEye = (cameraPosition - middle) * head / size;
    vKey = uKey * head;
    vGaze = normalize(normalize(vEye) + vec3(glance, 0.));
    // Wide in the dark far off, a slit when you come close.
    vWide = smoothstep(2.6, 11., length(vEye)) + .06 * sin(time * 1.3) + .35 * shut;

    vec3 p = position, n = normal;
    float lid = aKind < .5 ? 1. : aKind < 1.5 ? -1. : aKind < 2.5 ? 1. : aKind < 3.5 ? -1. : 0.;
    if (lid != 0.) {
      float swing = -lid * shut * (lid > 0. ? ${(LID.upper + 0.12).toFixed(2)} : ${(LID.lower - 0.16).toFixed(2)});
      // The upper lid breathes, heavy over the eye.
      swing += lid > 0. ? .035 * sin(time * .8) : 0.;
      float c = cos(swing), s = sin(swing);
      p.yz = vec2(p.y * c + p.z * s, p.z * c - p.y * s);
      n.yz = vec2(n.y * c + n.z * s, n.z * c - n.y * s);
    }
    vPlace = p;
    vFace = n;
    vec4 mvPosition = viewMatrix * vec4(middle + head * p * size, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const PARS = /* glsl */ `
  varying float vKind;
  varying vec3 vFace;
  varying vec3 vEye;
  varying vec3 vKey;
  varying vec3 vGaze;
  varying float vShut;
  varying float vWide;
  varying float vOwn;
  /** A dark room with two hard strips and a violet wall behind: what glass and obsidian mirror. */
  vec3 room(vec3 d) {
    vec3 c = mix(vec3(.002, .001, .006), vec3(.030, .028, .060), smoothstep(-.6, 1., d.y));
    c += vec3(.26, .03, .36) * smoothstep(.45, 1., -d.z) * smoothstep(-.9, .4, d.y);
    c += vec3(1.5, 1.4, 1.7) * (1. - smoothstep(.04, .10, abs(d.x + .46 + .2 * d.y))) * smoothstep(.0, .5, d.y);
    c += vec3(.55, .35, .8) * (1. - smoothstep(.02, .07, abs(d.x - .62))) * smoothstep(-.5, .3, d.y);
    return c;
  }
`;

const eye = /* glsl */ `
  uniform sampler2D uIris;
  ${PARS}
  vec4 unrolled(vec2 at, float v) {
    // The picture joins itself once round the eye: its slope is taken before the join.
    vec2 dx = dFdx(at), dy = dFdy(at);
    float l = max(dot(at, at), 1e-5);
    float u = atan(at.y, at.x) / 6.2831853;
    vec2 ux = vec2((at.x * dx.y - at.y * dx.x) / l / 6.2831853, dFdx(v)), uy = vec2((at.x * dy.y - at.y * dy.x) / l / 6.2831853, dFdy(v));
    return textureGrad(uIris, vec2(u, v), ux, uy);
  }
  void main() {
    vec3 n = normalize(vPlace);
    vec3 look = normalize(vPlace - vEye), toEye = -look;
    vec3 ahead = normalize(vGaze), right = normalize(cross(vec3(0., 1., 0.), ahead)), up = cross(ahead, right);
    // The clear dome over the iris: it bulges, and light bends going in, so the iris lies visibly deep under it.
    float off = acos(clamp(dot(n, ahead), -1., 1.));
    float dome = (1. - smoothstep(.50, .66, off));
    vec3 glass = normalize(n + (n - ahead * dot(n, ahead)) * .55 * dome);
    vec3 way = refract(look, glass, 1. / 1.34);
    float plane = ${(EYE * 0.80).toFixed(3)};
    float t = (plane - dot(vPlace, ahead)) / min(dot(way, ahead), -.05);
    vec3 deep = vPlace + way * max(t, 0.);
    vec2 at = vec2(dot(deep, right), dot(deep, up)) / ${(EYE * 0.60).toFixed(3)};
    float r = length(at);

    // The pupil: a slit that opens to a black almond.
    float wide = mix(.105, .34, clamp(vWide, 0., 1.)), tall = mix(.80, .66, clamp(vWide, 0., 1.));
    vec2 way2 = at / max(r, 1e-4);
    // The shape two circles share: straight-sided, with a point at each end.
    float bow = (tall * tall + wide * wide) / (2. * wide), shift = bow - wide, side = abs(way2.x);
    float slit = sqrt(max(0., side * side * shift * shift + bow * bow - shift * shift)) - side * shift;
    float band = clamp((r - slit) / (1. - slit), 0., 1.);
    vec3 iris = unrolled(at, band * .588 + .006).rgb;
    float inside = smoothstep(0., .03, r - slit);
    // Light pools in the iris on the side away from the lamp, as it does under a real cornea.
    vec2 lamp = vec2(dot(vKey, right), dot(vKey, up));
    float pool = .75 + .95 * smoothstep(-.5, 1., dot(at, -lamp)) * smoothstep(.1, .8, r);
    iris *= pool * 1.55;
    // Deep in the pupil something burns, seen only as a thin line.
    vec3 core = vec3(.9, .10, .55) * (1. - smoothstep(.0, .035, abs(at.x))) * (1. - smoothstep(0., tall, abs(at.y))) * (.35 + .25 * sin(uTime * 2.3)) * (1. - clamp(vWide, 0., 1.) * .6);
    iris = mix(core, iris, inside);

    vec2 out_ = vec2(dot(n, right), dot(n, up));
    float white = clamp((off - .56) / 1.0, 0., 1.);
    float sun = max(0., dot(n, vKey));
    vec3 ball = unrolled(out_, .612 + white * .38).rgb * (.45 + 1.1 * sun);
    vec3 colour = mix(iris, ball, smoothstep(.97, 1.03, r));

    // The lids shade what they hang over.
    float swing = atan(vPlace.y, vPlace.z);
    float above = mix(${LID.upper.toFixed(2)}, -.12, vShut) - swing, below = swing + mix(${LID.lower.toFixed(2)}, .16, vShut);
    float shade = smoothstep(-.12, .34, above) * smoothstep(-.12, .22, below);
    colour *= .10 + .90 * shade;

    // Wet: one hard window of light, a small one across from it, and the room at the edge.
    vec3 half_ = normalize(vKey + toEye);
    float mirror = .03 + .97 * pow(1. - clamp(dot(glass, toEye), 0., 1.), 5.);
    vec3 wet = room(reflect(look, glass)) * (mirror + .05);
    vec3 mirrorWay = reflect(look, glass), east = normalize(cross(vec3(0., 1., 0.), vKey)), north = cross(vKey, east);
    vec2 pane = vec2(dot(mirrorWay, east), dot(mirrorWay, north)) * step(0., dot(mirrorWay, vKey)) + step(dot(mirrorWay, vKey), 0.) * 9.;
    pane.x += pane.y * .25;
    // A window of four panes, bowed by the ball it lies on.
    vec2 frame = (1. - smoothstep(vec2(.185, .24), vec2(.215, .27), abs(pane))) * smoothstep(vec2(.010), vec2(.028), abs(pane));
    wet += vec3(1.35, 1.32, 1.5) * frame.x * frame.y * (.75 + .5 * pane.y);
    colour += wet * shade;
    // A strike cracks the shell; the eye itself stays whole, so it is always an eye.
    gl_FragColor = vec4(colour, 1.);
    ${SOLID_FRAGMENT_END.replace(SCAR_SLOT, '')}
  }
`;

const shell = /* glsl */ `
  ${PARS}
  void main() {
    vec3 n = normalize(vFace);
    vec3 look = normalize(vPlace - vEye), toEye = -look;
    vec3 half_ = normalize(vKey + toEye);
    // Obsidian breaks in shells: faint curved steps that only show where it mirrors.
    vec3 chip = normalize(n + .10 * sin(vPlace.zxy * 27. + vUv.y * 40. + 2.5 * sin(vPlace.yzx * 9.)));
    float facing = clamp(dot(chip, toEye), 0., 1.);
    float mirror = .07 + .93 * pow(1. - facing, 4.);
    float sun = max(0., dot(n, vKey)), shine = max(0., dot(chip, half_));
    vec3 colour = vec3(.0075, .006, .013) * (.4 + 1.8 * sun) + room(reflect(look, chip)) * mirror * 1.25;
    colour += vec3(1.1, 1., 1.25) * (pow(shine, 220.) * 1.2 + pow(shine, 26.) * .045);
    float pulse = pow(max(0., sin(uTime * 1.6 - length(vPlace.xy) * 5. + vOwn * 6.)), 6.);
    if (vKind < 1.5) {
      // Embers under the scales, where each row tucks beneath the next; a bright hair along each cut edge.
      float swing = abs(atan(vPlace.y, vPlace.z));
      float tuck = smoothstep(.50, .95, vUv.x);
      colour += mix(vec3(.75, .03, .32), vec3(.30, .03, .62), smoothstep(.4, 2.2, swing)) * tuck * tuck * tuck * (.22 + 1.2 * pulse);
      colour += vec3(.22, .19, .32) * (1. - smoothstep(.0, .045, vUv.x)) * (.15 + sun);
      // The eye lights the lids that frame it.
      colour += vec3(.50, .05, .34) * (1. - smoothstep(.22, .62, swing)) * (1. - smoothstep(.0, .45, vUv.x)) * (.05 + .35 * (1. - facing));
    } else if (vKind < 3.5) {
      colour = vec3(.10, .006, .05) * (.35 + .8 * pulse) + vec3(.5, .04, .28) * (1. - smoothstep(.0, .06, vUv.x)) * .5;
    } else {
      // Three rings of gold inlay near the root, and a tip still glowing from the forge.
      float ring = (1. - smoothstep(.008, .016, abs(vUv.x - .20))) + (1. - smoothstep(.006, .012, abs(vUv.x - .27))) + (1. - smoothstep(.012, .022, abs(vUv.x - .40)));
      vec3 gold = vec3(.95, .50, .12) * (.16 + 1.1 * sun) + vec3(1.5, 1.05, .5) * pow(shine, 30.) + vec3(.8, .42, .2) * mirror;
      colour = mix(colour, gold, clamp(ring, 0., 1.));
      colour += vec3(.85, .05, .42) * pow(max(0., vUv.x), 5.) * (.45 + .5 * pulse);
    }
    gl_FragColor = vec4(colour, 1.);
    ${SOLID_FRAGMENT_END}
  }
`;

export const eyeMaterial = (iris: THREE.Texture): THREE.ShaderMaterial => solidMaterial(eye, { uIris: { value: worldMap(iris, true) } }, HEAD);
export const shellMaterial = (): THREE.ShaderMaterial => solidMaterial(shell, {}, HEAD);
