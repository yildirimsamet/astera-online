import * as THREE from 'three';

const isTexture = (v: unknown): v is THREE.Texture => v instanceof THREE.Texture;

/** Every picture the scene's materials are drawn with, each once, its image loaded. */
export function texturesOf(scene: THREE.Object3D): THREE.Texture[] {
  const out = new Set<THREE.Texture>();
  const add = (v: unknown): void => { if (isTexture(v) && v.image && !v.isRenderTargetTexture) out.add(v); };
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Points)) return;
    const held: unknown = o.material;
    for (const m of Array.isArray(held) ? held : [held]) {
      if (!(m instanceof THREE.Material)) continue;
      for (const v of Object.values(m)) add(v);
      if (m instanceof THREE.ShaderMaterial) for (const u of Object.values(m.uniforms)) add(u.value);
    }
  });
  return [...out];
}
