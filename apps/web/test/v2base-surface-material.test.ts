import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { injectSurface, isSurface, layerData, readSurfaceMeta, surfaceMaterial, SURF_UV_SPAN } from '../src/v2base/surfaceMaterial.js';

/**
 * Owner 2026-12-10, the shared-surface pipeline: every new building model carries what each face is made of on its
 * corners (`_surf` tint × ao + layer, `_mat` metal/roughness/light/worn edge, `uv` by the metre), and the game
 * draws them all with one material over two shared texture arrays (assets/pipeline/astera_pipe/surfaces.py).
 */
const META = { size: 2, layers: ['flat', 'brushed'], shade: { edgeLight: 0.55, edgeMix: 0.6, roughDetail: 0.25, roughEdge: 0.15 } };

describe('the shared surface material', () => {
  it('knows a pipeline model by its one material', () => {
    expect(isSurface('surface')).toBe(true);
    expect(isSurface('bld_metal')).toBe(false);
  });

  it('reads the layer list the pipeline wrote and refuses a broken one', () => {
    expect(readSurfaceMeta(META)).toEqual(META);
    expect(() => readSurfaceMeta({ ...META, size: 'big' })).toThrow();
    expect(() => readSurfaceMeta({ ...META, layers: [] })).toThrow();
  });

  it('keeps one channel of detail and two of normal from the stacked picture', () => {
    // 2 layers of 2 × 2 px, RGBA, top to bottom: pixel k has R = k, G = 100 + k.
    const rgba = new Uint8ClampedArray(2 * 2 * 2 * 4);
    for (let k = 0; k < 8; k++) rgba.set([k, 100 + k, 200, 255], k * 4);
    expect([...layerData(rgba, 2, 2, 1)]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect([...layerData(rgba, 2, 2, 2)].slice(0, 6)).toEqual([0, 100, 1, 101, 2, 102]);
    expect(() => layerData(rgba, 3, 2, 1)).toThrow();
  });

  it("draws each face from its corners: tint, layer, metal, roughness, light, wear, ao and edge", () => {
    const uniforms: Record<string, THREE.IUniform> = {};
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms };
    const detail = new THREE.DataArrayTexture(new Uint8Array(8), 2, 2, 2);
    const normal = new THREE.DataArrayTexture(new Uint8Array(16), 2, 2, 2);
    injectSurface(shader, detail, normal, META.shade);
    for (const a of ['attribute vec4 _surf;', 'attribute vec4 _mat;']) {
      expect(shader.vertexShader).toContain(a);
    }
    expect(shader.vertexShader).not.toContain('_shade');
    expect(shader.vertexShader).toContain('vSurf = vec4( _surf.rgb * _surf.rgb, floor( _surf.a * 255.0 + 0.5 ) );');
    expect(shader.vertexShader).toContain(`vTile = uv * ${String(SURF_UV_SPAN)}.0;`);
    for (const chunk of ['map_fragment', 'roughnessmap_fragment', 'metalnessmap_fragment', 'normal_fragment_maps', 'emissivemap_fragment']) {
      expect(shader.fragmentShader).not.toContain(`#include <${chunk}>`);
    }
    expect(shader.fragmentShader).toContain('texture( surfDetail, vec3( vTile');
    // A ruin's lights still go out with its tone (the building's instance colour).
    expect(shader.fragmentShader).toContain('smoothstep(0.4, 0.9, vColor.r)');
    expect(shader.uniforms.surfDetail?.value).toBe(detail);
    expect(shader.uniforms.surfNormal?.value).toBe(normal);
    expect(shader.uniforms.surfShade?.value).toEqual(new THREE.Vector4(0.55, 0.6, 0.25, 0.15));
    expect(shader.vertexShader).toMatch(/#ifdef SURF_BAKE\s+attribute vec2 uv1;/);
    expect(shader.uniforms.surfBake).toBeUndefined();
  });

  it("reads a building's own bake (relief in red/green, depth in blue, on the second uv) where it has one", () => {
    const uniforms: Record<string, THREE.IUniform> = {};
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms };
    const detail = new THREE.DataArrayTexture(new Uint8Array(8), 2, 2, 2);
    const normal = new THREE.DataArrayTexture(new Uint8Array(16), 2, 2, 2);
    const bake = new THREE.Texture();
    injectSurface(shader, detail, normal, META.shade, bake);
    expect(shader.vertexShader).toContain('vBake = uv1;');
    expect(shader.fragmentShader).toContain('texture2D( surfBake, vBake )');
    expect(uniforms.surfBake?.value).toBe(bake);
  });

  it('a baked building gets its own program; an unbaked one shares the plain one', () => {
    const detail = new THREE.DataArrayTexture(new Uint8Array(8), 2, 2, 2);
    const normal = new THREE.DataArrayTexture(new Uint8Array(16), 2, 2, 2);
    const plain = surfaceMaterial(detail, normal, META, null, 1);
    const baked = surfaceMaterial(detail, normal, META, null, 1, new THREE.Texture());
    expect(plain.defines?.SURF_BAKE).toBeUndefined();
    expect(baked.defines).toMatchObject({ SURF_BAKE: '' });
    expect(baked.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
  });
});
