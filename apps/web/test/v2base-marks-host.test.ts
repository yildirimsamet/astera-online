import { describe, expect, it } from 'vitest';
import { marksHost } from '../src/v2base/CameraRig.js';

/**
 * Owner 2026-12-09: the name over a chosen building kept its size however far the camera pulled back. Root cause: the
 * camera wrote its mark scale on the canvas's own box, while drei's `Html` mounts the marks in the connected event box
 * round it, so they never inherited it. The scale goes where the marks live.
 */
describe('where the roof marks take their scale from', () => {
  it('is the box the marks are mounted in (drei Html: the connected event box)', () => {
    const outer = document.createElement('div');
    const inner = document.createElement('div');
    const canvas = document.createElement('canvas');
    outer.append(inner); inner.append(canvas);
    expect(marksHost(outer, canvas)).toBe(outer);
  });

  it("falls back to the canvas's box when no box is connected", () => {
    const inner = document.createElement('div');
    const canvas = document.createElement('canvas');
    inner.append(canvas);
    expect(marksHost(undefined, canvas)).toBe(inner);
    expect(marksHost({}, canvas)).toBe(inner);
  });
});
