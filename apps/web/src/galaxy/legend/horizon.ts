import * as THREE from 'three';
import { CRITICAL_AIM, FURTHEST_TURN, lightTable, WIDEST_AIM } from './horizonLight.js';
import { insideShape, INSTANCE_LIGHT, SCAR_SLOT, worldMap } from './legendShader.js';

/** The shadow's radius in world radii; the rest of the world's room belongs to the disc. */
export const SHADOW = 0.58;
const HOLE = SHADOW / CRITICAL_AIM;
/** The disc's edges in horizon radii: it starts at the last stable orbit and thins out to nothing. */
const DISC = [2.75, 9.6] as const;
/** Half the card's side, in world radii: the disc's edge and nothing more. */
const CARD = HOLE * (DISC[1] + 0.9);
const COLUMNS = 256;
const ROWS = 256;

let table: THREE.DataTexture | null = null;
function lightTexture(): THREE.DataTexture {
  if (table) return table;
  const half = Uint16Array.from(lightTable(COLUMNS, ROWS), value => THREE.DataUtils.toHalfFloat(value));
  table = new THREE.DataTexture(half, COLUMNS, ROWS, THREE.RedFormat, THREE.HalfFloatType);
  table.minFilter = table.magFilter = THREE.LinearFilter;
  table.needsUpdate = true;
  return table;
}

