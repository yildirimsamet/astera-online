import { describe, expect, it } from 'vitest';
import { ASTERA_BUILDINGS, COC_BUILDINGS, COC_TRAPS, OBSTACLES, spanOf, type BaseItemType } from '@astera/rules/base2d';
import { tileCentre, type SceneItem } from '../src/v2base/baseView.js';
import { BUILDING_MODELS } from '../src/v2base/buildingModels.generated.js';
import { clipOf, idleLook, modelOf, modelShown, modelTurn } from '../src/v2base/buildingModels.js';
import { backOf, ISO } from '../src/v2base/cameraView.js';
import { chimneysOf, pickItem, roofOf } from '../src/v2base/spriteModel.js';

/**
 * THE BASE IN 3D (savaş kalbi §12 Z2; owner 2026-12-08: "üs 3 boyutlu, ekranı döndürebilmeliyim"): every building and
 * trap stands as the model agy made for it; only the walls keep their own line (WallField), the building site its scaffold.
 */
const item = (type: string, kind: SceneItem['kind'] = 'BUILDING', extra: Partial<SceneItem> = {}): SceneItem => ({
  id: `${type}-1`, kind, type, node: '', level: 1, x: 10, y: 10, w: 3, h: 3, span: 3, wx: 0, wz: 0, yaw: 0, ...extra,
});
const BUILDINGS = [...Object.keys(COC_BUILDINGS), ...Object.keys(ASTERA_BUILDINGS)].filter((t) => t !== 'ENERGY_WALL') as BaseItemType[];
const TRAPS = Object.keys(COC_TRAPS) as BaseItemType[];

describe('v2 base models', () => {
  // Owner 2026-12-11: a turned rectangle's model turns with it; a wall's line turn stays with its kit post (BaseScene).
  it('turns a turned rectangle’s model a quarter, and nothing else', () => {
    expect(modelTurn(item('FLEET_HANGAR', 'BUILDING', { yaw: Math.PI / 2 }))).toBeCloseTo(Math.PI / 2, 9);
    expect(modelTurn(item('FLEET_HANGAR', 'BUILDING'))).toBe(0);
    expect(modelTurn(item('ENERGY_WALL', 'WALL', { yaw: Math.PI / 2 }))).toBe(0);
  });

  // Owner 2026-12-11: the base's scrap, wrecks and the rest of its debris stand as library models, not paintings.
  it('every kind of debris stands as its own model, inside its tiles', () => {
    for (const [type, { size }] of Object.entries(OBSTACLES)) {
      const model = modelOf(type);
      expect(model, type).not.toBeNull();
      expect(modelShown(item(type, 'OBSTACLE', { w: size, h: size, span: size })), type).toBe(true);
      expect(Math.max(model?.half ?? 99, model?.deep ?? 99), type).toBeLessThanOrEqual(size / 2);
    }
  });

  it('every building and every trap has its model', () => {
    for (const type of [...BUILDINGS, ...TRAPS]) expect(modelOf(type), type).not.toBeNull();
  });

  // A rectangle (owner 2026-12-11) fills the side that binds it: the Fleet Hangar's 3 tiles across, not its 4 along.
  it('each model fills its footprint, a margin short of the tile edges (1 tile = 1 m), a rectangle on its own two sides', () => {
    for (const type of BUILDINGS) {
      const model = modelOf(type)!;
      const { w, h } = spanOf(type);
      expect(Math.abs(Math.max(model.half - (w / 2 - 0.11), model.deep - (h / 2 - 0.11))), type).toBeLessThan(0.16);
    }
  });

  it('a model at rest is drawn at its file, small on the wire', () => {
    expect(modelOf('BASTION')?.url).toBe('/assets/v2base/buildings/bastion.glb');
    expect(modelOf('NOT_A_TYPE')).toBeNull();
    expect(Object.keys(BUILDING_MODELS).length).toBeGreaterThanOrEqual(BUILDINGS.length + TRAPS.length);
  });

  /** 9ec82faa: wall posts and building sites stand as 3D models too; only a type without a model is painted. */
  it('a building, trap, wall post and building site are shown as models; a type without a model is not', () => {
    expect(modelShown(item('BASTION'))).toBe(true);
    expect(modelShown(item('PLASMA_MINE', 'TRAP'))).toBe(true);
    expect(modelShown(item('ENERGY_WALL', 'WALL'))).toBe(true);
    expect(modelShown(item('ROCK', 'OBSTACLE'))).toBe(false);
    expect(modelShown(item('BASTION'), { site: 'FRAME' })).toBe(true);
    expect(modelShown(item('BASTION'), { site: 'START' })).toBe(true);
  });

  it('its marks stand on its own roof', () => {
    const cc = item('COMMAND_CENTER', 'BUILDING', { w: 4, h: 4, span: 4 });
    expect(roofOf(cc)).toBeCloseTo(BUILDING_MODELS.COMMAND_CENTER.top + 0.3, 5);
    // The arc pylon stands on the ground as a plain tower (owner 2026-12-10): its mark sits on its top.
    expect(roofOf(item('ARC_PYLON', 'BUILDING', { w: 2, h: 2, span: 2 }))).toBeGreaterThan(1.5);
  });

  it('plays its work loop while it works, else its idle loop, else stands still', () => {
    expect(clipOf('RADAR_STATION', false)).toBe('idle');
    expect(clipOf('EMP_TRAP', true)).toBeNull();
    // An image-to-3D model (owner 2026-12-10) loops the idle its moving parts were given; one without stands still.
    expect(clipOf('CRYSTAL_EXTRACTOR', true)).toBe('work');   // its new model carries a work loop
    // The steel-pad re-export (cfc76375, 2026-12-16) left these two without the idle they had; until re-exported they stand still.
    expect(clipOf('RESEARCH_LAB', false)).toBeNull();
    expect(clipOf('WEAPONS_WORKSHOP', false)).toBeNull();
    expect(clipOf('MINING_DOCK', true)).toBeNull();
    expect(clipOf('BASTION', false)).toBeNull();
    expect(clipOf('ALLOY_STORAGE', false)).toBeNull();
    expect(clipOf('ENERGY_WALL', false)).toBeNull();
  });
});

