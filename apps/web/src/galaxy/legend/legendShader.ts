import * as THREE from 'three';

/** Where the galaxy's one key light stands (`GalaxyCanvas`): every legendary world is lit from there, in the shop too. */
const KEY = new THREE.Vector3(-8, 12, 9).normalize();

/** The brightness a world is drawn with (its owner's stance, live sight), carried per instance like every other world's. */
export const INSTANCE_LIGHT = {
  vertexPars: /* glsl */ `varying float vLight;`,
  vertex: /* glsl */ `
    vLight = 1.;
    #ifdef USE_INSTANCING_COLOR
      vLight = instanceColor.r;
    #endif`,
  fragmentPars: /* glsl */ `varying float vLight;`,
  fragment: /* glsl */ `gl_FragColor.rgb *= vLight;`,
} as const;

/** A solid part of a world: where it is, which way it faces and how the light and the eye stand to it. */
export const SOLID_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPlace;
  varying vec3 vNormalW;
  varying vec3 vEastW;
  varying vec3 vToEyeW;
  ${INSTANCE_LIGHT.vertexPars}
  #include <fog_pars_vertex>
  void main() {
    ${INSTANCE_LIGHT.vertex}
    vUv = uv;
    vPlace = position;
    mat4 world = modelMatrix * instanceMatrix;
    vec4 at = world * vec4(position, 1.);
    vNormalW = normalize(mat3(world) * normal);
    vEastW = mat3(world) * vec3(normal.z, 0., -normal.x);
    vToEyeW = cameraPosition - at.xyz;
    vec4 mvPosition = viewMatrix * at;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
export const SOLID_FRAGMENT_PARS = /* glsl */ `
  uniform float uTime;
  uniform vec3 uKey;
  varying vec2 vUv;
  varying vec3 vPlace;
  varying vec3 vNormalW;
  varying vec3 vEastW;
  varying vec3 vToEyeW;
  ${INSTANCE_LIGHT.fragmentPars}
  #include <fog_pars_fragment>
`;
/** Where a strike's fissures are drawn into a solid part (`addPlanetImpact`). */
export const SCAR_SLOT = '/* scars */';
export const SOLID_FRAGMENT_END = /* glsl */ `
  ${SCAR_SLOT}
  ${INSTANCE_LIGHT.fragment}
  #include <colorspace_fragment>
  #include <fog_fragment>
`;

export type LegendUniforms = Record<string, THREE.IUniform>;

/**
 * Reads every `varying` where the shape truly covers the pixel. Under multisampling a plain one is read at the pixel's middle,
 * which a sliver may miss: seen from afar the capital's ships were read far past their own ends, and shone like suns.
 */
export const insideShape = (shader: string): string => shader.replace(/\bvarying\b/g, 'centroid varying');

/** One of a legendary world's opaque materials. `toneMapped` off: the shop's filmic curve must not re-grade the galaxy's colours. */
export function solidMaterial(fragment: string, uniforms: LegendUniforms, vertexShader = SOLID_VERTEX): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uKey: { value: KEY }, ...uniforms },
    vertexShader: insideShape(vertexShader), fragmentShader: insideShape(`${SOLID_FRAGMENT_PARS}\n${fragment}`), fog: true, toneMapped: false,
  });
}

/** Light added to what is behind it. The picture's own coverage is left alone: on the shop's clear stage it stays light, not a dark patch. */
export function addLight(material: THREE.ShaderMaterial): void {
  material.transparent = true;
  material.depthWrite = false;
  material.premultipliedAlpha = true;
  material.blending = THREE.CustomBlending;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.OneFactor;
  material.blendSrcAlpha = THREE.ZeroFactor;
  material.blendDstAlpha = THREE.OneFactor;
}

/** A painted map: colour is sRGB, everything else is numbers. Wraps round the world and stops at the poles. */
export function worldMap(texture: THREE.Texture, colour = false): THREE.Texture {
  if (texture.wrapS === THREE.RepeatWrapping) return texture;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
