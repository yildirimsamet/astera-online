import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HULL_COLOR } from '../src/v2base/shipLook.js';
import { HULL_ART, HULL_MODEL, HULL_LOD_MODEL, MODEL, MODEL_FACING, PROBE_ART } from '../src/ui/assets.js';
import { FLEET_V2_ASSET_MANIFEST } from '../src/ui/fleet-v2-assets.js';
import { MONUMENT_MODELS } from '../src/galaxy/MonumentModel.js';

describe('owner-approved galaxy art selection', () => {
  it('uses every original Fleet V2 model, native finish, card and icon', () => {
    for (const asset of Object.values(FLEET_V2_ASSET_MANIFEST)) {
      for (const url of [asset.model, asset.lodModel, asset.card, asset.icon]) {
        expect(url).not.toContain('premium-v2');
        expect(existsSync(`public${url.split('?')[0]}`)).toBe(true);
      }
    }
    expect(HULL_MODEL.DART).toMatch(/^\/assets\/models\/ships\/dart\.glb\?v=[a-f0-9]{10}$/);
    expect(MODEL_FACING[MODEL.probe]).toBe('-x');
    expect(MODEL_FACING[MODEL.drill]).toEqual([0.8652, -0.5010, 0.0208]);
    expect(MODEL.probe).toBe('/assets/models/ships/explorer_ship.glb');
    expect(PROBE_ART).toBe('/assets/images/ships/explorer_ship.png');
    expect(MODEL.drill).toBe('/assets/models/drills/drill.glb');
    expect(HULL_LOD_MODEL.PROSPECTOR).toBe(MODEL.drill);
    expect(HULL_ART.PROSPECTOR).toBe('/assets/images/drills/drill_1.png');
  });

  it('flies the 2026-12-15 and 2026-12-16 hulls nose on -z, level, behind content-versioned URLs (owner pick)', () => {
    const renewed = {
      DART: 'dart', CORSAIR: 'corsair', STRONGHOLD: 'stronghold', CITADEL: 'citadel', GARBAGE_COLLECTOR: 'garbage-collector',
      TALON: 'talon', VIPER: 'viper', PIKE: 'pike', BALLISTA: 'ballista', NULLIFIER: 'nullifier', PALADIN: 'paladin',
      // 2026-12-16 (owner): Girdap's and EMP's own new hulls.
      WARDEN: 'warden', SENTINEL: 'sentinel',
    } as const;
    for (const [hull, file] of Object.entries(renewed)) {
      const asset = FLEET_V2_ASSET_MANIFEST[hull as keyof typeof renewed];
      expect(asset.model, hull).toMatch(new RegExp(`^/assets/models/ships/${file}\\.glb\\?v=[a-f0-9]{10}$`));
      expect(asset.lodModel, hull).toMatch(new RegExp(`^/assets/models/ships/${file}_lod\\.glb\\?v=[a-f0-9]{10}$`));
      expect(asset.facing, hull).toBe('-z');
      expect(asset.pose.rotation, hull).toEqual([0, 0, 0]);
    }
    // drives and glow take the hull's own colour, the one its border wears (owner 2026-12-15)
    const ship = { DART: 'SWARM', CORSAIR: 'HUNTER', STRONGHOLD: 'BULWARK', CITADEL: 'SHIELD', GARBAGE_COLLECTOR: 'REPAIR', TALON: 'SNIPER',
      VIPER: 'BOMBER', PIKE: 'ASSASSIN', BALLISTA: 'LANCER', NULLIFIER: 'SHREDDER', PALADIN: 'GUARDIAN', WARDEN: 'VORTEX', SENTINEL: 'EMP' } as const;
    const hsl = (hex: string) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    for (const hull of Object.keys(renewed) as (keyof typeof renewed)[]) {
      const own = hsl(HULL_COLOR[ship[hull]]), glow = hsl(FLEET_V2_ASSET_MANIFEST[hull].light.color);
      expect(FLEET_V2_ASSET_MANIFEST[hull].trail.color, hull).toBe(FLEET_V2_ASSET_MANIFEST[hull].light.color);
      if (own.s < 0.12) expect(glow.s, hull).toBeLessThan(0.45); // a white hull burns near-white
      else expect(Math.min(Math.abs(own.h - glow.h), 1 - Math.abs(own.h - glow.h)), hull).toBeLessThan(0.04);
      expect(glow.l, hull).toBeGreaterThan(own.l);
    }
    // the hulls not renewed keep their plain, already-cached URLs
    expect(FLEET_V2_ASSET_MANIFEST.RAMPART.model).toBe('/assets/models/ships/rampart.glb');
    expect(FLEET_V2_ASSET_MANIFEST.COURIER.model).toBe('/assets/models/ships/courier.glb');
  });

  it('uses the older complete rocky ring and original abandoned station', () => {
    expect(MODEL.debris).toBe('/assets/models/debris/debris.glb');
    expect(existsSync(`public${MODEL.debris}`)).toBe(true);
    expect(MONUMENT_MODELS[1]).toBe('/assets/models/monuments/monument_abandoned_station.glb');
    const wreck = readFileSync('src/galaxy/Wrecks.tsx', 'utf8');
    expect(wreck).toContain('useGLTF(MODEL.debris, false)');
    expect(wreck).not.toContain('wreckPieces');
  });

  it('retains the rocket plume without the separate yellow glow ball', () => {
    const engine = readFileSync('src/galaxy/StrategicExhaust.tsx', 'utf8');
    expect(engine).toContain('<RocketPlume');
    expect(engine).not.toContain('<sprite');
    expect(engine).not.toContain('softGlow');
    const fleet = readFileSync('src/galaxy/Fleets.tsx', 'utf8');
    expect(fleet).toContain('<StrategicExhaust');
    expect(fleet).toContain('<EngineJets');
    const sky = readFileSync('src/galaxy/Environment.tsx', 'utf8');
    expect(sky).not.toContain('/assets/sky/premium-');
  });
});
