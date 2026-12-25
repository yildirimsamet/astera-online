import * as THREE from 'three';
import { addLight, INSTANCE_LIGHT, SOLID_FRAGMENT_END, SOLID_VERTEX, solidMaterial, worldMap } from './legendShader.js';

/** What polished gold mirrors here: a black sky, a pale band where the sun stands, a warm ground. */
const GILT = /* glsl */ `
  vec3 sky(vec3 d) {
    float lift = dot(d, uKey);
    vec3 c = mix(vec3(.035, .022, .016), vec3(.10, .11, .15), smoothstep(-.4, .7, d.y));
    c += vec3(1.9, 1.55, 1.05) * smoothstep(.55, .98, lift);
    c += vec3(.55, .30, .11) * (1. - smoothstep(.02, .16, abs(lift - .12)));
    return c;
  }
`;

const ground = /* glsl */ `
  uniform sampler2D uColour;
  uniform sampler2D uForm;
  ${GILT}
  void main() {
    vec3 base = texture2D(uColour, vUv).rgb;
    vec3 form = texture2D(uForm, vUv).rgb;
    vec3 up = normalize(vNormalW), east = normalize(vEastW), north = cross(up, east);
    vec3 toEye = normalize(vToEyeW);
    vec2 slope = (form.rg - .5) * 2.;
    vec3 n = normalize(up + (east * slope.x + north * slope.y) * 1.5);
    float sun = dot(up, uKey), day = smoothstep(-.12, .45, sun), night = 1. - smoothstep(-.18, .32, sun);
    float facing = clamp(dot(up, toEye), 0., 1.);
    float direct = max(0., dot(n, uKey));

    // Water is the only thing here that is bluer than it is red.
    float water = smoothstep(.0, .008, base.b - base.r);
    float metal = smoothstep(.16, .5, base.r - base.b) * (1. - water);
    vec3 mirrored = sky(reflect(-toEye, normalize(mix(up, n, .55))));
    vec3 colour = base * (vec3(.045, .055, .10) + vec3(1.75, 1.55, 1.25) * direct * day);
    colour += mirrored * mix(vec3(.02), vec3(1.05, .62, .20), metal) * (.15 + .85 * day) * (.35 + 1.5 * metal);
    vec3 flat_ = sky(reflect(-toEye, up));
    colour += flat_ * water * (.02 + .5 * pow(1. - facing, 5.)) * (.10 + .9 * day);
    // The sun's own road on the water.
    vec3 half_ = normalize(uKey + toEye);
    colour += vec3(1.7, 1.25, .75) * water * day * (pow(max(0., dot(up, half_)), 380.) + .10 * pow(max(0., dot(up, half_)), 40.));

    // After dark the streets take over: amber threads, white where they meet.
    float light = form.b;
    vec3 lamps = mix(vec3(1.2, .42, .07), vec3(1.6, 1.12, .60), smoothstep(.35, .95, light)) * light;
    colour += lamps * (.03 + 1.15 * night);
    // Slow tides of traffic run along the lit streets.
    float tide = pow(max(0., sin(dot(vPlace, vec3(23., 17., 29.)) - uTime * 1.7)), 8.) + pow(max(0., sin(dot(vPlace, vec3(-19., 27., 13.)) - uTime * 1.3)), 8.);
    colour += vec3(1.6, 1.05, .5) * tide * smoothstep(.2, .6, light) * (.10 + .45 * night);

    // Thin gilded air.
    float rim = pow(1. - facing, 4.);
    colour += mix(vec3(.30, .11, .03), vec3(1.0, .62, .26), smoothstep(-.3, .5, sun)) * rim * (.15 + .75 * smoothstep(-.4, .5, sun));
    gl_FragColor = vec4(colour, 1.);
    ${SOLID_FRAGMENT_END}
  }
`;

const cityVertex = SOLID_VERTEX
  .replace('varying vec2 vUv;', 'attribute float aKind;\n  varying float vKind;\n  varying vec3 vUpW;\n  varying vec2 vUv;')
  .replace('vUv = uv;', 'vUv = uv;\n    vKind = aKind;\n    vUpW = mat3(modelMatrix * instanceMatrix) * position;');
