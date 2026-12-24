import * as THREE from 'three';
import { CRITICAL_AIM, FURTHEST_TURN, lightTable, WIDEST_AIM } from './horizonLight.js';
import { INSTANCE_LIGHT, SCAR_SLOT, worldMap } from './legendShader.js';

/** The shadow's radius in world radii; the rest of the world's room belongs to the disc. */
export const SHADOW = 0.62;
const HOLE = SHADOW / CRITICAL_AIM;
/** The disc's edges in horizon radii: it starts at the last stable orbit. */
const DISC = [2.9, 8.6] as const;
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
  ${INSTANCE_LIGHT.vertexPars}
  #include <fog_pars_vertex>
  void main() {
    ${INSTANCE_LIGHT.vertex}
    vec3 centre = (modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
    float size = length(instanceMatrix[0].xyz);
    float away = length(centre);
    vToEye = -centre / away;
    vRight = normalize(cross(vec3(0., 1., 0.), vToEye));
    vUp = cross(vToEye, vRight);
    vAt = position.xy * ${CARD.toFixed(4)};
    // The disc leans its own way, but never lies face on or edge on: the bend over the hole always shows.
    vec3 axis = normalize((viewMatrix * vec4(normalize(vec3(.2, 1., .12)), 0.)).xyz);
    float open = dot(axis, vToEye);
    vec3 side = normalize(axis - vToEye * open);
    float kept = sign(open + 1e-4) * clamp(abs(open), .13, .34);
    vAxis = side * sqrt(1. - kept * kept) + vToEye * kept;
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

  /** White heat inside, gold, then ember: 0 cold to 1.4 hot. */
  vec3 heat(float t) {
    vec3 c = mix(vec3(.09, .006, .012), vec3(.82, .11, .02), smoothstep(.08, .4, t));
    c = mix(c, vec3(1.25, .58, .16), smoothstep(.32, .62, t));
    c = mix(c, vec3(1.5, 1.12, .66), smoothstep(.58, .9, t));
    return mix(c, vec3(1.55, 1.6, 1.75), smoothstep(.95, 1.35, t));
  }

  /** The gas at one place of the disc, turning faster the closer it is; two takes cross-fade so it never winds up. */
  float gas(float r, float angle, out float fine) {
    float across = (r - ${DISC[0].toFixed(2)}) / ${(DISC[1] - DISC[0]).toFixed(2)};
    float rate = 1.9 * pow(r / ${DISC[0].toFixed(2)}, -1.5);
    const float SPAN = 14.;
    float a = fract(uTime / SPAN), b = fract(uTime / SPAN + .5);
    float turn = angle / (2. * PI);
    // The angle jumps by a whole turn at one spoke: its slope is unwrapped, or a seam shows there.
    vec2 dx = vec2(dFdx(turn), dFdx(across)), dy = vec2(dFdy(turn), dFdy(across));
    dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
    vec2 one = textureGrad(uGas, vec2(turn - rate * (a - .5) * SPAN / (2. * PI), across), dx, dy).rg;
    vec2 two = textureGrad(uGas, vec2(turn - rate * (b - .5) * SPAN / (2. * PI) + .37, across), dx, dy).rg;
    vec2 mixed = mix(one, two, abs(a * 2. - 1.));
    fine = mixed.g;
    return mixed.r;
  }

  /** One crossing of the disc: its light, already dimmed or lifted by the way it moves. */
  vec4 crossing(float u, float turn, float aim, vec3 outward, vec3 orbitAxis, vec3 discX, vec3 discY) {
    if (u <= .02 || u >= .999) return vec4(0.);
    float r = 1. / u;
    if (r < ${(DISC[0] - 0.3).toFixed(2)} || r > ${(DISC[1] + 0.3).toFixed(2)}) return vec4(0.);
    vec3 at = cos(turn) * vToEye + sin(turn) * outward;
    float angle = atan(dot(at, discY), dot(at, discX));
    float fine;
    float body = gas(r, angle, fine);
    float inner = smoothstep(${(DISC[0] - 0.12).toFixed(2)}, ${(DISC[0] + 0.3).toFixed(2)}, r);
    float outer = 1. - smoothstep(${(DISC[1] - 3.4).toFixed(2)}, ${DISC[1].toFixed(2)}, r + (1. - body) * 1.6);
    // The side turning toward the eye burns whiter and brighter; the side leaving it sinks into ember.
    float speed = sqrt(.5 * u * u * u);
    float shift = sqrt(1. - 1.5 * u) / (1. + speed * aim * dot(orbitAxis, vAxis));
    float hot = pow(${DISC[0].toFixed(2)} * u, .85) * (.62 + .62 * body) * mix(1., shift, .85);
    vec3 light = heat(hot * 1.08) * (.22 + 1.3 * body * body + .9 * fine * fine) * pow(shift, 2.1);
    // A shoulder for the hottest gas: it stays white-hot without losing its strands.
    light = 1.5 * light / (1. + .62 * max(light.r, max(light.g, light.b)));
    float cover = inner * outer * clamp(.3 + body * 1.1, 0., 1.);
    return vec4(light * cover * 1.3, cover);
  }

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
    float turn = atan(-dot(axis, toEye), dot(axis, outward));
    turn = mod(turn, PI);
    float col = column(aim);
    vec4 near = crossing(nearness(col, turn), turn, aim, outward, orbitAxis, discX, discY);
    vec4 far = crossing(nearness(col, turn + PI), turn + PI, aim, outward, orbitAxis, discX, discY);
    // Light that circled the hole before it left: a hair-thin ring at the shadow's edge.
    float edge = fwidth(aim);
    float ring = exp(-square((aim - ${(CRITICAL_AIM * 1.012).toFixed(4)}) / max(.035, edge * .8)));
    float shift = 1. - .55 * dot(orbitAxis, axis);
    vec3 colour = near.rgb + (1. - near.a) * (far.rgb + (1. - far.a) * ring * vec3(1.35, .92, .5) * shift);
    float shadow = 1. - smoothstep(${CRITICAL_AIM.toFixed(4)} - edge, ${CRITICAL_AIM.toFixed(4)} + edge * .5, aim);
    float alpha = 1. - (1. - near.a) * (1. - far.a) * (1. - shadow);
    alpha = clamp(alpha + ring * .5, 0., 1.);
    gl_FragColor = vec4(colour, alpha);
    // A strike tears the dark ball itself, behind the near side of the disc: a struck world must read as struck.
    float across = min(aim / ${CRITICAL_AIM.toFixed(5)}, 1.);
    vec3 vPlace = (outward * across + toEye * sqrt(1. - across * across)) * mat3(viewMatrix);
    ${SCAR_SLOT}
    gl_FragColor.rgb = mix(colour, gl_FragColor.rgb, shadow * (1. - near.a));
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
    vertexShader, fragmentShader, fog: true, toneMapped: false, transparent: true, depthWrite: false,
    premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}
