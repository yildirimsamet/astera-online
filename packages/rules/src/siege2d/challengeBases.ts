import type { LayoutItem } from '../base2d/doc.js';
import { GRID, spanAt, type BaseItemType } from '../base2d/grid.js';
import type { ModuleId } from '../base2d/modules.js';
import type { ShipType } from '../base2d/ships.js';
import { templateBase } from '../base2d/templates.js';
import type { HeldShips } from './battle.js';
import type { ChallengeId, ChallengeSetup, ChallengeShip } from './challenge.js';

/**
 * THE BASES OF THE WEEKLY CHALLENGE (C1), each asking for another plan. A base is grown from a ready one
 * (`templateBase`) and changed by the few steps below; `tools/challenge-difficulty.ts` measures it. A change here, or to
 * `templateBase`, during a live week mixes two battles in one ranking: the test pins every base.
 */
type Base = Omit<ChallengeSetup, 'id' | 'room'> & { room?: number };
type Layout = readonly LayoutItem[];
type Most = Partial<Record<BaseItemType, number>>;

/** Buildings that neither fight nor hold anything to fight for: without them a base reads better on a phone. */
const QUIET: Most = { BUILDER_DOCK: 0, RADAR_STATION: 0, PROBE_BATTERY: 0, MINING_DOCK: 0, LAUNCH_PAD: 0, CAPSULE_LAB: 0, MODULE_WORKSHOP: 0 };
/** The ready base this one grows from, changed by its own steps. */
const grown = (km: number, seed: number, change: (ready: Layout) => Layout = (ready) => ready): Pick<Base, 'km' | 'seed' | 'layout'> =>
  ({ km, seed, layout: change(keep(templateBase(km, seed), QUIET)) });

/** The base with no more than so many of the named types: the first ones stay. */
function keep(layout: Layout, most: Most): Layout {
  const met = new Map<BaseItemType, number>();
  return layout.filter((i) => {
    if (i.kind === 'OBSTACLE') return true;
    met.set(i.type, (met.get(i.type) ?? 0) + 1);
    return met.get(i.type)! <= (most[i.type] ?? Infinity);
  });
}
/** One thing moved to the free spot nearest to (x, y), its middle there; a building keeps a tile from the others. */
function stand(layout: Layout, id: string, x: number, y: number): Layout {
  const item = layout.find((i) => i.id === id)!;
  const { w, h } = spanAt(item), gap = item.kind === 'BUILDING' ? 1 : 0;
  const others = layout.filter((i) => i !== item).map((i) => ({ x: i.x, y: i.y, ...spanAt(i) }));
  let best = { x: item.x, y: item.y }, least = Infinity;
  for (let ty = GRID.buildMin; ty + h - 1 <= GRID.buildMax; ty++) for (let tx = GRID.buildMin; tx + w - 1 <= GRID.buildMax; tx++) {
    const dx = tx + w / 2 - x, dy = ty + h / 2 - y, d = dx * dx + dy * dy;
    if (d >= least || others.some((o) => tx < o.x + o.w + gap && o.x < tx + w + gap && ty < o.y + o.h + gap && o.y < ty + h + gap)) continue;
    best = { x: tx, y: ty }; least = d;
  }
  return layout.map((i) => (i === item ? { ...i, ...best } : i));
}
/** Things moved one after another, each to its own spot. */
const standAll = (layout: Layout, spots: readonly (readonly [id: string, x: number, y: number])[]): Layout =>
  spots.reduce((l, [id, x, y]) => stand(l, id, x, y), layout);

/** Every building but the Command Center so many tiles further out, the outermost first. */
function apart(layout: Layout, tiles: number): Layout {
  const mid = GRID.size / 2;
  const out = layout.filter((i) => i.kind === 'BUILDING' && i.type !== 'COMMAND_CENTER').map((i) => {
    const { w, h } = spanAt(i), dx = i.x + w / 2 - mid, dy = i.y + h / 2 - mid;
    return { id: i.id, dx, dy, far: Math.sqrt(dx * dx + dy * dy) };
  }).sort((a, b) => b.far - a.far);
  return out.reduce((l, { id, dx, dy, far }) => stand(l, id, mid + dx * (1 + tiles / far), mid + dy * (1 + tiles / far)), layout);
}