describe('v2 base models: picked by the model, not by a painting', () => {
  const never = () => 0;
  it('a tap on a tall model\'s roof picks it, though the ground point under the tap lies behind it', () => {
    const cc = { ...item('COMMAND_CENTER', 'BUILDING', { w: 4, h: 4, span: 4, x: 20, y: 20 }), ...tileCentre(20, 20, 4) };
    // Seen from the isometric camera, the roof's top stands over a ground point up-screen of the footprint.
    const back = backOf(ISO);
    const s = BUILDING_MODELS.COMMAND_CENTER.top * 0.8 / back.y;
    expect(pickItem([cc], cc.wx - back.x * s, cc.wz - back.z * s, never)?.id).toBe(cc.id);
    // Well clear of it, past where its tall roof reaches on screen: nothing.
    expect(pickItem([cc], cc.wx - back.x * s * 6, cc.wz - back.z * s * 6, never)).toBeNull();
  });

  it('of two in line, the nearer to the eye is picked', () => {
    const back = backOf(ISO);
    const far = { ...item('COMMAND_CENTER', 'BUILDING', { w: 4, h: 4, span: 4, id: 'far' }), wx: 0, wz: 0 };
    const near = { ...item('BASTION', 'BUILDING', { id: 'near' }), wx: back.x * 4 / Math.hypot(back.x, back.z), wz: back.z * 4 / Math.hypot(back.x, back.z) };
    expect(pickItem([far, near], near.wx, near.wz, never)?.id).toBe('near');
  });

  it('works the same from any side the camera is turned to', () => {
    const cc = { ...item('COMMAND_CENTER', 'BUILDING', { w: 4, h: 4, span: 4 }), wx: 0, wz: 0 };
    for (const yaw of [0, 1, 2.5, -2]) {
      const back = backOf({ ...ISO, yaw });
      const s = BUILDING_MODELS.COMMAND_CENTER.top * 0.8 / back.y;
      expect(pickItem([cc], -back.x * s, -back.z * s, never, back)?.id).toBe(cc.id);
    }
  });

  it('a model has none of the painting\'s chimneys', () => {
    expect(chimneysOf(item('ALLOY_REFINERY'))).toEqual([]);
  });

  /** Owner 2026-12-08 (chat, C3): "Taretler boştayken arada 2–3 sn'de bir sağa sola kafa çevirme animasyonu yapsınlar". */
  describe('an idle gun looks about', () => {
    const at = { wx: 3, wz: -5 };
    const sample = (item: { wx: number; wz: number }, from: number, to: number, step = 1 / 60): number[] => {
      const out: number[] = [];
      for (let t = from; t < to; t += step) out.push(idleLook(item, t));
      return out;
    };
    it('turns now and then, never far from where it faces: within 35° either way', () => {
      const turns = sample(at, 0, 60);
      expect(Math.max(...turns.map(Math.abs))).toBeLessThanOrEqual((35 * Math.PI) / 180);
      expect(new Set(turns.map((v) => v.toFixed(2))).size).toBeGreaterThan(5);
    });
    it('a new look every 2 to 3 seconds, held still between', () => {
      const turns = sample(at, 0, 60, 0.05);
      let starts = 0, moving = false, still = 0;
      for (let i = 1; i < turns.length; i++) {
        const now = Math.abs(turns[i]! - turns[i - 1]!) > 1e-6;
        if (now && !moving) starts++;
        if (!now) still++;
        moving = now;
      }
      expect(starts).toBeGreaterThanOrEqual(60 / 3 - 1);
      expect(starts).toBeLessThanOrEqual(60 / 2 + 1);
      expect(still / turns.length).toBeGreaterThan(0.5);
    });
    it('turns smoothly: never a jump between frames', () => {
      const turns = sample(at, 0, 30);
      for (let i = 1; i < turns.length; i++) expect(Math.abs(turns[i]! - turns[i - 1]!)).toBeLessThan(0.05);
    });
    it('two guns do not look about together', () => {
      const a = sample(at, 0, 10, 0.25), b = sample({ wx: -7, wz: 2 }, 0, 10, 0.25);
      expect(a.some((v, i) => Math.abs(v - b[i]!) > 0.05)).toBe(true);
    });
  });
});
