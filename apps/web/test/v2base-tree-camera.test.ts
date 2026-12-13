import { describe, expect, it } from 'vitest';
import { TREE_NODE_IDS } from '@astera/rules/base2d';
import { TREE_POSITIONS, TREE_WORLD, treeBox } from '../src/v2base/treeModel.js';
import { TREE_ZOOM, clampTreeView, initialTreeView, pannedTree, pinchedTree, worldToScreen } from '../src/v2base/treeCamera.js';

/** The room under the top bar and above the dock on a 350 x 812 phone. */
const PHONE = { width: 350, height: 680 };
/** A zoomed-in phone view centred with pan slack on both axes, used to verify finger pan and pinch gestures. */
const ZOOMED_PHONE = () => clampTreeView({ x: -80, y: -80, zoom: TREE_ZOOM.start }, PHONE);

describe('tree camera', () => {
  it('opens centred on the trunk, with the trunk near the bottom of the screen and fully in view', () => {
    const v = initialTreeView(PHONE);
    for (const id of ['ORE_YIELD', 'WIDE_STORES', 'BUILD_DRONES'] as const) {
      const p = worldToScreen(v, TREE_POSITIONS[id]);
      expect(p.x).toBeGreaterThan(20);
      expect(p.x).toBeLessThan(PHONE.width - 20);
      expect(p.y).toBeGreaterThan(PHONE.height * 0.6);
      expect(p.y).toBeLessThan(PHONE.height - 40);
    }
    expect(worldToScreen(v, TREE_POSITIONS.WIDE_STORES).x).toBeCloseTo(PHONE.width / 2, 5);
    expect(v.zoom).toBeGreaterThanOrEqual(TREE_ZOOM.min);
    expect(v.zoom).toBeLessThanOrEqual(TREE_ZOOM.max);
  });

  // T-10 (review 2026-12-11, UI-14): on a 350 px phone the opening view fits every column without clipping edge cards or badges.
  it('fits every node card and its corner badge inside a 350 px phone screen on opening', () => {
    const v = initialTreeView(PHONE);
    for (const id of [...TREE_NODE_IDS, 'BRANCH_ATTACK', 'BRANCH_DEFENCE'] as const) {
      const box = treeBox(id);
      const left = worldToScreen(v, { x: box.left, y: box.top }).x;
      const right = worldToScreen(v, { x: box.right + 6, y: box.top }).x;
      expect(left, `${id} left`).toBeGreaterThanOrEqual(0);
      expect(right, `${id} right`).toBeLessThanOrEqual(PHONE.width);
    }
    // Wide screens keep the comfortable opening zoom.
    expect(initialTreeView({ width: 1024, height: 768 }).zoom).toBe(TREE_ZOOM.start);
  });

  it('one finger pans the canvas with the finger', () => {
    const v = ZOOMED_PHONE();
    const moved = pannedTree(v, PHONE, 12, 30);
    expect(moved.x).toBeCloseTo(v.x + 12, 5);
    expect(moved.y).toBeCloseTo(v.y + 30, 5);
    expect(moved.zoom).toBe(v.zoom);
  });

  it('never lets the canvas drift away: the edges stop within a small margin of the screen', () => {
    const far = pannedTree(ZOOMED_PHONE(), PHONE, 5000, 5000);
    expect(far.x).toBeLessThanOrEqual(TREE_ZOOM.margin);
    expect(far.y).toBeLessThanOrEqual(TREE_ZOOM.margin);
    const other = pannedTree(ZOOMED_PHONE(), PHONE, -5000, -5000);
    expect(other.x + TREE_WORLD.width * other.zoom).toBeGreaterThanOrEqual(PHONE.width - TREE_ZOOM.margin);
    expect(other.y + TREE_WORLD.height * other.zoom).toBeGreaterThanOrEqual(PHONE.height - TREE_ZOOM.margin);
  });

  it('two fingers zoom about their middle: the point between them stays under them', () => {
    const v = ZOOMED_PHONE();
    const centre = { x: 175, y: 500 };
    const before = { x: (centre.x - v.x) / v.zoom, y: (centre.y - v.y) / v.zoom };
    const zoomed = pinchedTree(v, PHONE, { factor: 1.3, ...centre, dx: 0, dy: 0 });
    expect(zoomed.zoom).toBeCloseTo(v.zoom * 1.3, 5);
    const after = { x: (centre.x - zoomed.x) / zoomed.zoom, y: (centre.y - zoomed.y) / zoomed.zoom };
    expect(after.x).toBeCloseTo(before.x, 3);
    expect(after.y).toBeCloseTo(before.y, 3);
  });

  it('a pinch whose middle moves also pans', () => {
    const v = ZOOMED_PHONE();
    const moved = pinchedTree(v, PHONE, { factor: 1, x: 175, y: 500, dx: 10, dy: 20 });
    expect(moved.x).toBeCloseTo(v.x + 10, 5);
    expect(moved.y).toBeCloseTo(v.y + 20, 5);
  });

  it('bounds the zoom: never past the closest or the widest view', () => {
    const v = initialTreeView(PHONE);
    expect(pinchedTree(v, PHONE, { factor: 50, x: 175, y: 400, dx: 0, dy: 0 }).zoom).toBe(TREE_ZOOM.max);
    expect(pinchedTree(v, PHONE, { factor: 0.001, x: 175, y: 400, dx: 0, dy: 0 }).zoom).toBe(TREE_ZOOM.min);
  });

  it('at the widest view the whole canvas width fits the phone within a few pixels, and centres when smaller than the screen', () => {
    expect(TREE_WORLD.width * TREE_ZOOM.min).toBeLessThanOrEqual(PHONE.width + 2 * TREE_ZOOM.margin);
    const wide = clampTreeView({ x: -999, y: 0, zoom: TREE_ZOOM.min }, { width: 1600, height: 812 });
    expect(wide.x).toBeCloseTo((1600 - TREE_WORLD.width * TREE_ZOOM.min) / 2, 5);
  });
});
