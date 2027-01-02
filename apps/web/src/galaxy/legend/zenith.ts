import type * as THREE from 'three';
import { SOLID_FRAGMENT_END, solidMaterial } from './legendShader.js';

/**
 * ZENITH CITADEL SHADERS (3.000 Trophies — Galaxy Legend exclusive).
 * Faceted obsidian-titanium plates with pulsing solar-gold energy seams + brushed imperial gold orbital crown.
 */

const zenithCoreFragment = /* glsl */ `
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 v = normalize(vToEyeW);
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.8);

    // Galaxy key sun + cool sapphire rim fill
    vec3 keyDir = normalize(uKey);
    vec3 rimDir = normalize(vec3(0.72, -0.35, -0.60));
    float diff = max(dot(n, keyDir), 0.0);
    vec3 h = normalize(keyDir + v);
    float spec = pow(max(dot(n, h), 0.0), 36.0);
    float rimDiff = max(dot(n, rimDir), 0.0);

    // Deep obsidian-graphite armored hull with warm gold specular glint
    vec3 obsidian = mix(vec3(0.032, 0.040, 0.072), vec3(0.11, 0.135, 0.21), diff);
    obsidian += vec3(0.10, 0.26, 0.52) * rimDiff * 0.55;
    obsidian += vec3(1.10, 0.86, 0.44) * spec * 0.82;
    obsidian += vec3(0.28, 0.56, 1.05) * fresnel * 0.42;

    // Living solar-gold energy clefts along every facet seam (uv.x -> 1)
    float pulse = 0.82 + 0.18 * sin(uTime * 1.4 - vUv.y * 5.0);
    float seam = smoothstep(0.84, 0.992, vUv.x);
    float hotCore = smoothstep(0.93, 1.0, vUv.x);
    vec3 goldSeam = mix(vec3(0.92, 0.52, 0.08), vec3(1.45, 1.16, 0.52), hotCore) * pulse;

    // Equatorial gold citadel band (square directly to keep Adreno GPUs NaN-free)
    float eqY = vUv.y * 6.5;
    float equator = exp(-(eqY * eqY));
    vec3 colour = mix(obsidian, goldSeam, seam * 0.94);
    colour += vec3(1.05, 0.76, 0.26) * equator * (0.16 + 0.34 * spec) * pulse;

    gl_FragColor = vec4(colour, 1.0);
    ${SOLID_FRAGMENT_END}
  }
`;

const zenithCrownFragment = /* glsl */ `
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 v = normalize(vToEyeW);
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.4);

    vec3 keyDir = normalize(uKey);
    vec3 fillDir = normalize(vec3(0.6, -0.4, -0.6));
    float diff = max(dot(n, keyDir), 0.0);
    float spec = pow(max(dot(n, normalize(keyDir + v)), 0.0), 28.0);
    float fill = max(dot(n, fillDir), 0.0);

    // Brushed imperial gold metal
    vec3 gold = mix(vec3(0.28, 0.16, 0.03), vec3(1.05, 0.76, 0.22), 0.28 + 0.72 * diff);
    gold += vec3(1.45, 1.25, 0.72) * spec * 0.92;
    gold += vec3(0.28, 0.52, 0.92) * fill * 0.32 + vec3(1.0, 0.74, 0.28) * fresnel * 0.36;

    // Sapphire-white beacon inlays on the 6 monolith pylon tips (uv.x > 0.52)
    float beacon = smoothstep(0.50, 0.86, vUv.x);
    float shimmer = 0.86 + 0.14 * sin(uTime * 2.6 + vPlace.x * 6.0);
    vec3 sapphire = vec3(0.22, 0.86, 1.48) * shimmer;

    vec3 colour = mix(gold, sapphire, beacon);
    gl_FragColor = vec4(colour, 1.0);
    ${SOLID_FRAGMENT_END}
  }
`;

export const zenithCoreMaterial = (): THREE.ShaderMaterial => solidMaterial(zenithCoreFragment, {});
export const zenithCrownMaterial = (): THREE.ShaderMaterial => solidMaterial(zenithCrownFragment, {});
