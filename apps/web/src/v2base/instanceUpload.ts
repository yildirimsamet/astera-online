import type * as THREE from 'three';

/**
 * Sends the GPU only the first `count` slots of an instance buffer this frame (optimisation 2026-12-18): a fight's
 * hulls hold 420 slots each but draw a few dozen. No slots, no upload: three sends the whole buffer when a changed
 * attribute has no range, so an empty draw leaves it alone.
 */
export function uploadFirst(attribute: THREE.BufferAttribute, count: number): void {
  const slots = Math.min(count, attribute.count);
  if (slots <= 0) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, slots * attribute.itemSize);
  attribute.needsUpdate = true;
}
