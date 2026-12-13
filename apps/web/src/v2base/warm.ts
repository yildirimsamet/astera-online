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

/** V-07 (review 2026-12-11, EN-19): border rocks do not need MeshPhysicalMaterial clearcoat/specular overhead. */
export function downgradePhysical(material: THREE.Material): THREE.Material {
  if (!(material instanceof THREE.MeshPhysicalMaterial)) return material;
  return new THREE.MeshStandardMaterial({
    name: material.name,
    color: material.color.clone(),
    map: material.map,
    normalMap: material.normalMap,
    normalScale: material.normalScale.clone(),
    roughness: material.roughness,
    roughnessMap: material.roughnessMap,
    metalness: material.metalness,
    metalnessMap: material.metalnessMap,
    aoMap: material.aoMap,
    aoMapIntensity: material.aoMapIntensity,
    emissive: material.emissive.clone(),
    emissiveMap: material.emissiveMap,
    emissiveIntensity: material.emissiveIntensity,
    envMapIntensity: material.envMapIntensity,
    transparent: material.transparent,
    opacity: material.opacity,
    alphaTest: material.alphaTest,
    depthWrite: material.depthWrite,
    flatShading: material.flatShading,
    vertexColors: material.vertexColors,
    side: material.side,
  });
}
