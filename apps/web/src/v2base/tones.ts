import * as THREE from 'three';

const TONES = new Map<string, THREE.Color>();
/** A colour by its name, read once: a crowded battle asks for the same few dozen hundreds of times a frame. Not to be changed. */
export function toneOf(color: string): Readonly<THREE.Color> {
  let tone = TONES.get(color);
  if (!tone) TONES.set(color, tone = new THREE.Color(color));
  return tone;
}
