import * as THREE from 'three';
import { addLight, INSTANCE_LIGHT, SOLID_FRAGMENT_END, SOLID_VERTEX, solidMaterial } from './legendShader.js';
import { ZENITH_KIND } from './zenithCore.js';

/**
 * ZENITH CITADEL SHADERS (3.000 Trophies — Galaxy Legend exclusive):
 *  - Captive celestial sapphire-white & solar-gold pulsar heart (pure procedural 3D plasma fBm, zero texture downloads).
 *  - Multi-material armored fortress megastructure: obsidian-titanium plates with glowing golden-cyan city lattices,
 *    brushed imperial gold frames & crown towers, luminous sapphire-gold crystals, and tilted 3D armillary hoops.
 *  - Edge-weighted additive volumetric canyon shafts & orbiting imperial sentinel streaks.
 *  All math is strictly Adreno-GPU safe (zero pow(negative, ...), clamped dots).
 */

const outwardVertex = SOLID_VERTEX
  .replace('varying vec2 vUv;', 'varying vec3 vOutW;\n  varying vec2 vUv;')
  .replace('vUv = uv;', 'vUv = uv;\n    vOutW = mat3(modelMatrix * instanceMatrix) * position;');

const citadelVertex = outwardVertex
  .replace('varying vec2 vUv;', 'attribute float aKind;\n  varying float vKind;\n  varying vec3 vFace;\n  varying vec2 vUv;')
  .replace('vUv = uv;', 'vUv = uv;\n    vKind = aKind;\n    vFace = normal;');

const heartFragment = /* glsl */ `
  float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = h3(i), n100 = h3(i + vec3(1,0,0)), n010 = h3(i + vec3(0,1,0)), n110 = h3(i + vec3(1,1,0));
    float n001 = h3(i + vec3(0,0,1)), n101 = h3(i + vec3(1,0,1)), n011 = h3(i + vec3(0,1,1)), n111 = h3(i + vec3(1,1,1));
    return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y), mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
  }
  float ridge3(vec3 p) {
    float s = 0.0, a = 0.54;
    for (int i = 0; i < 4; i++) {
      float r = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
      s += a * (r * r);
      p = p * 2.15 + vec3(1.9, -1.4, 1.1);
      a *= 0.5;
    }
    return s;
  }
  void main() {
    vec3 dir = normalize(vPlace);
    float facing = clamp(dot(normalize(vNormalW), normalize(vToEyeW)), 0.0, 1.0);
    // Fierce ridged celestial sapphire-cobalt & incandescent cyan-white pulsar starfire (zero muddy cloud mixing)
    float ct = cos(uTime * 0.24), st = sin(uTime * 0.24);
    vec3 swirl = vec3(dir.x * ct - dir.z * st, dir.y, dir.x * st + dir.z * ct);
    float warp = ridge3(swirl * 3.6 + vec3(0.0, uTime * 0.16, -uTime * 0.12));
    float arcs = ridge3(swirl * 7.2 + vec3(warp * 2.4) - vec3(uTime * 0.22, -uTime * 0.14, uTime * 0.18));
    float granules = vnoise(swirl * 16.0 + vec3(warp * 1.5, uTime * 0.28, 0.0));
    float heat = clamp(warp * 0.42 + arcs * 0.64 + granules * 0.16, 0.0, 1.25) * (0.58 + 0.52 * pow(facing, 0.55));
    // Pure abyssal indigo -> electric royal sapphire -> blazing azure-cyan -> incandescent pulsar white-blue
    vec3 col = mix(vec3(0.014, 0.032, 0.20), vec3(0.04, 0.25, 1.12), smoothstep(0.16, 0.46, heat));
    col = mix(col, vec3(0.22, 0.84, 1.78), smoothstep(0.46, 0.76, heat));
    col = mix(col, vec3(1.48, 1.82, 2.25), smoothstep(0.76, 1.04, heat));
    // Limb corona rim inside the Dyson containment lattice
    col += vec3(0.12, 0.58, 1.35) * pow(1.0 - facing, 2.6) * 0.55;
    gl_FragColor = vec4(col, 1.0);
    ${SOLID_FRAGMENT_END}
  }
`;

