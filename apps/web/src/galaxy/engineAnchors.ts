import type { Vec3Tuple } from './scene.js';
import { cosmeticById, SHIP_SKIN_IDS } from '@astera/rules';
import { SHIP_SKIN_DRIVES } from './shipSkinDrive.js';
import { FLEET_V2_ASSET_MANIFEST } from '../ui/fleet-v2-assets.js';

/** Rear/top/side review: posed unit space INCLUDING each model's own height.
 * Cosmetic hulls use their own reviewed ports, shared with the shop inspection.
 * Do not add hullPoseLift again. Evidence: out/premium-assets/engine-calibration.
 */
const ANCHORS: Readonly<Record<string, readonly Vec3Tuple[]>> = {
  '/assets/models/missiles/radiation-bomb-l1.glb': [[0, 0, -1.04 / 2.2]],
  '/assets/models/missiles/radiation-bomb-l2.glb': [[0, 0, -1.04 / 2.2]],
  '/assets/models/missiles/radiation-bomb-l3.glb': [[0, 0, -1.04 / 2.2]],
  // 2026-12-15 renewed hulls (owner pick): read off each stern's rear view, the lip found by a ray from behind.
  // 2026-12-24 (owner): Dart, Corsair, Stronghold and Sentinel got a belly, so their middles, and the drives over them, sit higher.
  // Keyed by the manifest's versioned URL, the one every scene asks with.
  [FLEET_V2_ASSET_MANIFEST.DART.model]: [[0.142, 0.173, -0.462], [-0.142, 0.173, -0.462]],
  [FLEET_V2_ASSET_MANIFEST.CORSAIR.model]: [[0.09, 0.061, -0.448], [-0.09, 0.061, -0.448]],
  [FLEET_V2_ASSET_MANIFEST.STRONGHOLD.model]: [[0.18, 0.06, -0.44], [0.1, 0.06, -0.495], [-0.1, 0.06, -0.495], [-0.18, 0.06, -0.44]],
  [FLEET_V2_ASSET_MANIFEST.CITADEL.model]: [[0.275, 0.111, -0.42], [0.17, 0.064, -0.482], [-0.17, 0.064, -0.482], [-0.275, 0.111, -0.42]],
  [FLEET_V2_ASSET_MANIFEST.GARBAGE_COLLECTOR.model]: [[0.075, 0.0649, -0.468], [-0.075, 0.0649, -0.468]],
  [FLEET_V2_ASSET_MANIFEST.TALON.model]: [[0.16, 0.08, -0.265], [0.067, 0.08, -0.473], [-0.067, 0.08, -0.473], [-0.16, 0.08, -0.265]],
  [FLEET_V2_ASSET_MANIFEST.VIPER.model]: [[0.147, 0.12, -0.45], [0, 0.12, -0.464], [-0.147, 0.12, -0.45]],
  [FLEET_V2_ASSET_MANIFEST.PIKE.model]: [[0, 0.2, -0.476]],
  [FLEET_V2_ASSET_MANIFEST.BALLISTA.model]: [[0.107, 0.06, -0.482], [-0.107, 0.06, -0.482]],
  [FLEET_V2_ASSET_MANIFEST.NULLIFIER.model]: [[0.19, 0, -0.47], [-0.19, 0, -0.47]],
  [FLEET_V2_ASSET_MANIFEST.PALADIN.model]: [[0.11, 0.03, -0.477], [0, 0.03, -0.488], [-0.11, 0.03, -0.477]],
  // 2026-12-16 (owner): Girdap's and EMP's own new hulls, their two main drives read off a ray from behind.
  [FLEET_V2_ASSET_MANIFEST.WARDEN.model]: [[0.15, 0.04, -0.441], [-0.15, 0.04, -0.441]],
  [FLEET_V2_ASSET_MANIFEST.SENTINEL.model]: [[0.0553, 0.027, -0.447], [-0.0553, 0.027, -0.447]],
  '/assets/models/ships/rampart.glb': [[0, 0.1281, -0.363]],
  '/assets/models/ships/courier.glb': [[0.214, 0.1958, -0.486], [-0.214, 0.1958, -0.486]],
  '/assets/models/ships/wayfarer.glb': [[0.1408, 0.1312, -0.493], [-0.1435, 0.1312, -0.493]],
  '/assets/models/ships/tempest.glb': [[0.1435, 0.0675, -0.48], [-0.1435, 0.0675, -0.48]],
  // 2026-12-24 (owner): the Colossus's row of four drives, the Mirror's two behind its broad shield and the Hook's two
  // over two, off a ray from behind.
  [FLEET_V2_ASSET_MANIFEST.LEVIATHAN.model]: [[0.1674, 0.081, -0.462], [0.0563, 0.081, -0.462], [-0.0563, 0.081, -0.462], [-0.1674, 0.081, -0.462]],
  [FLEET_V2_ASSET_MANIFEST.PRAETORIAN.model]: [[0.0875, 0.0865, -0.305], [-0.0875, 0.0865, -0.305]],
  '/assets/models/ships/atlas.glb': [[0.3223, 0.1512, -0.515], [-0.3223, 0.1512, -0.515]],
  [FLEET_V2_ASSET_MANIFEST.CATACLYSM.model]: [[0.0932, 0.0646, -0.481], [0.0958, -0.025, -0.414], [-0.0958, -0.025, -0.414], [-0.0932, 0.0646, -0.481]],
  '/assets/models/ships/argosy.glb': [[0.0894, 0.0419, -0.48], [-0.0894, 0.0419, -0.48]],
  '/assets/models/drills/drill.glb': [[-0.005, -0.003, -0.5]],
  '/assets/models/ships/explorer_ship.glb': [[0, 0.0027, -0.31]],
  '/assets/models/ships/death_star.glb': [[0.0081, 0.0163, -0.4]],
  '/assets/models/ships/trade_ship.glb': [[0.0785, 0.0325, -0.5], [-0.0758, 0.0325, -0.5], [0.1138, -0.0813, -0.5], [-0.1138, -0.0813, -0.5]],
  ...Object.fromEntries(SHIP_SKIN_IDS.flatMap(id => {
    const item = cosmeticById(id);
    const ports = SHIP_SKIN_DRIVES[id].slots.map(slot => slot.position);
    return [item?.model, item?.lodModel, item?.previewModel]
      .filter((url): url is string => Boolean(url)).map(url => [url, ports]);
  })),
  // This product has a downward emitter and beam, not an aft-facing motor mouth.
  '/assets/models/probes/probe_ufo.glb': [],
  '/assets/models/probes/probe_ufo_preview.glb': [],
};

export const nativeEngineAnchors = (url: string): readonly Vec3Tuple[] | undefined => ANCHORS[url];
