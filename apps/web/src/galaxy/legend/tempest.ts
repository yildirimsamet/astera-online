import type * as THREE from 'three';
import { SOLID_FRAGMENT_END, solidMaterial, worldMap } from './legendShader.js';

/** The clouds churn along their own wind, lit from the key side; lightning goes off inside them where it is dark. */
const fragment = /* glsl */ `
  uniform sampler2D uColour;
  uniform sampler2D uForm;
  uniform sampler2D uWind;

  vec3 hash(float n) { return fract(sin(vec3(n, n + 1.7, n + 4.1) * vec3(127.1, 311.7, 74.7)) * 43758.5453); }

  /** One strike's light on the clouds near it: two or three quick beats, then a long dark wait. */
  float strike(float lane, vec3 place) {
    float beat = uTime * .55 + lane * .37;
    float turn = floor(beat), at = fract(beat) * 1.8;
    vec3 pick = hash(turn * 7.3 + lane * 19.1);
    float lon = pick.x * 6.2832, lat = (pick.y - .5) * 1.7;
    vec3 where = vec3(cos(lon) * cos(lat), sin(lat), sin(lon) * cos(lat));
    float light = exp(-at * 26.) + .8 * exp(-abs(at - .13) * 48.) + .55 * exp(-max(0., at - .24) * 14.) * step(.24, at);
    float d = distance(place, where);
    return light * (exp(-d * d * 60.) + .35 * exp(-d * d * 9.)) * step(.35, pick.z);
  }

  void main() {
    // Two takes of the same clouds, each carried a little along the wind and faded out before it stretches.
    vec2 wind = (texture2D(uWind, vUv).rg - .5) * 2.;
    float slim = max(.25, sqrt(max(0., 1. - vPlace.y * vPlace.y)));
    vec2 way = vec2(wind.x / slim * .5, wind.y) * .034;
    float a = fract(uTime / 9.), b = fract(uTime / 9. + .5);
    float swap = abs(a * 2. - 1.);
    vec2 one = vUv - way * (a - .5), two = vUv - way * (b - .5);
    vec3 cloud = mix(texture2D(uColour, one).rgb, texture2D(uColour, two).rgb, swap);
    vec3 form = mix(texture2D(uForm, one).rgb, texture2D(uForm, two).rgb, swap);

    vec3 up = normalize(vNormalW), east = normalize(vEastW), north = cross(up, east);
    vec3 toEye = normalize(vToEyeW);
    vec2 slope = (form.rg - .5) * 2.;
    vec3 n = normalize(up + (east * slope.x + north * slope.y) * .85);
    float sun = dot(up, uKey);
    float day = smoothstep(-.2, .6, sun);
    float relief = dot(n, uKey) - sun;
    float facing = clamp(dot(up, toEye), 0., 1.);

    vec3 light = mix(vec3(.075, .10, .22), vec3(1.42, 1.36, 1.26), day);
    // The last light of the day runs through thick air: a thin copper line where day ends.
    light += vec3(.42, .17, .05) * smoothstep(-.2, .06, sun) * (1. - smoothstep(.06, .36, sun));
    vec3 colour = cloud * light * (1. + relief * (1.5 * day + .4));
    colour *= mix(.62, 1.06, pow(facing, .55));

    // The air itself, blue and thin, brightest where the light comes in low.
    float rim = pow(1. - facing, 4.5);
    colour += vec3(.10, .36, .95) * rim * (.25 + 1.2 * smoothstep(-.35, .5, sun));

    float bolt = strike(0., vPlace) + strike(1., vPlace) + strike(2., vPlace);
    float cell = .25 + 1.1 * form.b * form.b + max(0., slope.x + slope.y) * .8;
    colour += vec3(.62, .74, 1.45) * bolt * cell * mix(1.5, .3, day);
    gl_FragColor = vec4(colour, 1.);
    ${SOLID_FRAGMENT_END}
  }
`;

export function tempestMaterial(colour: THREE.Texture, form: THREE.Texture, wind: THREE.Texture): THREE.ShaderMaterial {
  return solidMaterial(fragment, { uColour: { value: worldMap(colour, true) }, uForm: { value: worldMap(form) }, uWind: { value: worldMap(wind) } });
}