/** A hangar's ships: so many of a type at a level. */
const hangar = (n: number, ...ships: readonly (readonly [ShipType, level: number, count: number])[]): HeldShips => ({
  buildingId: `fleet_hangar-${String(n)}`,
  ships: ships.flatMap(([ship, level, count]) => Array.from({ length: count }, () => ({ ship, level, hpLost: 0 }))),
});
/** A type on loan, its parts all at one level. */
const loan = (ship: ShipType, level: number, partLevel = 0, ...parts: readonly ModuleId[]): ChallengeShip =>
  ({ ship, level, ...(parts.length > 0 ? { modules: parts.map((id) => ({ id, level: partLevel })) } : {}) });

export const CHALLENGE_BASES: Readonly<Record<ChallengeId, () => Base>> = {
  /** The first one: few guns and a handful of everything at home. */
  OPEN_GATE: () => ({
    ...grown(4, 1),
    held: [hangar(1, ['SWARM', 1, 3], ['BULWARK', 1, 1]), hangar(2, ['SNIPER', 2, 2], ['HUNTER', 2, 2])], formation: 'STANDARD',
    ships: [loan('BULWARK', 3), loan('SHIELD', 3), loan('SNIPER', 1), loan('BOMBER', 3), loan('HUNTER', 3), loan('REPAIR', 3)],
    capsules: { MEND: 2, RAGE: 1 },
  }),
  /** Snipers and Lancers behind a thin front: a slow fleet is shot down on its way to them. */
  GUN_LINE: () => ({
    ...grown(5, 2, (ready) => keep(ready, { BASTION: 2, ALLOY_REFINERY: 2, CRYSTAL_EXTRACTOR: 2 })),
    held: [hangar(1, ['BULWARK', 1, 1], ['SWARM', 1, 1], ['SNIPER', 2, 3]), hangar(2, ['LANCER', 1, 1], ['SNIPER', 1, 1])], formation: 'STANDARD',
    ships: [loan('SHIELD', 4), loan('GUARDIAN', 4), loan('SNIPER', 3), loan('HUNTER', 5, 2, 'POWER_CORE'), loan('ASSASSIN', 2), loan('REPAIR', 3)],
    capsules: { SMOKE: 2, RAGE: 1 },
  }),
  /** A cloud of drones and the Hunters among them: area damage behind a front that holds. */
  SWARM_NEST: () => ({
    ...grown(5, 3, (ready) => keep(ready, { HARPOON: 2, ALLOY_REFINERY: 2, CRYSTAL_EXTRACTOR: 2 })),
    held: [hangar(1, ['SWARM', 1, 3]), hangar(2, ['SWARM', 1, 3]), hangar(3, ['HUNTER', 1, 2])], formation: 'PINCER',
    ships: [loan('BULWARK', 5), loan('SHIELD', 4), loan('BOMBER', 5, 1, 'POWER_CORE'), loan('COLOSSUS', 1), loan('VORTEX', 3, 2, 'POWER_CORE'), loan('REPAIR', 4)],
    capsules: { BLIGHT: 1, MEND: 1 },
  }),
  /** Armour, barriers and menders: what does not break the armour only scratches it. */
  IRON_WALL: () => ({
    ...grown(5, 4, (ready) => keep(ready, { BASTION: 2, HARPOON: 2, ALLOY_REFINERY: 2, CRYSTAL_EXTRACTOR: 2 })),
    held: [hangar(1, ['BULWARK', 2, 2]), hangar(2, ['SHIELD', 2, 1], ['GUARDIAN', 1, 1]), hangar(3, ['REPAIR', 1, 2])], formation: 'FORTRESS',
    ships: [loan('BULWARK', 4), loan('SNIPER', 2), loan('HOOK', 1), loan('LANCER', 4), loan('SHREDDER', 5, 3, 'POWER_CORE'), loan('REPAIR', 3)],
    capsules: { PLASMA: 2, MEND: 1 },
  }),
  /** Nearly nobody at home, every gun round the core: the siege is the fight. */
  BUNKER: () => ({
    ...grown(6, 5, (ready) => standAll(apart(keep(ready, { THORN: 1, BASTION: 2, HARPOON: 2, ALLOY_REFINERY: 2, CRYSTAL_EXTRACTOR: 2 }), 6),
      [['mortar-1', 18, 16], ['mortar-2', 24, 26], ['thorn-1', 24, 16], ['bastion-1', 16, 21], ['bastion-2', 26, 21], ['harpoon-1', 18, 26], ['harpoon-2', 21, 15]])),
    held: [hangar(1, ['SWARM', 1, 2])], formation: 'STANDARD',
    ships: [loan('SHIELD', 4), loan('COLOSSUS', 3), loan('BOMBER', 5, 3, 'POWER_CORE'), loan('LANCER', 4, 3, 'POWER_CORE'), loan('EMP', 3, 3, 'POWER_CORE'), loan('REPAIR', 4)],
    capsules: { BREAKER: 2, SMOKE: 1, MEND: 1 },
  }),
  /** Few guns, a trap on every way in. */
  MINEFIELD: () => ({
    ...grown(7, 6, (ready) => standAll(keep(ready, { THORN: 0, MORTAR: 1, ARC_PYLON: 1, BASTION: 2, HARPOON: 1, ALLOY_REFINERY: 4, CRYSTAL_EXTRACTOR: 4 }), [
      ['plasma_mine-1', 18, 9], ['pulse_spring-1', 21, 9], ['plasma_mine-2', 24, 9],
      ['plasma_mine-3', 33, 18], ['pulse_spring-2', 33, 21], ['emp_trap-1', 33, 25],
      ['plasma_mine-4', 18, 33], ['pulse_spring-3', 21, 33], ['plasma_mine-5', 24, 33],
      ['plasma_mine-6', 9, 18], ['pulse_spring-4', 9, 21], ['emp_trap-2', 9, 25],
    ])),
    held: [hangar(1, ['HUNTER', 2, 2]), hangar(2, ['SNIPER', 2, 1], ['BOMBER', 2, 1])], formation: 'STANDARD',
    ships: [loan('SWARM', 4), loan('BULWARK', 3), loan('MIRROR', 1), loan('SNIPER', 3), loan('SHREDDER', 4), loan('REPAIR', 3)],
    capsules: { MEND: 2, RAGE: 1 },
  }),
  /** A long way from one end to the other: the clock is the enemy. */
  WIDE_CITY: () => ({
    ...grown(6, 7, (ready) => standAll(apart(keep(ready, { THORN: 2, MORTAR: 0, BASTION: 2, ALLOY_REFINERY: 4, CRYSTAL_EXTRACTOR: 4 }), 5),
      [['thorn-1', 9, 21], ['bastion-1', 8, 16], ['harpoon-1', 8, 26], ['thorn-2', 33, 21], ['bastion-2', 34, 16], ['harpoon-2', 34, 26], ['harpoon-3', 30, 21]])),
    held: [hangar(1, ['SNIPER', 2, 2]), hangar(2, ['BULWARK', 2, 1]), hangar(3, ['HUNTER', 2, 2])], formation: 'STANDARD',
    ships: [loan('SWARM', 5, 3, 'REINFORCED_HULL'), loan('GUARDIAN', 4), loan('HUNTER', 4), loan('ASSASSIN', 1), loan('LANCER', 4, 2, 'POWER_CORE'), loan('MIRROR', 2)],
    capsules: { RAGE: 2, SMOKE: 1 },
  }),
  /** The hardest: a strong mixed fleet over strong guns. */
  LAST_STAND: () => ({
    ...grown(7, 8, (ready) => keep(ready, { MORTAR: 2, THORN: 1, ARC_PYLON: 1, BASTION: 3, HARPOON: 2, ALLOY_REFINERY: 2, CRYSTAL_EXTRACTOR: 2, DEUTERIUM_DRILL: 1 })),
    held: [hangar(1, ['BULWARK', 2, 1], ['SNIPER', 2, 2]), hangar(2, ['GUARDIAN', 1, 1]), hangar(3, ['HUNTER', 2, 1])], formation: 'HOOK',
    ships: [
      loan('BULWARK', 5, 3, 'REINFORCED_HULL', 'POWER_CORE'), loan('GUARDIAN', 4, 3, 'REINFORCED_HULL', 'POWER_CORE'), loan('SNIPER', 5, 3, 'POWER_CORE', 'FRACTURE_AMP'),
      loan('HOOK', 3, 3, 'REINFORCED_HULL', 'POWER_CORE'), loan('VORTEX', 3, 3, 'POWER_CORE', 'REINFORCED_HULL'), loan('EMP', 3, 3, 'POWER_CORE', 'REINFORCED_HULL'),
    ],
    capsules: { RAGE: 1, MEND: 1, BREAKER: 1 },
  }),
  /** Most guns on the east side: where to land is half the plan. */
  BACK_DOOR: () => ({
    ...grown(5, 9, (ready) => standAll(keep(ready, { BASTION: 2, HARPOON: 3, ALLOY_REFINERY: 4, CRYSTAL_EXTRACTOR: 4 }),
      [['bastion-1', 31, 14], ['harpoon-1', 31, 20], ['bastion-2', 31, 27], ['harpoon-2', 27, 17], ['harpoon-3', 27, 25], ['mortar-1', 26, 12], ['thorn-1', 35, 17]])),
    held: [hangar(1, ['BULWARK', 3, 1]), hangar(2, ['SNIPER', 2, 2], ['BOMBER', 1, 1]), hangar(3, ['HUNTER', 2, 2])], formation: 'STANDARD',
    ships: [loan('SWARM', 5), loan('MIRROR', 1), loan('SNIPER', 1), loan('BOMBER', 4), loan('SHREDDER', 4, 2, 'POWER_CORE'), loan('REPAIR', 1)],
    capsules: { RAGE: 1, PLASMA: 1 },
  }),
  /** Mortars that reach over half the base: a crowd is one target. */
  SHELL_STORM: () => ({
    ...grown(7, 42, (ready) => standAll(keep(ready, { THORN: 0, ARC_PYLON: 0, MORTAR: 3, BASTION: 2, HARPOON: 1, ALLOY_REFINERY: 3, CRYSTAL_EXTRACTOR: 3 }),
      [['mortar-1', 21, 16], ['mortar-2', 16, 25], ['mortar-3', 26, 25]])),
    held: [hangar(1, ['BOMBER', 1, 2]), hangar(2, ['SHIELD', 1, 1]), hangar(3, ['SNIPER', 1, 1])], formation: 'STANDARD',
    ships: [loan('SHIELD', 4), loan('GUARDIAN', 4), loan('BULWARK', 5), loan('HUNTER', 4), loan('ASSASSIN', 1, 2, 'POWER_CORE'), loan('COLOSSUS', 3)],
    capsules: { MEND: 1, SMOKE: 2 },
  }),
  /** No heavy ship on loan: speed and aim have to do what armour does elsewhere. */
  LIGHT_FLEET: () => ({
    ...grown(6, 59, (ready) => keep(ready, { THORN: 2, MORTAR: 0, BASTION: 2, HARPOON: 1, ALLOY_REFINERY: 3, CRYSTAL_EXTRACTOR: 3 })),
    held: [hangar(1, ['SNIPER', 1, 2]), hangar(2, ['SWARM', 2, 1])], formation: 'PINCER',
    ships: [loan('SWARM', 4, 2, 'REINFORCED_HULL'), loan('SNIPER', 3), loan('BOMBER', 5, 3, 'POWER_CORE'), loan('HUNTER', 4), loan('SHREDDER', 5, 3, 'POWER_CORE'), loan('REPAIR', 5)],
    capsules: { MEND: 2, RAGE: 1 },
  }),
  /** Guardians at home: what is fired from outside a dome stays outside it. */
  UNDER_DOMES: () => ({
    ...grown(6, 28, (ready) => keep(ready, { THORN: 1, MORTAR: 0, BASTION: 1, HARPOON: 2, ALLOY_REFINERY: 3, CRYSTAL_EXTRACTOR: 3 })),
    held: [hangar(1, ['GUARDIAN', 2, 1], ['SNIPER', 2, 1]), hangar(2, ['GUARDIAN', 2, 1]), hangar(3, ['LANCER', 1, 1])], formation: 'FORTRESS',
    ships: [loan('SWARM', 5, 2, 'POWER_CORE'), loan('BULWARK', 4), loan('HUNTER', 4), loan('HOOK', 2), loan('SHREDDER', 4, 2, 'POWER_CORE'), loan('REPAIR', 5)],
    capsules: { PLASMA: 1, MEND: 1, RAGE: 1 },
  }),
  /** Arc Pylons nobody sees until they fire. */
  HIDDEN_FIRE: () => ({
    ...grown(7, 45, (ready) => standAll(keep(ready, { THORN: 0, MORTAR: 1, ARC_PYLON: 2, BASTION: 1, HARPOON: 1, ALLOY_REFINERY: 3, CRYSTAL_EXTRACTOR: 3 }),
      [['arc_pylon-1', 13, 21], ['arc_pylon-2', 29, 21]])),
    held: [hangar(1, ['HUNTER', 2, 1]), hangar(2, ['ASSASSIN', 1, 1])], formation: 'STANDARD',
    ships: [loan('SHIELD', 5), loan('HOOK', 2), loan('SNIPER', 5, 3, 'POWER_CORE'), loan('BOMBER', 5, 1, 'POWER_CORE'), loan('EMP', 3, 3, 'POWER_CORE'), loan('REPAIR', 5)],
    capsules: { SMOKE: 1, BREAKER: 1, MEND: 1 },
  }),
  /** Two halves with the Command Center between them: the clock runs for both. */
  TWIN_FORTS: () => ({
    ...grown(7, 30, (ready) => standAll(keep(ready, { THORN: 2, MORTAR: 2, ARC_PYLON: 0, BASTION: 2, HARPOON: 2, ALLOY_REFINERY: 2, CRYSTAL_EXTRACTOR: 2 }), [
      ['mortar-1', 11, 21], ['thorn-1', 11, 16], ['bastion-1', 7, 18], ['harpoon-1', 7, 24], ['alloy_storage-1', 11, 26], ['crystal_storage-1', 7, 13],
      ['mortar-2', 31, 21], ['thorn-2', 31, 26], ['bastion-2', 35, 24], ['harpoon-2', 35, 18], ['alloy_storage-2', 31, 16], ['crystal_storage-2', 35, 29],
    ])),
    held: [hangar(1, ['SWARM', 1, 1]), hangar(2, ['SHIELD', 2, 1]), hangar(3, ['HUNTER', 1, 1])], formation: 'PINCER',
    ships: [loan('SHIELD', 5), loan('COLOSSUS', 1), loan('HUNTER', 5), loan('BOMBER', 5, 2, 'POWER_CORE'), loan('VORTEX', 3, 2, 'POWER_CORE'), loan('LANCER', 4)],
    capsules: { RAGE: 2, MEND: 1 },
  }),
  /** Assassins at home: they are among the rear ships before the front has met anyone. */
  NIGHT_WATCH: () => ({
    ...grown(7, 47, (ready) => keep(ready, { THORN: 1, MORTAR: 1, ARC_PYLON: 0, BASTION: 1, HARPOON: 1, ALLOY_REFINERY: 3, CRYSTAL_EXTRACTOR: 3 })),
    held: [hangar(1, ['ASSASSIN', 1, 2]), hangar(2, ['SNIPER', 2, 2]), hangar(3, ['BULWARK', 1, 1])], formation: 'HOOK',
    ships: [loan('GUARDIAN', 4), loan('SWARM', 5, 2, 'REINFORCED_HULL'), loan('MIRROR', 2), loan('HUNTER', 4), loan('SHREDDER', 5, 3, 'POWER_CORE'), loan('VORTEX', 3, 3, 'REINFORCED_HULL')],
    capsules: { SMOKE: 1, RAGE: 1, MEND: 1 },
  }),
  /** The hardest of the second eight: a Vortex and an EMP over strong guns. */
  STORM_EYE: () => ({
    ...grown(7, 80, (ready) => keep(ready, { MORTAR: 2, THORN: 1, ARC_PYLON: 1, BASTION: 2, HARPOON: 2, ALLOY_REFINERY: 2, CRYSTAL_EXTRACTOR: 2, DEUTERIUM_DRILL: 1 })),
    held: [hangar(1, ['VORTEX', 1, 1]), hangar(2, ['EMP', 1, 1]), hangar(3, ['BULWARK', 2, 1])], formation: 'STANDARD',
    ships: [
      loan('SHIELD', 5, 3, 'REINFORCED_HULL', 'POWER_CORE'), loan('BOMBER', 5, 3, 'POWER_CORE', 'REINFORCED_HULL'), loan('ASSASSIN', 3, 2, 'POWER_CORE', 'REINFORCED_HULL'),
      loan('LANCER', 3, 3, 'REINFORCED_HULL', 'POWER_CORE'), loan('EMP', 3, 3, 'POWER_CORE', 'REINFORCED_HULL'), loan('REPAIR', 5, 3, 'REINFORCED_HULL'),
    ],
    capsules: { BREAKER: 1, MEND: 1, RAGE: 1 },
  }),
};
