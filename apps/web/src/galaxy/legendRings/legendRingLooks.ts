import * as THREE from 'three';
import { isLegendRing, type LegendRingWorld } from '@astera/rules';
import { admiralGeometry, admiralMaterial } from './admiral.js';
import { arcadiaGeometry, arcadiaMaterial } from './arcadia.js';
import { bladeGeometry, bladeMaterial } from './blades.js';
import { chronosGeometry, chronosMaterial } from './chronos.js';
import { dragonGeometry, dragonMaterial, pearlGeometry } from './dragon.js';
import { sakuraGeometry, sakuraMaterial } from './sakura.js';
import { seaGeometry, seaMaterial, sprayGeometry, sprayMaterial, whaleGeometry, whaleMaterial } from './whales.js';

/** Each made when it is first drawn: a ring only ever seen from afar never pays for its full shape. */
export interface RingShape {
  readonly full: THREE.BufferGeometry;
  /** Seen small. */
  readonly low: THREE.BufferGeometry;
}
/** One thing a ring is made of. Its shader moves it by the clock. */
export interface RingPart {
  readonly name: string;
  readonly shape: RingShape;
  readonly material: THREE.ShaderMaterial;
  /** Clear water, drawn over the solid parts. */
  readonly over?: boolean;
}
export interface RingLook {
  readonly pictures: readonly string[];
  /** The sculpted bodies it needs. */
  readonly models: readonly string[];
  /** How far the ring stands out from the middle of its world, in world radii. */
  readonly reach: number;
  /** The moment of its clock a still picture shows, and a live one starts from. */
  readonly pose: number;
  /** Fresh materials each time (a ring may be grey); the shapes are shared. */
  readonly build: (pictures: readonly THREE.Texture[], models: readonly THREE.Object3D[]) => readonly RingPart[];
}

/** The shader moves every point, so a shape cannot measure itself: it is held by a ball around all it may ever reach. */
const HELD = 2.4;
/** Shapes live as long as the page: a world leaving sight must not cost a rebuild when it returns. */
const once = <From extends unknown[]>(make: (simple: boolean, ...from: From) => THREE.BufferGeometry): ((...from: From) => RingShape) => {
  const kept = new Map<boolean, THREE.BufferGeometry>();
  const get = (simple: boolean, from: From): THREE.BufferGeometry => {
    let shape = kept.get(simple);
    if (!shape) { shape = make(simple, ...from); shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(), HELD); kept.set(simple, shape); }
    return shape;
  };
  return (...from) => ({ get full() { return get(false, from); }, get low() { return get(true, from); } });
};

const SHAPES = {
  admiral: once(admiralGeometry),
  arcadia: once(arcadiaGeometry), blades: once(bladeGeometry), chronos: once(chronosGeometry), sakura: once(sakuraGeometry),
  dragon: once((simple, model: THREE.Object3D) => dragonGeometry(model, simple)), pearl: once(pearlGeometry),
  whale: once((simple, model: THREE.Object3D) => whaleGeometry(model, simple)), sea: once(seaGeometry), spray: once(sprayGeometry),
};

const picture = (name: string): string => `/assets/images/legend/${name}.webp`;
/** Pictures and models arrive in the order they are named. */
const at = <Thing,>(things: readonly Thing[], index: number): Thing => {
  const thing = things[index];
  if (!thing) throw new Error(`a ring's file ${String(index)} is missing`);
  return thing;
};

export const LEGEND_RINGS: Readonly<Record<LegendRingWorld, RingLook>> = {
  arcadia: {
    reach: 2.03, pose: 20, pictures: ['arcadia-colour', 'arcadia-form', 'arcadia-hull'].map(picture), models: [],
    build: maps => [{ name: 'land', shape: SHAPES.arcadia(), material: arcadiaMaterial(at(maps, 0), at(maps, 1), at(maps, 2)) }],
  },
  blades: { reach: 2.05, pose: 22.5, pictures: [], models: [], build: () => [{ name: 'swords', shape: SHAPES.blades(), material: bladeMaterial() }] },
  chronos: { reach: 2.03, pose: 37, pictures: [], models: [], build: () => [{ name: 'movement', shape: SHAPES.chronos(), material: chronosMaterial() }] },
  dragon: {
    reach: 2.05, pose: 12, pictures: [], models: ['/assets/models/rings/dragon.glb'],
    build: (_, models) => [{ name: 'dragon', shape: SHAPES.dragon(at(models, 0)), material: dragonMaterial() }, { name: 'pearl', shape: SHAPES.pearl(), material: dragonMaterial() }],
  },
  sakura: { reach: 1.98, pose: 20, pictures: [], models: [], build: () => [{ name: 'wreath', shape: SHAPES.sakura(), material: sakuraMaterial() }] },
  whales: {
    reach: 2.06, pose: 64, pictures: ['whales-water'].map(picture), models: ['/assets/models/rings/whales.glb'],
    build: (maps, models) => [
      { name: 'whales', shape: SHAPES.whale(at(models, 0)), material: whaleMaterial() },
      { name: 'spray', shape: SHAPES.spray(), material: sprayMaterial() },
      { name: 'sea', shape: SHAPES.sea(), material: seaMaterial(at(maps, 0)), over: true },
    ],
  },
};

const ADMIRAL_RING: RingLook = {
  reach: 2.04, pose: 14, pictures: [], models: [],
  build: () => [{ name: 'armada', shape: SHAPES.admiral(), material: admiralMaterial() }],
};

/** The look of a legendary ring (including earned-only Trophy Road prestige Admiral Halo); null for a ring that is only light. */
export function legendRingOf(id: string | undefined): RingLook | null {
  if (id === 'ring-admiral') return ADMIRAL_RING;
  return id !== undefined && isLegendRing(id) ? LEGEND_RINGS[id.slice('ring-'.length) as LegendRingWorld] : null;
}