const vertexShader = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vToEye;
  varying vec3 vRight;
  varying vec3 vUp;
  varying vec3 vAxis;
  varying float vSpin;
  ${INSTANCE_LIGHT.vertexPars}
  #include <fog_pars_vertex>
  void main() {
    ${INSTANCE_LIGHT.vertex}
    vec3 centre = (modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
    float size = length(instanceMatrix[0].xyz);
    float away = length(centre);
    vToEye = -centre / away;
    vRight = normalize(cross((viewMatrix * vec4(0., 1., 0., 0.)).xyz, vToEye));
    vUp = cross(vToEye, vRight);
    vAt = position.xy * ${CARD.toFixed(4)};
    // THE DISC KEEPS ITS BEST SIDE TO THE EYE (owner 2026-12-25: it was ugly once turned). Going round it runs the gas past
    // and rocks the disc a little; looking from higher opens it. It never rolls over, and never shows its bare edge.
    vec3 eye = vToEye * mat3(viewMatrix);
    vSpin = atan(eye.x, eye.z);
    float open = mix(.06, .27, .5 + .5 * eye.y);
    float lean = .2 + .07 * sin(vSpin);
    vAxis = (cos(lean) * vUp + sin(lean) * vRight) * sqrt(1. - open * open) + vToEye * open;
    // Drawn just in front of its own shadow, the same size on screen.
    float lift = min(size * ${(SHADOW * 1.05).toFixed(3)}, away * .5);
    vec4 mvPosition = vec4((centre + (vRight * vAt.x + vUp * vAt.y) * size) * (1. - lift / away), 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uPaths;
  uniform sampler2D uGas;
  uniform float uTime;
  varying vec2 vAt;
  varying vec3 vToEye;
  varying vec3 vRight;
  varying vec3 vUp;
  varying vec3 vAxis;
  varying float vSpin;
  ${INSTANCE_LIGHT.fragmentPars}
  #include <fog_pars_fragment>
  #define PI 3.14159265359

  float square(float x) { return x * x; }
  float column(float aim) {
    float s = aim < ${CRITICAL_AIM.toFixed(5)}
      ? -sqrt(max(0., 1. - aim / ${CRITICAL_AIM.toFixed(5)}))
      : sqrt((aim - ${CRITICAL_AIM.toFixed(5)}) / ${(WIDEST_AIM - CRITICAL_AIM).toFixed(5)});
    return (s * .5 + .5) * ${((COLUMNS - 1) / COLUMNS).toFixed(5)} + ${(0.5 / COLUMNS).toFixed(5)};
  }
  float nearness(float col, float turn) {
    return texture2D(uPaths, vec2(col, turn / ${FURTHEST_TURN.toFixed(5)} * ${((ROWS - 1) / ROWS).toFixed(5)} + ${(0.5 / ROWS).toFixed(5)})).r;
  }

  /** White heat inside, gold, then dim copper: 0 cold to 1.2 hot. */
  vec3 heat(float t) {
    vec3 c = mix(vec3(.16, .03, .012), vec3(.72, .2, .045), smoothstep(.1, .38, t));
    c = mix(c, vec3(1.15, .6, .22), smoothstep(.3, .6, t));
    c = mix(c, vec3(1.42, 1.1, .72), smoothstep(.55, .85, t));
    return mix(c, vec3(1.5, 1.45, 1.4), smoothstep(.85, 1.2, t));
  }

  /** The gas at one place of the disc (R broad, G thin lanes, B torn clouds), turning faster the closer it is; two takes cross-fade so it never winds up. The thin outer sheets read it coarse. */
  vec3 gas(float across, float r, float angle, bool coarse) {
    float rate = 1.5 * pow(r / ${DISC[0].toFixed(2)}, -1.5);
    const float SPAN = 16.;
    float a = fract(uTime / SPAN), b = fract(uTime / SPAN + .5);
    float turn = angle / (2. * PI);
    vec2 first = vec2(turn - rate * (a - .5) * SPAN / (2. * PI), across), second = vec2(turn - rate * (b - .5) * SPAN / (2. * PI) + .37, across);
    if (coarse) return mix(textureLod(uGas, first, 2.5).rgb, textureLod(uGas, second, 2.5).rgb, abs(a * 2. - 1.));
    // The angle jumps by a whole turn at one spoke: its slope is unwrapped, or a seam shows there. Read softer than sharp: silk, not hair.
    vec2 dx = vec2(dFdx(turn), dFdx(across)), dy = vec2(dFdy(turn), dFdy(across));
    dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
    dx *= 1.9; dy *= 1.9;
    return mix(textureGrad(uGas, first, dx, dy).rgb, textureGrad(uGas, second, dx, dy).rgb, abs(a * 2. - 1.));
  }

  /** One sheet of the disc, 'high' of it above its middle: its light, already dimmed or lifted by the way it moves. */
  vec4 sheet(float u, float turn, float high, float aim, vec3 outward, vec3 orbitAxis, vec3 discX, vec3 discY) {
    // No early way out: the slopes the gas is read by must be taken on every pixel.
    float met = step(.02, u) * step(u, .998);
    u = clamp(u, .02, .998);
    float r = 1. / u, across = (r - ${DISC[0].toFixed(2)}) / ${(DISC[1] - DISC[0]).toFixed(2)};
    vec3 at = cos(turn) * vToEye + sin(turn) * outward;
    vec3 g = gas(across, r, atan(dot(at, discY), dot(at, discX)) + vSpin, high != 0.);
    // The outside thins into veils, so the disc has no rim and no tips.
    float veil = 1. - smoothstep(.1, 1., across + (1. - g.b) * .16 * smoothstep(.1, .8, across));
    float inner = smoothstep(${(DISC[0] - 0.1).toFixed(2)}, ${(DISC[0] + 0.35).toFixed(2)}, r);
    float cover = met * clamp(inner * veil * (high == 0. ? .62 + .6 * g.r * g.g : .2 * g.r), 0., 1.);
    // The side turning toward the eye burns whiter and brighter.
    float speed = sqrt(.5 * u * u * u);
    float shift = sqrt(max(1. - 1.5 * u, 0.)) / (1. + speed * aim * dot(orbitAxis, vAxis) * .75);
    float hot = pow(${DISC[0].toFixed(2)} * u, .78) * (.72 + .4 * g.r) * mix(1., shift, .55);
    vec3 light = heat(hot) * (.24 + 1.25 * g.g * g.g + .55 * g.r * g.r * g.g) * pow(shift, 1.7) * 1.5;
    // A shoulder for the hottest gas: it stays white-hot without losing its lanes.
    light = 1.7 * light / (1. + .5 * max(light.r, max(light.g, light.b)));
    return vec4(light * cover, cover * .96);
  }
  vec4 over(vec4 front, vec4 back) { return front + (1. - front.a) * back; }

  void main() {
    float reach = length(vAt);
    float aim = reach / ${HOLE.toFixed(5)};
    if (aim > ${(DISC[1] + 0.9).toFixed(2)}) discard;
    vec3 toEye = normalize(vToEye);
    vec3 axis = normalize(vAxis);
    vec3 outward = (normalize(vRight) * vAt.x + normalize(vUp) * vAt.y) / max(reach, 1e-4);
    vec3 orbitAxis = cross(toEye, outward);
    vec3 discX = normalize(cross(axis, toEye));
    vec3 discY = cross(axis, discX);
    float facing = dot(axis, toEye), rising = dot(axis, outward);
    float steep = length(vec2(facing, rising));
    float turn = mod(atan(-facing, rising), PI);
    float col = column(aim);
    float middle = nearness(col, turn);
    // Three sheets give the near side its depth; the far side, bent over the hole, needs one.
    float thick = .34 * (1. - .7 * smoothstep(0., 1., ${DISC[0].toFixed(2)} * middle)) / max(steep, .1);
    vec4 seen = sheet(nearness(col, turn - thick), turn - thick, -1., aim, outward, orbitAxis, discX, discY);
    seen = over(seen, sheet(middle, turn, 0., aim, outward, orbitAxis, discX, discY));
    seen = over(seen, sheet(nearness(col, turn + thick), turn + thick, 1., aim, outward, orbitAxis, discX, discY));
    float near = seen.a;
    seen = over(seen, sheet(nearness(col, turn + PI), turn + PI, 0., aim, outward, orbitAxis, discX, discY));
    // Light that circled the hole before it left: a hair-thin ring at the shadow's edge.
    float edge = fwidth(aim);
    float ring = exp(-square((aim - ${(CRITICAL_AIM * 1.012).toFixed(4)}) / max(.03, edge * .8)));
    float shadow = 1. - smoothstep(${CRITICAL_AIM.toFixed(4)} - edge, ${CRITICAL_AIM.toFixed(4)} + edge * .5, aim);
    seen = over(seen, vec4(ring * heat(.95) * (1. - .4 * dot(orbitAxis, axis)) * .9, max(shadow, ring * .5)));
    gl_FragColor = seen;
    // A strike tears the dark ball itself, behind the near side of the disc: a struck world must read as struck.
    float across = min(aim / ${CRITICAL_AIM.toFixed(5)}, 1.);
    vec3 vPlace = (outward * across + toEye * sqrt(1. - across * across)) * mat3(viewMatrix);
    ${SCAR_SLOT}
    gl_FragColor.rgb = mix(seen.rgb, gl_FragColor.rgb, shadow * (1. - near));
    ${INSTANCE_LIGHT.fragment}
    #include <colorspace_fragment>
    #ifdef USE_FOG
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, smoothstep(fogNear, fogFar, vFogDepth));
    #endif
  }
`;

/** The disc and everything the hole does to its light, on one card that faces the eye. */
export function horizonMaterial(gas: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uPaths: { value: lightTexture() }, uGas: { value: worldMap(gas) } },
    vertexShader: insideShape(vertexShader), fragmentShader: insideShape(fragmentShader), fog: true, toneMapped: false, transparent: true, depthWrite: false,
    premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}
