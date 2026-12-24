import * as THREE from 'three';
import { KIND } from './heliosCage.js';
import { addLight, INSTANCE_LIGHT, SOLID_FRAGMENT_END, SOLID_VERTEX, solidMaterial, worldMap } from './legendShader.js';

/** The captive star's radius in world radii. */
export const STAR = 0.8;

const star = /* glsl */ `
  uniform sampler2D uSkin;
  void main() {
    // Its skin boils: two takes drift apart and swap, each pushed by the other's bright threads.
    float a = fract(uTime / 7.), b = fract(uTime / 7. + .5);
    vec2 push = (texture2D(uSkin, vUv * vec2(1., 1.) + vec2(uTime * .002, 0.)).gr - .5) * .03;
    vec3 one = texture2D(uSkin, vUv + push * a + vec2(uTime * .0015, 0.)).rgb;
    vec3 two = texture2D(uSkin, vUv + push * b + vec2(uTime * .0015 + .31, 0.)).rgb;
    vec3 skin = mix(one, two, abs(a * 2. - 1.));
    float facing = clamp(dot(normalize(vNormalW), normalize(vToEyeW)), 0., 1.);
    float heat = .10 + .46 * skin.r + .66 * skin.g - .42 * skin.b;
    heat *= .62 + .5 * pow(facing, .6);
    vec3 colour = mix(vec3(.42, .035, .004), vec3(1.25, .30, .03), smoothstep(.1, .45, heat));
    colour = mix(colour, vec3(1.7, .86, .22), smoothstep(.4, .75, heat));
    colour = mix(colour, vec3(1.9, 1.6, 1.05), smoothstep(.72, 1.1, heat));
    gl_FragColor = vec4(colour, 1.);
    ${SOLID_FRAGMENT_END}
  }
`;

const outward = (vertex: string): string => vertex
  .replace('varying vec2 vUv;', 'varying vec3 vOutW;\n  varying vec2 vUv;')
  .replace('vUv = uv;', 'vUv = uv;\n    vOutW = mat3(modelMatrix * instanceMatrix) * position;');
const cageVertex = outward(SOLID_VERTEX)
  .replace('varying vec2 vUv;', 'attribute float aKind;\n  varying float vKind;\n  varying vec3 vFace;\n  varying vec2 vUv;')
  .replace('vUv = uv;', 'vUv = uv;\n    vKind = aKind;\n    vFace = normal;');