const citadelFragment = /* glsl */ `
  varying float vKind;
  varying vec3 vFace;
  varying vec3 vOutW;

  /** Hexagonal micro-lattice on obsidian armor plates (identical precision to helios.ts). */
  vec3 comb(vec2 at) {
    const vec2 S = vec2(1.0, 1.7320508);
    vec4 c = floor(vec4(at, at - vec2(0.5, 1.0)) / S.xyxy) + 0.5;
    vec4 h = vec4(at - c.xy * S, at - (c.zw + 0.5) * S);
    vec4 own = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 0.5);
    vec2 d = abs(own.xy);
    return vec3(0.5 - max(d.x, dot(d, S * 0.5)), own.zw);
  }

  /** Studio reflection room for crisp imperial brushed gold & dark obsidian titanium. */
  vec3 studioLight(vec3 d) {
    vec3 c = mix(vec3(0.015, 0.022, 0.042), vec3(0.09, 0.13, 0.22), smoothstep(-0.7, 0.9, d.y));
    c += vec3(2.9, 2.7, 2.3) * smoothstep(0.86, 0.96, dot(d, uKey));
    c += vec3(0.65, 1.05, 1.75) * smoothstep(0.78, 0.94, dot(d, normalize(vec3(0.72, 0.28, -0.64))));
    c += vec3(1.15, 0.72, 0.36) * smoothstep(0.86, 0.96, dot(d, normalize(vec3(0.40, -0.38, 0.83))));
    return c;
  }

  vec3 imperialGold(vec3 n, vec3 toEye, float sun) {
    vec3 seen = studioLight(reflect(-toEye, n));
    float lum = dot(seen, vec3(0.3, 0.5, 0.2));
    float fres = pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 3.6);
    vec3 body = mix(vec3(0.14, 0.055, 0.008), vec3(0.95, 0.60, 0.18), smoothstep(0.05, 0.75, lum + sun * 0.45));
    return body * (0.58 + 0.58 * sun) + seen * vec3(1.0, 0.76, 0.38) * 0.62 + vec3(1.0, 0.68, 0.24) * fres * 0.28;
  }

  void main() {
    vec3 n = normalize(vNormalW), toEye = normalize(vToEyeW);
    if (!gl_FrontFacing) n = -n;
    vec3 outDir = normalize(vPlace);
    vec3 halfVec = normalize(uKey + toEye);
    float sun = max(0.0, dot(n, uKey));
    float shine = max(0.0, dot(n, halfVec));
    float facing = clamp(dot(n, toEye), 0.0, 1.0);
    float radius = length(vPlace);
    vec3 colour;

    if (vKind < ${(ZENITH_KIND.plate + 0.5).toFixed(1)}) {
      // Deep obsidian-midnight fortress armor with illuminated golden city-cells & sapphire shield grid
      vec3 face = normalize(vFace);
      vec3 side = normalize(cross(face, abs(face.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.28, 0.89, 0.36)));
      vec3 other = cross(face, side);
      vec3 cell = comb(vec2(dot(vPlace, side), dot(vPlace, other)) * 32.0 + vUv.y * 6.0);
      float soft = max(fwidth(cell.x) * 1.2, 1e-5);
      float near = 1.0 - smoothstep(0.10, 0.42, soft);
      float wire = 1.0 - smoothstep(0.036, 0.036 + soft, cell.x);
      float cellId = fract(sin(dot(cell.yz, vec2(12.99, 78.23)) + floor(vUv.y * 913.0 + 0.5)) * 43758.55);
      float wave = pow(max(0.0, sin(dot(outDir, vec3(1.8, 2.5, 1.2)) * 2.4 - uTime * 0.95 + vUv.y * 2.0)), 3.0);
      float litGold = smoothstep(0.66, 0.98, cellId + wave * 0.32) * (0.28 + 0.72 * wave);
      float litCyan = smoothstep(0.84, 1.02, fract(cellId * 7.3) + wave * 0.28);
      vec3 bowed = normalize(n + normalize(vOutW) * 0.95);
      float glint = pow(max(0.0, dot(bowed, halfVec)), 320.0) * 1.2 + pow(max(0.0, dot(bowed, halfVec)), 40.0) * 0.10;
      vec3 rimSky = mix(vec3(0.006, 0.010, 0.024), vec3(0.14, 0.34, 0.72), pow(1.0 - clamp(dot(bowed, toEye), 0.0, 1.0), 3.6));
      colour = mix(vec3(0.008, 0.012, 0.026), vec3(0.022, 0.032, 0.062), cellId) * (0.48 + 1.25 * sun) + rimSky * 0.36 + vec3(1.15, 1.02, 0.82) * glint;
      colour += vec3(0.95, 0.66, 0.18) * mix(0.12, wire * 0.44, near) * (0.45 + 0.85 * wave);
      colour += vec3(1.38, 0.94, 0.28) * litGold * mix(0.45, 1.05 * smoothstep(0.04, 0.12, cell.x), near);
      colour += vec3(0.20, 0.78, 1.38) * litCyan * mix(0.30, 0.82, near);
    } else if (vKind < ${(ZENITH_KIND.frame + 0.5).toFixed(1)}) {
      // Beveled brushed imperial gold plate frames
      colour = imperialGold(n, toEye, sun);
    } else if (vKind < ${(ZENITH_KIND.trench + 0.5).toFixed(1)}) {
      // Inner canyon walls glowing fiercely with bounced sapphire-gold starlight from the heart
      float inward = 1.0 - smoothstep(0.925, 0.995, radius);
      float pulse = 0.82 + 0.18 * sin(uTime * 2.0 + vUv.y * 12.0);
      colour = vec3(0.05, 0.06, 0.10) * (0.3 + sun) + mix(vec3(0.22, 0.85, 1.55), vec3(1.45, 1.02, 0.34), inward) * (0.35 + 0.95 * inward) * pulse;
    } else if (vKind < ${(ZENITH_KIND.spire + 0.5).toFixed(1)}) {
      // Sovereign citadel spires & equatorial bastions: obsidian base -> brushed gold upper tiers + illuminated tower windows
      float along = clamp(vUv.x, 0.0, 1.0);
      vec3 obsidianTower = vec3(0.036, 0.048, 0.082) * (0.38 + 1.35 * sun) + vec3(0.65, 0.82, 1.15) * pow(shine, 32.0) * 0.45;
      vec3 goldTier = imperialGold(n, toEye, sun);
      float goldBand = smoothstep(0.24, 0.32, along) * (1.0 - smoothstep(0.46, 0.54, along)) + smoothstep(0.68, 0.78, along);
      colour = mix(obsidianTower, goldTier, clamp(goldBand, 0.0, 1.0));
      // Warm architectural fortress light slits running vertically up the towers
      float floors = step(0.55, fract(along * 18.0)) * smoothstep(0.10, 0.25, along) * (1.0 - smoothstep(0.75, 0.92, along));
      colour += vec3(1.35, 0.92, 0.32) * floors * 0.48;
      // Glowing cyan-gold emitter ring near spire tip
      float tipGlow = smoothstep(0.84, 0.98, along);
      colour += vec3(0.32, 0.88, 1.55) * tipGlow * (0.75 + 0.25 * sin(uTime * 2.8 + vUv.y * 18.0));
    } else if (vKind < ${(ZENITH_KIND.crystal + 0.5).toFixed(1)}) {
      // Levitating faceted celestial sapphire-gold star-crystals
      float pulse = 0.82 + 0.18 * sin(uTime * 2.6 + vUv.y * 16.0);
      float fres = pow(1.0 - facing, 2.0);
      colour = mix(vec3(0.18, 0.76, 1.48), vec3(1.55, 1.36, 0.78), smoothstep(0.35, 0.95, vUv.x)) * pulse
        + vec3(0.85, 0.96, 1.55) * (0.45 * sun + 0.55 * fres);
    } else if (vKind < ${(ZENITH_KIND.ringGold + 0.5).toFixed(1)}) {
      // Brushed imperial gold armillary crown hoops & sentinel chevrons
      colour = imperialGold(n, toEye, sun);
    } else {
      // Obsidian-titanium structural armillary core with glowing cyan energy conduit seam
      vec3 seen = studioLight(reflect(-toEye, n));
      float seam = 1.0 - smoothstep(0.12, 0.42, abs(vUv.x - 0.5));
      float pulse = 0.8 + 0.2 * sin(uTime * 3.0 - vUv.y * 25.1327);
      colour = vec3(0.025, 0.036, 0.064) * (0.4 + 1.2 * sun) + seen * vec3(0.45, 0.58, 0.82) * 0.45
        + vec3(0.28, 0.88, 1.55) * seam * 0.95 * pulse;
    }

    gl_FragColor = vec4(colour, 1.0);
    ${SOLID_FRAGMENT_END}
  }
`;

