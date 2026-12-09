import * as THREE from 'three';

/**
 * A hull's finish in the galaxy. The galaxy is a dark place (owner 2026-12-08: "gemi modelleri çok parlak"): a hull's own
 * colour is toned down by a quarter, and its roughness kept between a mirror and chalk. Only the hull's material; the
 * scene's light, and so the worlds, stay as they are.
 */
export const GALAXY_HULL_TONE = 0.74;

export function finishGalaxyHull(material: THREE.Material): void {
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  material.color.multiplyScalar(GALAXY_HULL_TONE);
  material.roughness = Math.max(0.38, Math.min(0.86, material.roughness));
}
