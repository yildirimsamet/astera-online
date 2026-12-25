import * as THREE from 'three';

/** A picture for this scene: its own copy, so nothing else that reads the file is changed. */
export function picture(source: THREE.Texture, set: Partial<Pick<THREE.Texture, 'colorSpace' | 'wrapS' | 'wrapT' | 'flipY' | 'anisotropy'>>): THREE.Texture {
  const t = Object.assign(source.clone(), set);
  t.needsUpdate = true;
  return t;
}

/** The sky's own light in the shade: no side of anything out here is black (owner 2026-12-25: "biraz fazla karanlık"). */
const SKY_FILL = 'vec3(0.13, 0.16, 0.21)';

/**
 * What the land's painted things wear (`tools/moonbase/style.py`): their paint under the scene's light, and in the
 * picture's alpha what shines by itself (255 none, 128 whole).
 */
export function paintedMaterial(source: THREE.Texture): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map: picture(source, { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 4 }) });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float shines = (1.0 - sampledDiffuseColor.a) * 2.0;
        diffuseColor.a = 1.0;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (shines + ${SKY_FILL});`);
  };
  m.customProgramCacheKey = () => 'land-paint';
  return m;
}