const shaftFragment = /* glsl */ `
  varying vec3 vOutW;
  void main() {
    vec3 toEye = normalize(vToEyeW);
    float edge = 1.0 - smoothstep(0.12, 0.62, abs(dot(normalize(vOutW), toEye)));
    float facing = abs(dot(normalize(vNormalW), toEye));
    float along = clamp(vUv.x, 0.0, 1.0);
    float flicker = 0.82 + 0.18 * sin(uTime * (1.2 + vUv.y) + vUv.y * 36.0);
    float light = pow(max(1.0 - along, 0.0), 2.4) * smoothstep(0.0, 0.48, facing) * edge * flicker;
    vec3 col = mix(vec3(0.28, 0.84, 1.42), vec3(1.05, 0.70, 0.18), along);
    gl_FragColor = vec4(col * light * 0.11, 1.0);
    ${INSTANCE_LIGHT.fragment}
    #include <colorspace_fragment>
    #ifdef USE_FOG
      gl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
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
    vec3 axis = normalize(normal);
    vec3 ref = abs(axis.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 u = normalize(cross(axis, ref));
    vec3 v = cross(axis, u);
    float own = uv.y;
    float way = fract(own * 13.0) > 0.5 ? 1.0 : -1.0;
    float turn = own * 40.0 + uTime * way * (0.12 + 0.12 * fract(own * 29.0)) - way * (1.0 - position.x) * (0.07 + 0.07 * own);
    vec3 at = (u * cos(turn) + v * sin(turn)) * position.z;
    mat4 world = modelMatrix * instanceMatrix;
    vec4 mvPosition = viewMatrix * world * vec4(at, 1.0);
    vec3 along = (viewMatrix * world * vec4((v * cos(turn) - u * sin(turn)) * way, 0.0)).xyz;
    vec3 outDir = normalize(cross(along, mvPosition.xyz));
    float size = length(world[0].xyz);
    mvPosition.xyz += outDir * position.y * max(size * 0.0055, -mvPosition.z * 0.0012);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const trafficFragment = /* glsl */ `
  varying float vSide;
  void main() {
    float along = clamp(vUv.x, 0.0, 1.0);
    float body = pow(along, 2.2) * (1.0 - vSide * vSide);
    vec3 col = mix(vec3(0.28, 0.88, 1.55), vec3(1.65, 1.32, 0.58), step(0.45, vUv.y));
    col = mix(col, vec3(1.9, 1.85, 1.7), pow(along, 6.0));
    gl_FragColor = vec4(col * body * 0.95, 1.0);
    ${INSTANCE_LIGHT.fragment}
    #include <colorspace_fragment>
    #ifdef USE_FOG
      gl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  }
`;

export const zenithHeartMaterial = (): THREE.ShaderMaterial => solidMaterial(heartFragment, {});

export function zenithCitadelMaterial(): THREE.ShaderMaterial {
  const m = solidMaterial(citadelFragment, {}, citadelVertex);
  m.side = THREE.DoubleSide;
  return m;
}

export function zenithShaftMaterial(): THREE.ShaderMaterial {
  const m = solidMaterial(shaftFragment, {}, outwardVertex);
  m.side = THREE.DoubleSide;
  addLight(m);
  return m;
}

export function zenithTrafficMaterial(): THREE.ShaderMaterial {
  const m = solidMaterial(trafficFragment, {}, trafficVertex);
  m.side = THREE.DoubleSide;
  addLight(m);
  return m;
}
