import * as THREE from 'three';
import type { LegendWorldId } from '@astera/rules';
import { horizonMaterial, SHADOW } from './horizon.js';
import { cageGeometry, shaftGeometry } from './heliosCage.js';
import { cageMaterial, shaftMaterial, STAR, starMaterial } from './helios.js';
import { spireMaterial, stoneMaterial } from './prism.js';
import { spireGeometry, stoneGeometry } from './prismStone.js';
import { cityMaterial, groundMaterial, trafficMaterial } from './sovereign.js';
import { cityGeometry, trafficGeometry } from './sovereignCity.js';
import { tempestMaterial } from './tempest.js';
import { eyeMaterial, shellMaterial } from './voideye.js';
import { EYE, shellGeometry } from './voideyeShell.js';
import { zenithCitadelMaterial, zenithHeartMaterial, zenithShaftMaterial, zenithTrafficMaterial } from './zenith.js';
import { ZENITH_HEART_RADIUS, zenithCitadelGeometry, zenithShaftGeometry, zenithTrafficGeometry } from './zenithCore.js';

export type { LegendWorldId };

/** One thing a legendary world is made of; every world of the look shares its geometry and material. */
export interface LegendPart {
  readonly name: string;
  readonly full: THREE.BufferGeometry;
  /** Seen small. */
  readonly low: THREE.BufferGeometry;
  readonly material: THREE.Material;
  /** Whether it turns on the world's axis; a part that always faces the eye does that in its own shader. */
  readonly turns: boolean;
  /** Drawn over the solid parts. */
  readonly over?: boolean;
}
export interface LegendLook {
  readonly pictures: readonly string[];
  /** How far the look stands out from the middle of its world, in world radii. */
  readonly reach: number;
  /** Fresh materials each time (a group may be grey or scarred); the shapes are made once and shared. */
  readonly build: (pictures: readonly THREE.Texture[]) => readonly LegendPart[];
}

const picture = (name: string): string => `/assets/images/legend/${name}.webp`;
interface Shape { readonly full: THREE.BufferGeometry; readonly low: THREE.BufferGeometry }
/** Shapes live as long as the page, like a model file's: a world leaving sight must not cost a rebuild when it returns. */
const once = (make: () => Shape): (() => Shape) => { let made: Shape | undefined; return () => made ??= make(); };
const globe = (radius = 1) => once(() => ({ full: new THREE.SphereGeometry(radius, 96, 48), low: new THREE.SphereGeometry(radius, 24, 14) }));
const sized = (make: (simple: boolean) => THREE.BufferGeometry) => once(() => ({ full: make(false), low: make(true) }));
/** A shape light enough for every distance. */
const same = (make: () => THREE.BufferGeometry) => once(() => { const shape = make(); return { full: shape, low: shape }; });

const SHAPES = {
  shadow: globe(SHADOW), card: same(() => new THREE.PlaneGeometry(2, 2)),
  star: globe(STAR), cage: sized(cageGeometry), shafts: sized(shaftGeometry),
  stone: same(stoneGeometry), spires: same(spireGeometry),
  ball: globe(), city: sized(cityGeometry), traffic: sized(trafficGeometry),
  eye: globe(EYE), shell: sized(shellGeometry),
  zenithHeart: globe(ZENITH_HEART_RADIUS),
  zenithCitadel: sized(zenithCitadelGeometry),
  zenithShafts: sized(zenithShaftGeometry),
  zenithTraffic: sized(zenithTrafficGeometry),
};

/** The pictures arrive in the order they are named. */
const at = (pictures: readonly THREE.Texture[], index: number): THREE.Texture => {
  const texture = pictures[index];
  if (!texture) throw new Error(`legend picture ${String(index)} is missing`);
  return texture;
};

export const LEGEND_LOOKS: Readonly<Record<LegendWorldId, LegendLook>> = {
  horizon: {
    reach: 2.15,
    pictures: [picture('horizon-disc')],
    build: maps => [
      { name: 'shadow', ...SHAPES.shadow(), material: new THREE.MeshBasicMaterial({ color: '#000000' }), turns: false },
      { name: 'disc', ...SHAPES.card(), material: horizonMaterial(at(maps, 0)), turns: false, over: true },
    ],
  },
  helios: {
    reach: 1.5,
    pictures: [picture('helios-star')],
    build: maps => [
      { name: 'star', ...SHAPES.star(), material: starMaterial(at(maps, 0)), turns: false },
      { name: 'cage', ...SHAPES.cage(), material: cageMaterial(), turns: true },
      { name: 'shafts', ...SHAPES.shafts(), material: shaftMaterial(), turns: true, over: true },
    ],
  },
  prism: {
    reach: 1.45,
    pictures: [],
    build: () => [
      { name: 'stone', ...SHAPES.stone(), material: stoneMaterial(), turns: true },
      { name: 'spires', ...SHAPES.spires(), material: spireMaterial(), turns: true },
    ],
  },
  sovereign: {
    reach: 1.6,
    pictures: [picture('sovereign-colour'), picture('sovereign-form')],
    build: maps => [
      { name: 'ground', ...SHAPES.ball(), material: groundMaterial(at(maps, 0), at(maps, 1)), turns: true },
      { name: 'city', ...SHAPES.city(), material: cityMaterial(), turns: true },
      { name: 'traffic', ...SHAPES.traffic(), material: trafficMaterial(), turns: true, over: true },
    ],
  },
  tempest: {
    reach: 1,
    pictures: [picture('tempest-colour'), picture('tempest-form'), picture('tempest-wind')],
    build: maps => [{ name: 'clouds', ...SHAPES.ball(), material: tempestMaterial(at(maps, 0), at(maps, 1), at(maps, 2)), turns: true }],
  },
  voideye: {
    reach: 1.6,
    pictures: [picture('voideye-iris')],
    build: maps => [
      { name: 'eye', ...SHAPES.eye(), material: eyeMaterial(at(maps, 0)), turns: false },
      { name: 'shell', ...SHAPES.shell(), material: shellMaterial(), turns: false },
    ],
  },
  zenith: {
    reach: 1.68,
    pictures: [],
    build: () => [
      { name: 'heart', ...SHAPES.zenithHeart(), material: zenithHeartMaterial(), turns: false },
      { name: 'citadel', ...SHAPES.zenithCitadel(), material: zenithCitadelMaterial(), turns: true },
      { name: 'shafts', ...SHAPES.zenithShafts(), material: zenithShaftMaterial(), turns: true, over: true },
      { name: 'traffic', ...SHAPES.zenithTraffic(), material: zenithTrafficMaterial(), turns: true, over: true },
    ],
  },
};
export const LEGEND_WORLD_IDS: readonly LegendWorldId[] = ['horizon', 'helios', 'voideye', 'prism', 'tempest', 'sovereign', 'zenith'];
