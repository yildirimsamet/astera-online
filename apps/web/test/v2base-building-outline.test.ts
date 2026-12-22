import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BUILDING_GROUP, BUILDING_OUTLINE, BUILDING_OUTLINE_VERTEX, buildingRim, inkOf } from '../src/v2base/buildingOutline.js';
import { OBSTACLES } from '@astera/rules/base2d';
import { BUILDING_MODELS } from '../src/v2base/buildingModels.generated.js';
import { OUTLINE_VERTEX } from '../src/v2base/Hulls.js';
import { rimOf } from '../src/v2base/shipLook.js';

/** agy's models, still waiting for their image-to-3D take: they carry no ink. */
const OLD = new Set(['BUILDER_DOCK', 'EMP_TRAP', 'ENERGY_WALL', 'PLASMA_MINE', 'PULSE_SPRING', 'RADAR_STATION']);

const hsl = (hex: string) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
const degrees = (hex: string | null): number => (hex === null ? Number.NaN : hsl(hex).h * 360);

/** Owner 2026-12-10: a thin border round every building, in the building's own colour, as the ships wear. */
describe('the border round a building', () => {
  it('every image-to-3D building carries its own paint as its ink', () => {
    // Debris (owner 2026-12-11: library models) is not a building and wears no border.
    for (const type of Object.keys(BUILDING_MODELS)) {
      if (OLD.has(type) || Object.hasOwn(OBSTACLES, type)) continue;
      const ink = inkOf(type);
      expect(ink, type).toMatch(/^#[0-9a-f]{6}$/);
      expect(hsl(ink ?? '#000000').s, type).toBeGreaterThan(0.3);
    }
    // Its own paint, as the prompt table asked for it.
    expect(degrees(inkOf('ALLOY_REFINERY'))).toBeGreaterThan(10);
    expect(degrees(inkOf('ALLOY_REFINERY'))).toBeLessThan(45);
    expect(degrees(inkOf('CRYSTAL_STORAGE'))).toBeGreaterThan(180);
    expect(degrees(inkOf('CRYSTAL_STORAGE'))).toBeLessThan(225);
    expect(degrees(inkOf('DEUTERIUM_STORAGE'))).toBeGreaterThan(70);
    expect(degrees(inkOf('DEUTERIUM_STORAGE'))).toBeLessThan(150);
    const red = degrees(inkOf('BASTION'));
    expect(red < 15 || red > 340).toBe(true);
  });

  it('a wall and a construction site wear their own paint a tone lighter; a model without ink has no border', () => {
    expect(buildingRim('ENERGY_WALL')?.getHexString()).toBe(rimOf(inkOf('ENERGY_WALL') ?? '').getHexString());
    expect(buildingRim('BASTION', 0, 'FRAME')?.getHexString()).toBe(rimOf(inkOf('BASTION', 0, 'FRAME') ?? '').getHexString());
    expect(inkOf('EMP_TRAP')).toBeNull();
    expect(buildingRim('EMP_TRAP')).toBeNull();
    expect(buildingRim('NOT_A_BUILDING')).toBeNull();
  });

  /** Players could not tell the buildings apart; owner 2026-12-22: between the model's own paint and its group's colour. */
  describe('tells the building’s group', () => {
    const TIERS = [1, 5, 99];
    const rimHue = (type: string, level: number): number => degrees(`#${buildingRim(type, level)?.getHexString() ?? '000000'}`);
    const between = (types: readonly string[], from: number, to: number) => {
      for (const type of types) for (const level of TIERS) {
        // Reds straddle 0°: counted from -180° to 180°.
        const hue = ((rimHue(type, level) + 180) % 360) - 180;
        const turned = to > 180 && hue < 0 ? hue + 360 : hue;
        expect(turned, `${type} ${level}`).toBeGreaterThan(from);
        expect(turned, `${type} ${level}`).toBeLessThan(to);
      }
    };
    it('alloy is orange, clear of the defence red', () => {
      between(['ALLOY_REFINERY', 'ALLOY_STORAGE', 'MINING_DOCK'], 17, 40);
      between(['BASTION', 'THORN', 'HARPOON', 'MORTAR', 'PROBE_BATTERY', 'ARC_PYLON', 'INTERCEPT_RAMP'], -20, 12);
    });
    it('crystal is ice blue, deuterium green, tech violet, army teal, the core navy blue', () => {
      between(['CRYSTAL_EXTRACTOR', 'CRYSTAL_STORAGE'], 185, 210);
      between(['DEUTERIUM_DRILL', 'DEUTERIUM_STORAGE'], 80, 115);
      between(['RESEARCH_LAB', 'WEAPONS_WORKSHOP', 'CAPSULE_LAB', 'RADAR_STATION'], 245, 325);
      between(['SHIPYARD', 'FLEET_HANGAR', 'LAUNCH_PAD', 'REPAIR_YARD'], 165, 190);
      between(['COMMAND_CENTER', 'CLAN_HANGAR', 'BUILDER_DOCK'], 210, 235);
    });
    it('no building with a border is left without a group', () => {
      for (const type of Object.keys(BUILDING_MODELS)) {
        if (type === 'ENERGY_WALL' || inkOf(type) === null) continue;
        expect(BUILDING_GROUP, type).toHaveProperty(type);
      }
    });
  });

  it('is 1.5 screen pixels wide up close, and thins with the building from afar, never under 0.5', () => {
    // Owner 2026-12-22, up from 0.5: "OUTLINE_PX değerini biraz arttırsak"; at 1.5 px everywhere it swallowed the small buildings of the siege's far view.
    expect(BUILDING_OUTLINE).toMatchObject({ devicePx: 1.5, farPx: 0.5 });
    expect(BUILDING_OUTLINE_VERTEX).toContain('way / len * clamp(0.08 * projectionMatrix[1][1] * uScreen.y * 0.5 / clip.w, 0.50, uPx) * 2.0');
    expect(OUTLINE_VERTEX, 'a ship keeps its own width').toContain('way / len * uPx * 2.0');
  });
});
