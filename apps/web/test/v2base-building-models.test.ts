import { describe, expect, it } from 'vitest';
import { ASTERA_BUILDINGS, COC_BUILDINGS, COC_TRAPS, footprintOf, type BaseItemType } from '@astera/rules/base2d';
import { tileCentre, type SceneItem } from '../src/v2base/baseView.js';
import { BUILDING_MODELS } from '../src/v2base/buildingModels.generated.js';
import { clipOf, modelOf, modelShown } from '../src/v2base/buildingModels.js';
import { backOf, ISO } from '../src/v2base/cameraView.js';
import { chimneysOf, pickItem, roofOf } from '../src/v2base/spriteModel.js';

/**
 * THE BASE IN 3D (savaş kalbi §12 Z2; owner 2026-12-08: "üs 3 boyutlu, ekranı döndürebilmeliyim"): every building and
 * trap stands as the model agy made for it; only the walls keep their own line (WallField), the building site its scaffold.
 */
const item = (type: string, kind: SceneItem['kind'] = 'BUILDING', extra: Partial<SceneItem> = {}): SceneItem => ({
  id: `${type}-1`, kind, type, node: '', level: 1, x: 10, y: 10, size: 3, wx: 0, wz: 0, yaw: 0, ...extra,
});
const BUILDINGS = [...Object.keys(COC_BUILDINGS), ...Object.keys(ASTERA_BUILDINGS)].filter((t) => t !== 'ENERGY_WALL') as BaseItemType[];
const TRAPS = Object.keys(COC_TRAPS) as BaseItemType[];

describe('v2 base models', () => {
  it('every building and every trap has its model', () => {
    for (const type of [...BUILDINGS, ...TRAPS]) expect(modelOf(type), type).not.toBeNull();
  });

  it('each model fills its footprint, a margin short of the tile edges (1 tile = 1 m)', () => {
    for (const type of BUILDINGS) {
      const model = modelOf(type)!;
      expect(Math.abs(model.half - (footprintOf(type) / 2 - 0.11)), type).toBeLessThan(0.16);
    }
  });

  it('a model at rest is drawn at its file, small on the wire', () => {
    expect(modelOf('BASTION')?.url).toBe('/assets/v2base/buildings/bastion.glb');
    expect(modelOf('NOT_A_TYPE')).toBeNull();
    expect(Object.keys(BUILDING_MODELS).length).toBeGreaterThanOrEqual(BUILDINGS.length + TRAPS.length);
  });

  it('a building or trap is shown as its model; a wall, debris and a building site are not', () => {
    expect(modelShown(item('BASTION'))).toBe(true);
    expect(modelShown(item('PLASMA_MINE', 'TRAP'))).toBe(true);
    expect(modelShown(item('ENERGY_WALL', 'WALL'))).toBe(false);
    expect(modelShown(item('ROCK', 'OBSTACLE'))).toBe(false);
    expect(modelShown(item('BASTION'), { site: 'FRAME' })).toBe(false);
    expect(modelShown(item('BASTION'), { site: 'START' })).toBe(false);
  });

  it('its marks stand on its own roof', () => {
    const cc = item('COMMAND_CENTER', 'BUILDING', { size: 4 });
    expect(roofOf(cc)).toBeCloseTo(BUILDING_MODELS.COMMAND_CENTER.top + 0.3, 5);
    // A hidden pylon stands under the ground: its mark sits low, at the ground.
    expect(roofOf(item('ARC_PYLON', 'BUILDING', { size: 2 }))).toBeLessThan(1);
  });

  it('plays its work loop while it works, else its idle loop, else stands still', () => {
    expect(clipOf('ALLOY_REFINERY', true)).toBe('work');
    expect(clipOf('ALLOY_REFINERY', false)).toBeNull();
    expect(clipOf('BASTION', false)).toBe('idle');
    expect(clipOf('ALLOY_STORAGE', false)).toBe('idle');
    expect(clipOf('ENERGY_WALL', false)).toBeNull();
  });
});

describe('v2 base models: picked by the model, not by a painting', () => {
  const never = () => 0;
  it('a tap on a tall model\'s roof picks it, though the ground point under the tap lies behind it', () => {
    const cc = { ...item('COMMAND_CENTER', 'BUILDING', { size: 4, x: 20, y: 20 }), ...tileCentre(20, 20, 4) };
    // Seen from the isometric camera, the roof's top stands over a ground point up-screen of the footprint.
    const back = backOf(ISO);
    const s = BUILDING_MODELS.COMMAND_CENTER.top * 0.8 / back.y;
    expect(pickItem([cc], cc.wx - back.x * s, cc.wz - back.z * s, never)?.id).toBe(cc.id);
    // Well clear of it: nothing.
    expect(pickItem([cc], cc.wx - back.x * s * 3, cc.wz - back.z * s * 3, never)).toBeNull();
  });

  it('of two in line, the nearer to the eye is picked', () => {
    const back = backOf(ISO);
    const far = { ...item('COMMAND_CENTER', 'BUILDING', { size: 4, id: 'far' }), wx: 0, wz: 0 };
    const near = { ...item('BASTION', 'BUILDING', { id: 'near' }), wx: back.x * 4 / Math.hypot(back.x, back.z), wz: back.z * 4 / Math.hypot(back.x, back.z) };
    expect(pickItem([far, near], near.wx, near.wz, never)?.id).toBe('near');
  });

  it('works the same from any side the camera is turned to', () => {
    const cc = { ...item('COMMAND_CENTER', 'BUILDING', { size: 4 }), wx: 0, wz: 0 };
    for (const yaw of [0, 1, 2.5, -2]) {
      const back = backOf({ ...ISO, yaw });
      const s = BUILDING_MODELS.COMMAND_CENTER.top * 0.8 / back.y;
      expect(pickItem([cc], -back.x * s, -back.z * s, never, back)?.id).toBe(cc.id);
    }
  });

  it('a model has none of the painting\'s chimneys', () => {
    expect(chimneysOf(item('ALLOY_REFINERY'))).toEqual([]);
  });
});
