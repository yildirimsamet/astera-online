import * as THREE from 'three';
import { z } from 'zod';

/**
 * THE SHARED SURFACE (owner 2026-12-10, the building pipeline: assets/pipeline, docs/asset-pipeline.md). A pipeline model
 * has one material named `surface` and no image: each corner says what its face is made of: `_surf` (linear tint × baked
 * ambient occlusion, surface layer), `_mat` (metallic, roughness, light, worn bevel edge) and `uv` (the surface laid by
 * the metre). Every such building draws with this one material over two texture arrays shared by all of them:
 * detail (light and dark, ×0.5) and normal (relief). The sum matches Blender's review material (astera_pipe/shading.py),
 * so a pipeline render and the Asset Lab tell the same story.
 */
export const SURFACE = 'surface';
export const SURFACE_URL = '/assets/v2base/surfaces/';

export const isSurface = (materialName: string): boolean => materialName === SURFACE;
/**
 * How the shipped corners are packed (tools/v2-buildings.mjs): `_surf` in bytes, its tint as √ (dark metal keeps its
 * steps) and its layer index over 255; the metre uv in shorts over this many metres-of-surface either way.
 */
export const SURF_UV_SPAN = 64;

const Shade = z.object({ edgeLight: z.number(), edgeMix: z.number(), roughDetail: z.number(), roughEdge: z.number() });
const Meta = z.object({ size: z.number().int().positive(), layers: z.array(z.string()).min(1), shade: Shade });
export type SurfaceMeta = z.infer<typeof Meta>;
export type SurfaceShade = z.infer<typeof Shade>;

/** surfaces.json, as the pipeline wrote it. */
export const readSurfaceMeta = (raw: unknown): SurfaceMeta => Meta.parse(raw);

/** The stacked picture as a texture array's image: its layers sliced top to bottom. */
interface Stacked { data: HTMLImageElement; width: number; height: number; depth: number }

/**
 * A texture array laid from one picture as WebGL 2 uploads it: three tells an array texture by `isDataArrayTexture` and
 * hands its `image.data` to `texSubImage3D`, which takes a picture as well as bytes and slices it into the layers,
 * keeping the channels the format names. Optimisation 2026-12-18: no 2D canvas read back and copy (`getImageData`),
 * ~0.5 s of a battle opening at 4× CPU.
 */
export class PictureArrayTexture extends THREE.Texture<Stacked> {
  readonly isDataArrayTexture = true;
  wrapR: THREE.Wrapping = THREE.ClampToEdgeWrapping;
  // Unflipped, as a data array is: flipped, the stack would come out with its layers in reverse.
  override flipY = false;
  readonly layerUpdates = new Set<number>();
}

/** The stacked picture (layer 0 on top) as one texture array: R alone (detail) or R and G (normal). */
export function arrayTexture(image: HTMLImageElement, meta: SurfaceMeta, channels: 1 | 2): PictureArrayTexture {
  const { size, layers } = meta;
  if (image.width !== size || image.height !== size * layers.length) {
    throw new Error(`surfaces: ${String(image.width)} × ${String(image.height)} px, expected ${String(size)} × ${String(size * layers.length)}`);
  }
  return layered(new PictureArrayTexture({ data: image, width: size, height: size, depth: layers.length }), channels);
}

/** Square layers of one (detail) or two (normal) channels as the surface material samples them. */
export function layerTexture(data: Uint8Array, size: number, layers: number, channels: 1 | 2): THREE.DataArrayTexture {
  return layered(new THREE.DataArrayTexture(data, size, size, layers), channels);
}

