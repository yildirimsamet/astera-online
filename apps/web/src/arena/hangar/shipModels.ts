/**
 * The class ships' files and the bits every scene that draws one needs: the hangar, and the galaxy
 * where ships park beside capitals and escort visible fleets. Galaxy models use the small
 * self-contained webp files; other arena loaders may still use the page's KTX2 transcoder.
 */
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../api/context.js';
import { bundledApp } from '../origin.js';
import * as THREE from 'three';
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { SHIP_CLASSES, type ShipClass } from '@astera/rules/arena';
import type { CommanderHull } from '@astera/rules/base2d';
import { COMMANDER_ENGINES } from '../../v2base/commanderEngines.js';
import { COMMANDER_LIGHT_MODEL } from '../../v2base/commanderRunway.js';
import type { EngineFlameVariant } from '../../vfx/engineFlames.js';
import { memoryTight, packsFor, WEBP_PACK } from '../assets/load.js';
import { parseReferenceManifest } from '../assets/manifest.js';
import { ktx2Ready, sharedKtx2 } from '../assets/memory.js';

/**
 * `ktx2`: the file is KTX2, read through the page's transcoder; false for the webp copy. A flag, not
 * the loader: the Yarık lets the loader go once its pack is in, and a ship file loaded after that
 * through the old one waited on a worker that could never start (review 2026-10-27).
 */
export interface ShipModel {
  url: string;
  engines: [number, number, number][];
  nozzle: number;
  ktx2: boolean;
  /** Optional visual normalization for static v2 Commander GLBs (nose -Z, span ~2.3 units). */
  normalize?: { yaw?: number; scale?: number };
  /** The volumetric fire of a v2 Commander Ship. */
  flame?: { variant: EngineFlameVariant; length: number };
}

/** The Commander Ships of a v2 server, bundled, with no arena behind them: drawn nose first along +z, a little under one unit long. */
const galaxyShip = (hull: CommanderHull, scale: number): ShipModel => {
  const { mouths, radius, length, variant } = COMMANDER_ENGINES[hull];
  return {
    url: COMMANDER_LIGHT_MODEL[hull], ktx2: false, normalize: { yaw: Math.PI, scale },
    engines: mouths.map(([x, y, z]) => [-x * scale, y * scale, -z * scale]), nozzle: radius * scale, flame: { variant, length: length * scale },
  };
};
export const GALAXY_COMMANDER_SHIPS: Readonly<Record<ShipClass, ShipModel>> = {
  akinci: galaxyShip('AKINCI', 0.27), muhafiz: galaxyShip('HISAR', 0.28), kilavuz: galaxyShip('KILAVUZ', 0.27),
};

/** A ship's GLTF decoders: meshopt always, and the page's transcoder as it is now for a KTX2 file. */
export function shipDecoders(loader: { setMeshoptDecoder(decoder: typeof MeshoptDecoder): unknown; setKTX2Loader(loader: KTX2Loader): unknown }, model: Pick<ShipModel, 'ktx2'>): void {
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (model.ktx2) loader.setKTX2Loader(sharedKtx2());
}

/** The class ships' files in the pack this device can hold, and can decode (`ktx2Ready`). */
export function useShipModels(enabled: boolean, lite = memoryTight(navigator)): Partial<Record<ShipClass, ShipModel>> | null {
  const [models, setModels] = useState<Partial<Record<ShipClass, ShipModel>> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const run = { live: true };
    void (async () => {
      const ktx2 = await ktx2Ready();
      for (const url of packsFor(lite, ktx2 !== null)) {
        try {
          const response = await fetch(url, { credentials: 'same-origin' });
          if (!response.ok) continue;
          const classes = parseReferenceManifest(await response.json())?.ships.classes;
          if (!classes) continue;
          const found: Partial<Record<ShipClass, ShipModel>> = {};
          for (const ship of SHIP_CLASSES) {
            const d = classes[ship];
            found[ship] = { url: d.model, engines: d.engines ?? [], nozzle: d.nozzle ?? 0.03, ktx2: ktx2 !== null };
          }
          if (run.live) setModels(found);
          return;
        } catch { /* The next manifest, or the hangar without a ship. */ }
      }
    })();
    return () => { run.live = false; };
  }, [enabled, lite]);
  return models;
}

/** One catalogue for every galaxy ship. v2 serves static Commander GLBs without polling the disabled arena service. */
export function useGalaxyShipModels(enabled: boolean, v2 = false): Partial<Record<ShipClass, ShipModel>> | null {
  const api = useApi();
  const query = useQuery({
    queryKey: ['galaxy-ship-models'],
    queryFn: async () => {
      // Android carries the self-contained webp models; no cross-origin cookie or download is needed.
      if (!bundledApp()) return (await api.galaxyShipModels()).models;
      const response = await fetch(WEBP_PACK);
      if (!response.ok) throw new Error('Bundled ship catalogue unavailable');
      const classes = parseReferenceManifest(await response.json())?.ships.classes;
      if (!classes) throw new Error('Bundled ship catalogue invalid');
      const found: Partial<Record<ShipClass, ShipModel>> = {};
      for (const ship of SHIP_CLASSES) {
        const d = classes[ship];
        found[ship] = { url: d.model, engines: d.engines ?? [], nozzle: d.nozzle ?? .03, ktx2: false };
      }
      return found;
    },
    enabled: enabled && !v2, staleTime: query => query.state.data ? 5 * 3600_000 : 30_000,
    refetchInterval: query => query.state.status === 'error' || !query.state.data ? 30_000 : 5 * 3600_000,
    gcTime: 5 * 3600_000, retry: 1,
  });
  if (v2) return enabled ? GALAXY_COMMANDER_SHIPS : null;
  return query.isStale ? null : query.data ?? null;
}

/** A soft round sprite drawn once: the engine glow, the contact shadow and the pad's light. */
export function radial(stops: [number, string][]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, colour] of stops) fill.addColorStop(at, colour);
    g.fillStyle = fill; g.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
