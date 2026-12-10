import { describe, expect, it } from 'vitest';
import { layoutOf, starterBase, type LayoutItem } from '@astera/rules/base2d';
import { sampleKm5Base } from '@astera/rules/siege2d';
import { groupByNode, itemAt, reachOf, sceneItems, tileCentre, nearestTile, worldToTile } from '../src/v2base/baseView.js';

/**
 * v2 STEP 4.2 (notebook §10.7). The 3D base: field tile (x, y) maps to world (x, z) with the
 * field's centre at the origin, one tile one unit. Each thing becomes a scene item wearing its
 * kit node; walls turn along the line they make; a tap on the ground finds the thing under it.
 */
describe('v2 base view', () => {
  it('puts a footprint centre in world units, field centre at the origin, and reads a ground point back to its tile', () => {
    expect(tileCentre(19, 19, 4)).toEqual({ wx: 0, wz: 0 });
    expect(tileCentre(0, 0, 1)).toEqual({ wx: -20.5, wz: -20.5 });
    expect(worldToTile(0.2, -0.3)).toEqual({ tx: 21, ty: 20 });
    expect(worldToTile(-20.9, 20.9)).toEqual({ tx: 0, ty: 41 });
    expect(worldToTile(-21.1, 0)).toBeNull();
    expect(worldToTile(0, 21)).toBeNull();
  });

  it('turns the starter base into items wearing their kit nodes, centred on their tiles', () => {
    const items = sceneItems(layoutOf(starterBase(0)));
    const cc = items.find((i) => i.id === 'cc');
    expect(cc).toMatchObject({ node: 'COMMAND_CENTER', wx: 0, wz: 0, w: 4, h: 4, level: 1, yaw: 0 });
    const debris = items.filter((i) => i.kind === 'OBSTACLE');
    expect(debris.length).toBe(8);
    for (const d of debris) expect(d.node).toMatch(/^OB_/);
  });

  it('gives a higher Bastion its heavier gun', () => {
    const at = (level: number) => sceneItems([{ id: 'b', kind: 'BUILDING', type: 'BASTION', level, x: 10, y: 10 }])[0]?.node;
    expect([at(0), at(3), at(4), at(9), at(10)]).toEqual(['BASTION_1', 'BASTION_1', 'BASTION_4', 'BASTION_7', 'BASTION_10']);
  });

  it('runs a wall along its line: east–west unturned, north–south a quarter turn, a lone post unturned', () => {
    const wall = (id: string, x: number, y: number): LayoutItem => ({ id, kind: 'WALL', type: 'ENERGY_WALL', level: 1, x, y });
    const items = sceneItems([wall('a', 5, 5), wall('b', 6, 5), wall('c', 10, 10), wall('d', 10, 11), wall('e', 20, 20)]);
    const yaw = (id: string) => items.find((i) => i.id === id)?.yaw;
    expect(yaw('a')).toBe(0);
    expect(yaw('b')).toBe(0);
    expect(yaw('c')).toBeCloseTo(Math.PI / 2);
    expect(yaw('d')).toBeCloseTo(Math.PI / 2);
    expect(yaw('e')).toBe(0);
  });

  it('an unknown debris kind from the wire still shows as debris', () => {
    const [item] = sceneItems([{ id: 'o', kind: 'OBSTACLE', type: 'SOMETHING_NEW', level: 0, x: 4, y: 4, size: 2 }]);
    expect(item?.node).toBe('OB_DEBRIS');
  });

  it('groups items by node for one instanced draw each', () => {
    const groups = groupByNode(sceneItems(sampleKm5Base()));
    expect(groups.get('ENERGY_WALL')?.length).toBe(44);
    expect(groups.get('ALLOY_REFINERY')?.length).toBe(5);
    expect(groups.get('BASTION_4')?.length).toBe(3);
  });

  it('finds the thing under a tapped tile by its whole footprint, and nothing on bare ground', () => {
    const items = sceneItems(sampleKm5Base());
    expect(itemAt(items, 19, 19)?.id).toBe('cc');
    expect(itemAt(items, 22, 22)?.id).toBe('cc');
    expect(itemAt(items, 23, 23)?.id).toBe('cs2');
    expect(itemAt(items, 1, 1)).toBeNull();
  });
});

// Owner 2026-12-11, "Dikdörtgen yerleşim … istiyorum": a rectangle covers its own sides, turned or not.
describe('v2 rectangular buildings in the scene', () => {
  const hangar = (turned: boolean): LayoutItem => ({ id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', x: 10, y: 20, level: 1, ...(turned ? { turned: true as const } : {}) });

  it('stands a 4 × 3 hangar long along x, and turned a quarter long along z, centred on its own tiles', () => {
    const [flat] = sceneItems([hangar(false)]);
    expect(flat).toMatchObject({ w: 4, h: 3, span: 4, yaw: 0, ...tileCentre(10, 20, 4, 3) });
    const [turned] = sceneItems([hangar(true)]);
    expect(turned).toMatchObject({ w: 3, h: 4, span: 4, yaw: Math.PI / 2, ...tileCentre(10, 20, 3, 4) });
  });

  it('finds a turned hangar by its own tiles only', () => {
    const items = sceneItems([hangar(true)]);
    expect(itemAt(items, 12, 23)?.id).toBe('fh');
    expect(itemAt(items, 13, 20)).toBeNull();
  });
});

describe('v2 defense reach', () => {
  it('reads how far a defense shoots, in tiles from its centre, as the siege measures it', () => {
    expect(reachOf('BASTION')).toEqual({ max: 9, min: 0 });
    expect(reachOf('MORTAR')).toEqual({ max: 11, min: 4 });
    expect(reachOf('ARC_PYLON')).toEqual({ max: 7, min: 0 });
    expect(reachOf('ALLOY_STORAGE')).toBeNull();
    expect(reachOf('PLASMA_MINE')).toBeNull();
  });
});


describe('v2 base view: a tap past the field', () => {
  it('lands on the nearest tile of its edge', () => {
    expect(nearestTile(0.2, 0.2)).toEqual({ tx: 21, ty: 21 });
    expect(nearestTile(40, -40)).toEqual({ tx: 41, ty: 0 });
    expect(nearestTile(-21.5, 3.2)).toEqual({ tx: 0, ty: 24 });
  });
});