/** Dark collector glass, gold frames, steel beams; every face that looks inward burns with the star's light. */
const cage = /* glsl */ `
  varying float vKind;
  varying vec3 vFace;
  varying vec3 vOutW;
  /** Hexagon cells: how far this point is from its cell's edge (0 on it), and which cell it is. */
  vec3 comb(vec2 at) {
    const vec2 S = vec2(1., 1.7320508);
    vec4 c = floor(vec4(at, at - vec2(.5, 1.)) / S.xyxy) + .5;
    vec4 h = vec4(at - c.xy * S, at - (c.zw + .5) * S);
    vec4 own = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + .5);
    vec2 d = abs(own.xy);
    return vec3(.5 - max(d.x, dot(d, S * .5)), own.zw);
  }
  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    if (!gl_FrontFacing) n = -n;
    vec3 out_ = normalize(vPlace);
    vec3 half_ = normalize(uKey + toEye);
    float sun = max(0., dot(n, uKey)), shine = max(0., dot(n, half_));
    float facing = clamp(dot(n, toEye), 0., 1.);
    float radius = length(vPlace);
    vec3 colour;
    if (vKind < ${(KIND.plate + 0.5).toFixed(1)}) {
      // Collector glass, near black, cut into small cells of gold wire. Cells charge in waves that run round the cage.
      vec3 face = normalize(vFace), side = normalize(cross(face, vec3(.31, .87, .39))), other = cross(face, side);
      vec3 cell = comb(vec2(dot(vPlace, side), dot(vPlace, other)) * 34. + vUv.y * 7.);
      float soft = fwidth(cell.x) * 1.2;
      float near = 1. - smoothstep(.10, .40, soft);
      float wire = 1. - smoothstep(.035, .035 + soft, cell.x);
      float own = fract(sin(dot(cell.yz, vec2(12.99, 78.23)) + floor(vUv.y * 997. + .5)) * 43758.55);
      float wave = pow(max(0., sin(dot(out_, vec3(1.7, 2.6, 1.1)) * 2.2 - uTime * .9 + vUv.y * 1.6)), 4.);
      float lit = smoothstep(.72, 1.05, own + wave * .42) * (.15 + .85 * wave);
      // The pane bows a little, so a glint slides across it instead of filling it.
      vec3 bowed = normalize(n + normalize(vOutW) * 1.2);
      float glint = pow(max(0., dot(bowed, half_)), 420.) * 1.5 + pow(max(0., dot(bowed, half_)), 40.) * .10;
      vec3 sky = mix(vec3(.006, .012, .03), vec3(.16, .30, .58), pow(1. - clamp(dot(bowed, toEye), 0., 1.), 4.));
      colour = mix(vec3(.002, .003, .009), vec3(.004, .010, .028), own) * (.5 + 2. * sun) + sky * .5 + vec3(1.2, 1.1, .95) * glint;
      colour += vec3(.95, .42, .09) * mix(.12, wire * .5, near) * (.4 + 1.1 * wave);
      colour += vec3(1.35, .48, .06) * lit * mix(.45, 1.1 * smoothstep(.04, .12, cell.x), near);
    } else if (vKind < ${(KIND.frame + 0.5).toFixed(1)}) {
      vec3 gold = vec3(.62, .33, .095);
      colour = gold * (.09 + .95 * sun) + vec3(1.5, 1.06, .52) * pow(shine, 34.) * 1.1 + vec3(.5, .42, .4) * pow(1. - facing, 4.) * .5;
    } else if (vKind < ${(KIND.beam + 0.5).toFixed(1)}) {
      vec3 steel = vec3(.075, .07, .078);
      float inward = (1. - smoothstep(.935, .97, radius));
      colour = steel * (.12 + 1.3 * sun) + vec3(.9, .8, .66) * pow(shine, 22.) * .5 + vec3(1.5, .52, .08) * (inward * .95 + .06);
    } else if (vKind < ${(KIND.spire + 0.5).toFixed(1)}) {
      vec3 gold = mix(vec3(.09, .08, .085), vec3(.66, .38, .12), step(.28, vUv.x));
      colour = gold * (.14 + 1.25 * sun) + vec3(1.4, 1.1, .7) * pow(shine, 24.) * .9;
      float beat = .55 + .45 * sin(uTime * 2.4 + vUv.y * 20.);
      colour += vec3(1.8, .72, .16) * smoothstep(.72, .98, vUv.x) * beat * 1.4;
    } else {
      float glow = (1. - smoothstep(.945, .99, radius));
      colour = vec3(.10, .055, .03) * (.2 + sun) + vec3(1.35, .40, .05) * glow * (.30 + .5 * facing);
    }
    gl_FragColor = vec4(colour, 1.);
    ${SOLID_FRAGMENT_END}
  }
`;

/** Light in the thin gas round the cage: it stands out past the edge of the ball and never veils the face of it. */
const shaft = /* glsl */ `
  varying vec3 vOutW;
  void main() {
    vec3 toEye = normalize(vToEyeW);
    float edge = 1. - smoothstep(.12, .62, abs(dot(normalize(vOutW), toEye)));
    float facing = abs(dot(normalize(vNormalW), toEye));
    float along = clamp(vUv.x, 0., 1.);
    float flicker = .8 + .2 * sin(uTime * (1.1 + vUv.y) + vUv.y * 40.);
    float light = pow(1. - along, 1.8) * smoothstep(0., .45, facing) * edge * flicker;
    gl_FragColor = vec4(mix(vec3(1.2, .52, .12), vec3(.85, .16, .015), along) * light * .23, 1.);
    ${INSTANCE_LIGHT.fragment}
    #include <colorspace_fragment>
    #ifdef USE_FOG
      gl_FragColor.rgb *= 1. - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  }
`;

export const starMaterial = (skin: THREE.Texture): THREE.ShaderMaterial => solidMaterial(star, { uSkin: { value: worldMap(skin) } });

export function cageMaterial(): THREE.ShaderMaterial {
  const material = solidMaterial(cage, {}, cageVertex);
  material.side = THREE.DoubleSide;
  return material;
}

export function shaftMaterial(): THREE.ShaderMaterial {
  const material = solidMaterial(shaft, {}, outward(SOLID_VERTEX));
  material.side = THREE.DoubleSide;
  addLight(material);
  return material;
}