/** How the surface material samples its layers. */
function layered<T extends THREE.Texture>(texture: T, channels: 1 | 2): T {
  texture.format = channels === 1 ? THREE.RedFormat : THREE.RGFormat;
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX_PARS = /* glsl */ `
attribute vec4 _surf;
attribute vec4 _mat;
varying vec4 vSurf;
varying vec4 vMat;
varying vec2 vTile;
#ifdef SURF_BAKE
attribute vec2 uv1;
varying vec2 vBake;
#endif`;

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2DArray surfDetail;
uniform sampler2DArray surfNormal;
uniform vec4 surfShade; // edgeLight, edgeMix, roughDetail, roughEdge
varying vec4 vSurf;
varying vec4 vMat;
varying vec2 vTile;
#ifdef SURF_BAKE
uniform sampler2D surfBake;
varying vec2 vBake;
#endif
// A relief on a face without stored tangents: the frame from the screen-space change of position and uv. glTF stores
// uv with v flipped from Blender's, where the reliefs were made, so green turns over (three's GLTFLoader does the same).
vec3 surfPerturb( vec3 n, vec3 eye, vec2 st, vec3 relief ) {
  vec3 q0 = dFdx( eye ); vec3 q1 = dFdy( eye );
  vec2 st0 = dFdx( st ); vec2 st1 = dFdy( st );
  vec3 q1perp = cross( q1, n ); vec3 q0perp = cross( n, q0 );
  vec3 T = q1perp * st0.x + q0perp * st1.x;
  vec3 B = q1perp * st0.y + q0perp * st1.y;
  float det = max( dot( T, T ), dot( B, B ) );
  float scale = det == 0.0 ? 0.0 : inversesqrt( det );
  return normalize( T * ( relief.x * scale ) - B * ( relief.y * scale ) + n * relief.z );
}`;

const ALBEDO = /* glsl */ `
float surfLayer = floor( vSurf.w + 0.5 );
float surfD2 = texture( surfDetail, vec3( vTile, surfLayer ) ).r * 2.0;
float surfWorn = vMat.w;
#ifdef SURF_BAKE
vec3 surfBaked = texture2D( surfBake, vBake ).rgb;
#endif
diffuseColor.rgb = mix( vSurf.rgb * surfD2, vec3( surfShade.x ), surfWorn * surfShade.y );
#ifdef SURF_BAKE
// The bake's blue is the building's depth: crevices and the feet of walls darker, never black.
if ( vMat.z <= 0.0 ) diffuseColor.rgb *= surfBaked.b;
#endif`;

const ROUGHNESS = /* glsl */ `
float roughnessFactor = clamp( vMat.y + ( 1.0 - surfD2 ) * surfShade.z - surfWorn * surfShade.w, 0.04, 1.0 );`;

const METALNESS = /* glsl */ `
float metalnessFactor = vMat.x;`;

const NORMAL = /* glsl */ `
vec2 surfXY = texture( surfNormal, vec3( vTile, surfLayer ) ).rg * 2.0 - 1.0;
#ifdef SURF_BAKE
// The building's own relief first (bolts, plate edges, grilles from its detail parts), then the surface's on top.
vec2 bakeXY = surfBaked.rg * 2.0 - 1.0;
normal = surfPerturb( normal, - vViewPosition, vBake, vec3( bakeXY, sqrt( max( 0.0, 1.0 - dot( bakeXY, bakeXY ) ) ) ) );
#endif
normal = surfPerturb( normal, - vViewPosition, vTile, vec3( surfXY, sqrt( max( 0.0, 1.0 - dot( surfXY, surfXY ) ) ) ) );`;

const EMISSIVE = /* glsl */ `
totalEmissiveRadiance = vSurf.rgb * vMat.z;
// A ruin's lights are out: the light follows the building's tone, gone below a third.
#ifdef USE_INSTANCING_COLOR
totalEmissiveRadiance *= smoothstep(0.4, 0.9, vColor.r);
#endif`;

interface Shader { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }

function swap(source: string, chunk: string, by: string): string {
  const include = `#include <${chunk}>`;
  if (!source.includes(include)) throw new Error(`surfaces: three.js has no ${chunk} to replace`);
  return source.replace(include, by);
}

/** Teaches three's standard material to read a face from its corners, the shared arrays and the building's bake. */
export function injectSurface(shader: Shader, detail: THREE.Texture, normal: THREE.Texture, shade: SurfaceShade,
  bake: THREE.Texture | null = null): void {
  if (bake) shader.uniforms.surfBake = { value: bake };
  shader.uniforms.surfDetail = { value: detail };
  shader.uniforms.surfNormal = { value: normal };
  shader.uniforms.surfShade = { value: new THREE.Vector4(shade.edgeLight, shade.edgeMix, shade.roughDetail, shade.roughEdge) };
  let v = swap(shader.vertexShader, 'common', `#include <common>${VERTEX_PARS}`);
  v = swap(v, 'uv_vertex', `#include <uv_vertex>\nvSurf = vec4( _surf.rgb * _surf.rgb, floor( _surf.a * 255.0 + 0.5 ) );\nvMat = _mat;\nvTile = uv * ${String(SURF_UV_SPAN)}.0;\n#ifdef SURF_BAKE\nvBake = uv1;\n#endif`);
  shader.vertexShader = v;
  let f = swap(shader.fragmentShader, 'common', `#include <common>${FRAGMENT_PARS}`);
  f = swap(f, 'map_fragment', ALBEDO);
  f = swap(f, 'roughnessmap_fragment', ROUGHNESS);
  f = swap(f, 'metalnessmap_fragment', METALNESS);
  f = swap(f, 'normal_fragment_maps', NORMAL);
  f = swap(f, 'emissivemap_fragment', EMISSIVE);
  shader.fragmentShader = f;
}

/**
 * The material the pipeline buildings draw with: one program for all of them, a second for those with a bake (each
 * baked building its own material over that program, differing only in its bake texture).
 */
export function surfaceMaterial(detail: THREE.Texture, normal: THREE.Texture, meta: SurfaceMeta,
  env: THREE.Texture | null, reflection: number, bake: THREE.Texture | null = null): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: SURFACE, envMap: env, envMapIntensity: reflection });
  if (bake) m.defines = { SURF_BAKE: '' };
  m.onBeforeCompile = (shader) => { injectSurface(shader, detail, normal, meta.shade, bake); };
  m.customProgramCacheKey = () => (bake ? `${SURFACE}+bake` : SURFACE);
  return m;
}
