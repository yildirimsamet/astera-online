import * as THREE from 'three';

/**
 * THE STUDIO THE PIPELINE BUILDINGS MIRROR (owner 2026-12-10: "parlak titanium, agresif"). Metal has no colour of its
 * own: it shows what it reflects. A soft grey room makes metal read as grey plastic; a dark studio with a few hard
 * light strips gives titanium its bright streaks and its dark sides, the contrast premium hard-surface art reads by.
 * Built from boxes (no download) and prefiltered once a renderer; the strips sit roughly where the base's sun is.
 */
export interface Strip {
  /** Centre, in a 20 m room around the model. */
  at: readonly [number, number, number];
  size: readonly [number, number, number];
  /** Linear brightness (1 = white paper under the sun). */
  light: number;
  warm?: boolean;
}

export const STUDIO = {
  /** The walls and ceiling: a dark sky, so metal facing it goes dark. */
  surround: 0.05,
  /** The floor: the sunlit ground. The game camera looks down at 55°, so a wall facing it mirrors the ground. */
  ground: 0.08,
  /** A band round the horizon: the bright haze a turned face catches. */
  horizon: 0.12,
  strips: [
    { at: [-3.5, 7.5, 5], size: [3, 0.3, 3], light: 3, warm: true },   // the key, toward the base's sun
    { at: [-4, 8, -4], size: [3, 0.3, 3], light: 0.8 },                // over the far side: what the tops mirror
    { at: [0, 9.5, 0], size: [8, 0.3, 0.6], light: 1.2 },                 // a long top strip: a line along a dome
    { at: [9.5, 3, -2], size: [0.3, 5, 1], light: 2 },                  // the rim on the shadow side
  ] satisfies Strip[],
} as const;

export function studioScene(): THREE.Scene {
  const scene = new THREE.Scene();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const room = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
  room.material.color.setScalar(STUDIO.surround);
  room.scale.setScalar(20);
  scene.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(19.8, 19.8), new THREE.MeshBasicMaterial());
  floor.material.color.setScalar(STUDIO.ground);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -9.9;
  scene.add(floor);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 1.6, 32, 1, true),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
  band.material.color.setScalar(STUDIO.horizon);
  band.position.y = 0.4;
  scene.add(band);
  for (const s of STUDIO.strips) {
    const glow = new THREE.MeshBasicMaterial();
    glow.color.setRGB(s.light, s.light * (s.warm ? 0.93 : 1), s.light * (s.warm ? 0.82 : 1));
    const strip = new THREE.Mesh(box, glow);
    strip.position.set(...s.at);
    strip.scale.set(...s.size);
    scene.add(strip);
  }
  return scene;
}

const studios = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** The studio, prefiltered for the renderer once. */
export function studioLight(gl: THREE.WebGLRenderer): THREE.Texture {
  const known = studios.get(gl);
  if (known) return known;
  const pmrem = new THREE.PMREMGenerator(gl);
  const texture = pmrem.fromScene(studioScene(), 0.0).texture;
  pmrem.dispose();
  studios.set(gl, texture);
  return texture;
}
