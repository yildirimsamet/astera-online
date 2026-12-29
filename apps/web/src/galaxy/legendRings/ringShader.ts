import * as THREE from 'three';
import { insideShape, type LegendUniforms } from '../legend/legendShader.js';

/**
 * WHAT THE LEGENDARY RINGS ARE LIT BY. Their bodies are solid things standing round a world, so they share one light: the
 * galaxy's key lamp, the dark room polished metal mirrors, and the shadow the world itself throws across its ring.
 * Lengths are in world radii; every ring lies in its own XZ plane and moves by the clock alone. That light, the room and the
 * shadow turn with the ring (`ringStance`): from home, every commander sees it lit as the shop shows it.
 */
const KEY = new THREE.Vector3(-8, 12, 9).normalize();
/** The key lamp seen from lower down: from where it truly hangs, a world's shadow would pass under its ring. */
const LOW_KEY = new THREE.Vector3(-0.66, 0.12, 0.74).normalize();

/** How a ring leans in its room. */
export const RING_LEAN = [0.16, 0, 0.28] as const;
const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...RING_LEAN));
const ROOM = [0, 1, 2].map(column => [0, 1, 2].map(row => lean.elements[column * 4 + row]!.toFixed(6)).join(', ')).join(', ');

/**
 * `stand(place, normal)` puts one point of the ring where it belongs, given in the ring's own space. `inRoom` turns a direction
 * of that space the way the lights are given.
 */
export const RING_VERTEX_PARS = /* glsl */ `
  uniform float uTime;
  varying vec3 vOut;
  varying vec3 vNormalW;
  varying vec3 vToEyeW;
  #define TAU 6.28318530718
  #include <fog_pars_vertex>
  const mat3 ROOM = mat3(${ROOM});
  vec3 inRoom(vec3 v) { return normalize(ROOM * v); }
  void stand(vec3 place, vec3 face) {
    vec4 at = modelMatrix * vec4(place, 1.);
    vOut = ROOM * place;
    vNormalW = inRoom(face);
    vToEyeW = inRoom((cameraPosition - at.xyz) * mat3(modelMatrix));
    vec4 mvPosition = viewMatrix * at;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
  vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
`;

export const RING_FRAGMENT_PARS = /* glsl */ `
  uniform float uTime;
  uniform vec3 uKey;
  uniform vec3 uLowKey;
  varying vec3 vOut;
  varying vec3 vNormalW;
  varying vec3 vToEyeW;
  #define TAU 6.28318530718
  #include <fog_pars_fragment>
  float square(float x) { return x * x; }
  float lamp(vec3 d, vec3 at, float tight) { return smoothstep(tight, tight + (1. - tight) * .5, dot(d, at)); }
  float strip(float x, float wide) { return 1. - smoothstep(wide * .55, wide, abs(x)); }
  /** 1 in the light, 0 deep in the shadow the world throws over its ring. */
  float sunlit() {
    float along = dot(vOut, uLowKey);
    float off = length(vOut - uLowKey * along);
    return max(smoothstep(-.12, .1, along), smoothstep(.80, 1.02, off));
  }
  /** The dark room round the ring: one warm lamp, a cold one behind, long strips. Their hard edges are what makes metal read as metal. */
  vec3 studio(vec3 d) {
    vec3 c = mix(vec3(.012, .014, .026), vec3(.085, .115, .19), smoothstep(-.7, .9, d.y));
    c += vec3(3.1, 2.85, 2.5) * lamp(d, uKey, .86);
    c += vec3(.75, 1.05, 1.7) * lamp(d, vec3(.72, .28, -.635), .80);
    c += vec3(1.25, .74, .42) * lamp(d, vec3(.40, -.38, .834), .88);
    c += vec3(1.15, 1.2, 1.35) * strip(dot(d, vec3(.36, .55, .754)) - .34, .055) * step(-.1, d.y);
    c += vec3(.60, .68, .9) * strip(dot(d, vec3(-.71, .10, .697)) + .28, .05);
    return c;
  }
  /** Polished gold: dark copper where the room is dark, near white where a lamp stands in it. */
  vec3 gold(vec3 face, vec3 toEye) {
    vec3 seen = studio(reflect(-toEye, face));
    float lum = dot(seen, vec3(.3, .5, .2)), sun = max(0., dot(face, uKey));
    vec3 body = mix(vec3(.10, .036, .006), vec3(.92, .54, .16), smoothstep(.04, .75, lum + sun * .42));
    return body * (.55 + .55 * sun) + seen * vec3(1., .74, .38) * .62 + vec3(.95, .55, .2) * pow(1. - clamp(dot(face, toEye), 0., 1.), 4.) * .22;
  }
`;

export const RING_FRAGMENT_END = /* glsl */ `
  #include <colorspace_fragment>
  #include <fog_fragment>
`;

/** One of a ring's materials. `toneMapped` off: the shop's filmic curve must not re-grade the galaxy's colours. */
export function ringMaterial(vertex: string, fragment: string, uniforms: LegendUniforms = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uKey: { value: KEY }, uLowKey: { value: LOW_KEY }, ...uniforms },
    vertexShader: insideShape(`${RING_VERTEX_PARS}\n${vertex}`), fragmentShader: insideShape(`${RING_FRAGMENT_PARS}\n${fragment}`), fog: true, toneMapped: false,
  });
}