const city = /* glsl */ `
  varying float vKind;
  varying vec3 vUpW;
  ${GILT}
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW), up = normalize(vUpW);
    float sun = dot(up, uKey), day = smoothstep(-.15, .40, sun), night = 1. - smoothstep(-.18, .32, sun);
    float direct = max(0., dot(n, uKey)) * day;
    float facing = clamp(dot(n, toEye), 0., 1.);
    float mirror = .55 + .45 * pow(1. - facing, 4.);
    vec3 mirrored = sky(reflect(-toEye, n)) * (.2 + .8 * day);
    vec3 gold = vec3(1., .57, .17);
    vec3 colour;
    if (vKind < .5) {
      vec3 wall = mix(vec3(.20, .125, .07), vec3(.62, .36, .12), step(.45, vUv.y));
      colour = wall * (.05 + 1.25 * direct) + mirrored * wall * .8 * mirror;
      // Lit floors, only worth drawing while they are wider than a pixel.
      float floors = vUv.x * 26.;
      float band = smoothstep(.35, .5, fract(floors)) * (1. - smoothstep(.8, .95, fract(floors))) * (1. - smoothstep(.25, .8, fwidth(floors)));
      colour += vec3(1.5, .72, .20) * mix(.30, band, 1. - smoothstep(.25, .8, fwidth(floors))) * step(.25, fract(vUv.y * 7. + floor(floors) * .37)) * (.05 + .6 * night);
    } else if (vKind < 1.5) {
      colour = gold * (.04 + .9 * direct) + mirrored * gold * .7;
    } else if (vKind < 2.5) {
      colour = gold * (.05 + .75 * direct) + mirrored * gold * 1.5 * mirror;
      float rib = smoothstep(.42, .5, abs(fract(vUv.x * 9.) - .5));
      colour *= 1. - .45 * rib * (1. - smoothstep(.3, .9, fwidth(vUv.x * 9.)));
      colour += vec3(1.3, .55, .12) * (1. - smoothstep(.0, .10, abs(vUv.x - .58))) * (.12 + .6 * night);
    } else {
      // The jewels: blood red, lit from within, hard white where a facet catches the sun.
      vec3 half_ = normalize(uKey + toEye);
      colour = vec3(1.25, .035, .06) * (.35 + .75 * (1. - facing)) + vec3(1.6, .35, .30) * pow(facing, 6.) * (.7 + .3 * sin(uTime * 1.6 + vUv.y * 6.));
      colour += vec3(1.6, 1.4, 1.3) * pow(max(0., dot(n, half_)), 40.) + sky(reflect(-toEye, n)) * .35;
    }
    colour += vec3(1., .6, .25) * pow(1. - facing, 3.) * .22 * smoothstep(-.3, .5, sun);
    gl_FragColor = vec4(colour, 1.);
    ${SOLID_FRAGMENT_END}
  }
`;

const trafficVertex = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vSide;
  ${INSTANCE_LIGHT.vertexPars}
  #include <fog_pars_vertex>
  void main() {
    ${INSTANCE_LIGHT.vertex}
    vUv = uv;
    vSide = position.y;
    vec3 axis = normal, x = normalize(cross(axis, vec3(.31, .17, .93))), y = cross(axis, x);
    float own = uv.y, way = fract(own * 13.) > .5 ? 1. : -1.;
    float turn = own * 40. + uTime * way * (.10 + .10 * fract(own * 29.)) - way * (1. - position.x) * (.06 + .07 * own);
    vec3 at = (x * cos(turn) + y * sin(turn)) * position.z;
    mat4 world = modelMatrix * instanceMatrix;
    vec4 mvPosition = viewMatrix * world * vec4(at, 1.);
    vec3 along = (viewMatrix * world * vec4((y * cos(turn) - x * sin(turn)) * way, 0.)).xyz;
    // Always turned flat to the eye, and never thinner than a hair.
    vec3 out_ = normalize(cross(along, mvPosition.xyz));
    float size = length(world[0].xyz);
    mvPosition.xyz += out_ * position.y * max(size * .0045, -mvPosition.z * .0011);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const traffic = /* glsl */ `
  varying float vSide;
  void main() {
    float body = pow(max(0., vUv.x), 2.4) * (1. - vSide * vSide);
    vec3 colour = mix(vec3(1.3, .50, .10), vec3(1.7, 1.45, 1.1), pow(max(0., vUv.x), 6.));
    if (fract(vUv.y * 17.) > .72) colour = mix(vec3(1.3, .10, .06), vec3(1.7, .8, .6), pow(max(0., vUv.x), 8.));
    gl_FragColor = vec4(colour * body, 1.);
    ${INSTANCE_LIGHT.fragment}
    #include <colorspace_fragment>
    #ifdef USE_FOG
      gl_FragColor.rgb *= 1. - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  }
`;

export const groundMaterial = (colour: THREE.Texture, form: THREE.Texture): THREE.ShaderMaterial =>
  solidMaterial(ground, { uColour: { value: worldMap(colour, true) }, uForm: { value: worldMap(form) } });
export const cityMaterial = (): THREE.ShaderMaterial => solidMaterial(city, {}, cityVertex);
export function trafficMaterial(): THREE.ShaderMaterial {
  const material = solidMaterial(traffic, {}, trafficVertex);
  material.side = THREE.DoubleSide;
  addLight(material);
  return material;
}
