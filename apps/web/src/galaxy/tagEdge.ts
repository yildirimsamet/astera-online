import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { Vec3Tuple } from './scene.js';
import { useVisualFrame } from './visualFrame.js';

/** Air left between a tag and the edge of the screen (px). */
const AIR = 6;
const seen = new THREE.Vector3();

/**
 * A tag is seen whole or not at all (design audit 2026-12-30: "…dk" stood at the edge, its thing outside). How far it moves
 * in from the edge, in px; null while its thing is off the screen.
 */
export function tagShift(at: THREE.Vector3, camera: THREE.Camera, size: { width: number; height: number }, width: number): number | null {
  seen.copy(at).project(camera);
  if (seen.z > 1 || Math.abs(seen.x) > 1 || Math.abs(seen.y) > 1) return null;
  const x = ((seen.x + 1) / 2) * size.width;
  const most = Math.max(0, size.width / 2 - width / 2 - AIR);
  return Math.min(size.width / 2 + most, Math.max(size.width / 2 - most, x)) - x;
}

/** Keeps a tag that hangs centred on its thing at `at` to that. */
export function useTagEdge(at: Vec3Tuple, tag: RefObject<HTMLElement | null>): void {
  const read = useRef({ words: '', width: 0 });
  const place = useRef(new THREE.Vector3());
  useVisualFrame(({ camera, size }) => {
    const el = tag.current;
    if (!el) return;
    // `Html` writes the tag after our own effects, so its width is read here, once for each thing it says.
    const words = el.textContent;
    if (words !== read.current.words) read.current = { words, width: el.offsetWidth };
    const shift = tagShift(place.current.set(...at), camera, size, read.current.width);
    const visibility = shift === null ? 'hidden' : '';
    const transform = shift ? `translateX(${String(Math.round(shift))}px)` : '';
    if (el.style.visibility !== visibility) el.style.visibility = visibility;
    if (el.style.transform !== transform) el.style.transform = transform;
  });
}
