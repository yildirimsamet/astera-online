import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SceneItem } from '../src/v2base/baseView.js';
import { CONSTRUCTION_SITE_MODELS } from '../src/v2base/buildingModels.generated.js';
import { modelKey, modelOf, modelShown, siteScaleOf } from '../src/v2base/buildingModels.js';
import { buildingRim, inkOf } from '../src/v2base/buildingOutline.js';
import { roofOf } from '../src/v2base/spriteModel.js';

const item = (type: string, w = 3, h = 3): SceneItem => ({
  id: `${type}-site`,
  kind: 'BUILDING',
  type,
  node: '',
  level: 0,
  x: 10,
  y: 10,
  w,
  h,
  span: Math.max(w, h),
  wx: 0,
  wz: 0,
  yaw: 0,
});

describe('v2 base 3D construction site models', () => {
  it('ships compressed GLBs for both START and FRAME construction stages', () => {
    const dir = join(process.cwd(), 'public/assets/v2base/buildings');
    expect(existsSync(join(dir, `${CONSTRUCTION_SITE_MODELS.START.file}.glb`))).toBe(true);
    expect(existsSync(join(dir, `${CONSTRUCTION_SITE_MODELS.FRAME.file}.glb`))).toBe(true);
    expect(CONSTRUCTION_SITE_MODELS.START.half).toBe(1.4);
    expect(CONSTRUCTION_SITE_MODELS.FRAME.half).toBe(1.4);
  });

  it('renders both construction stages as 3D models with dedicated instancing buckets and rims', () => {
    const bastion = item('BASTION', 3, 3);
    expect(modelShown(bastion, { site: 'START' })).toBe(true);
    expect(modelShown(bastion, { site: 'FRAME' })).toBe(true);
    expect(modelOf('BASTION', 0, 'START')?.url).toBe('/assets/v2base/buildings/construction_start.glb');
    expect(modelOf('FLEET_HANGAR', 0, 'FRAME')?.url).toBe('/assets/v2base/buildings/construction_frame.glb');
    expect(modelKey('BASTION', 0, 'START')).toBe('__SITE_START');
    expect(modelKey('FLEET_HANGAR', 0, 'FRAME')).toBe('__SITE_FRAME');
    expect(inkOf('BASTION', 0, 'START')).toBe(CONSTRUCTION_SITE_MODELS.START.ink);
    expect(buildingRim('BASTION', 0, 'FRAME')).not.toBeNull();
  });

  it('scales the 3×3 site pad cleanly to every building footprint and lifts roof marks above it', () => {
    expect(siteScaleOf(item('BASTION', 3, 3))).toEqual({ sx: 1, sy: 1, sz: 1 });
    const dock = siteScaleOf(item('BUILDER_DOCK', 2, 2));
    expect(dock.sx).toBeCloseTo(1.8 / 2.8, 5);
    expect(dock.sz).toBeCloseTo(1.8 / 2.8, 5);
    expect(dock.sy).toBeCloseTo(1.8 / 2.8, 5);

    const hangar = siteScaleOf(item('FLEET_HANGAR', 4, 3));
    expect(hangar.sx).toBeCloseTo(3.8 / 2.8, 5);
    expect(hangar.sz).toBeCloseTo(1, 5);
    expect(hangar.sy).toBeCloseTo(1, 5);

    const bastion = item('BASTION', 3, 3);
    expect(roofOf(bastion, { site: 'START' })).toBeCloseTo(CONSTRUCTION_SITE_MODELS.START.top + 0.3, 5);
    expect(roofOf(bastion, { site: 'FRAME' })).toBeCloseTo(CONSTRUCTION_SITE_MODELS.FRAME.top + 0.3, 5);
  });
});
