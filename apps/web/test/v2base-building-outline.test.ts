import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BUILDING_OUTLINE, buildingRim, inkOf } from '../src/v2base/buildingOutline.js';
import { OBSTACLES } from '@astera/rules/base2d';
import { BUILDING_MODELS } from '../src/v2base/buildingModels.generated.js';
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

  it('is its ink a tone lighter, as a ship’s border is; a model without ink has none', () => {
    const ink = inkOf('ALLOY_REFINERY') ?? '#000000';
    expect(inkOf('EMP_TRAP')).toBeNull();
    expect(buildingRim('ALLOY_REFINERY')?.getHexString()).toBe(rimOf(ink).getHexString());
    expect(hsl(`#${buildingRim('ALLOY_REFINERY')?.getHexString() ?? '000000'}`).l).toBeGreaterThan(hsl(ink).l);
    expect(buildingRim('EMP_TRAP')).toBeNull();
    expect(buildingRim('NOT_A_BUILDING')).toBeNull();
  });

  it('is 0.5 screen pixels wide on every screen (owner 2026-12-13: "outline\'ı 0.5px\'e düşür")', () => {
    expect(BUILDING_OUTLINE.devicePx).toBe(0.5);
  });
});
