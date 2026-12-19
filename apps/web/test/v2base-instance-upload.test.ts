import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { uploadFirst } from '../src/v2base/instanceUpload.js';

/**
 * Optimisation 2026-12-18 (docs/v2-optimizasyon-plani-2026-12-15.md): a frame sends the GPU only the slots it draws.
 * Measured before: every hull mesh sent all 420 slots each frame, ~1.7 MB a frame in a KM 5 fight.
 */
const slots = (count: number, itemSize: number) => new THREE.InstancedBufferAttribute(new Float32Array(count * itemSize), itemSize);

describe('an instance buffer sends only the slots in use', () => {
  it('marks only the first `count` slots for upload', () => {
    const matrices = slots(420, 16);
    const version = matrices.version;
    uploadFirst(matrices, 20);
    expect(matrices.version).toBe(version + 1);
    expect(matrices.updateRanges).toEqual([{ start: 0, count: 20 * 16 }]);
  });

  it('replaces an earlier range rather than adding to it', () => {
    const colours = slots(420, 3);
    uploadFirst(colours, 300);
    uploadFirst(colours, 5);
    expect(colours.updateRanges).toEqual([{ start: 0, count: 15 }]);
  });

  it('sends nothing for no slots (an empty range list would send all of them)', () => {
    const matrices = slots(420, 16);
    const version = matrices.version;
    uploadFirst(matrices, 0);
    expect(matrices.version).toBe(version);
    expect(matrices.updateRanges).toEqual([]);
  });

  it('never reaches past the buffer', () => {
    const matrices = slots(4, 16);
    uploadFirst(matrices, 9);
    expect(matrices.updateRanges).toEqual([{ start: 0, count: 4 * 16 }]);
  });
});
