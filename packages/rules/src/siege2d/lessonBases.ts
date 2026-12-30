import type { LayoutItem } from '../base2d/doc.js';
import { spanOf, type BaseBuildingType } from '../base2d/grid.js';
import type { ShipType } from '../base2d/ships.js';
import type { HeldShips } from './battle.js';
import type { FleetShip } from './drops.js';
import type { LessonId, LessonSetup } from './lessons.js';

/**
 * THE BASES OF THE TEACHING BATTLES (v2 growth phase 11). Each is small and set by hand, so that its shape alone shows what
 * beats the player there (LD-01, LD-03); one idea each, the last one all of them (DF-10). `tools/lesson-difficulty.ts`
 * measures them and test/siege2d-lessons.test.ts holds the bounds: a lesson that leaves them is built anew here, never
 * mended in the battle's rules.
 */
type Base = Omit<LessonSetup, 'id'>;
type Spot = readonly [type: BaseBuildingType, level: number, cx: number, cy: number];

/** Buildings by their middles, numbered type by type as a ready base numbers them. */
function built(...spots: readonly Spot[]): LayoutItem[] {
  const count = new Map<BaseBuildingType, number>();
  return spots.map(([type, level, cx, cy]) => {
    const n = (count.get(type) ?? 0) + 1, { w, h } = spanOf(type);
    count.set(type, n);
    return { id: type === 'COMMAND_CENTER' ? 'cc' : `${type.toLowerCase()}-${String(n)}`, kind: 'BUILDING', type, level, x: Math.round(cx - w / 2), y: Math.round(cy - h / 2) };
  });
}
type Kind = readonly [ship: ShipType, level: number, count: number];
const ships = (...kinds: readonly Kind[]): FleetShip[] => kinds.flatMap(([ship, level, n]) => Array.from({ length: n }, (): FleetShip => ({ ship, level, hpLost: 0 })));
const hangar = (n: number, ...kinds: readonly Kind[]): HeldShips => ({ buildingId: `fleet_hangar-${String(n)}`, ships: ships(...kinds) });

/** Four guns side by side: a heap that no other gun helps. */
const heap = (y: number, level: number): Spot[] => [['BASTION', level, 16, y], ['HARPOON', level, 20, y], ['BASTION', level, 24, y], ['HARPOON', level, 28, y]];

export const LESSON_BASES: Readonly<Record<LessonId, () => Base>> = {
  /** Every gun in two heaps, south and north; nothing looks east or west. */
  TWO_BATTERIES: () => ({
    km: 7, seed: 1, formation: 'STANDARD', held: [], capsules: {},
    layout: built(
      ['COMMAND_CENTER', 3, 21, 21], ...heap(35, 5), ...heap(7, 5),
      ['ALLOY_STORAGE', 3, 14, 19], ['CRYSTAL_STORAGE', 3, 28, 19], ['ALLOY_REFINERY', 3, 14, 23], ['CRYSTAL_EXTRACTOR', 3, 28, 23],
      ['ALLOY_REFINERY', 3, 9, 21], ['CRYSTAL_EXTRACTOR', 3, 33, 21], ['ALLOY_REFINERY', 3, 9, 17], ['CRYSTAL_EXTRACTOR', 3, 33, 17],
      ['ALLOY_REFINERY', 3, 9, 25], ['CRYSTAL_EXTRACTOR', 3, 33, 25],
    ),
    fleet: ships(['HUNTER', 2, 4], ['SWARM', 2, 2]),
  }),
  /** A cloud of small guns: each blow is weak, and there are very many, all for whoever is met first. */
  HAIL: () => ({
    km: 7, seed: 2, formation: 'STANDARD', capsules: {},
    layout: built(['COMMAND_CENTER', 1, 21, 24], ['FLEET_HANGAR', 1, 16, 20], ['FLEET_HANGAR', 1, 26, 20], ['ALLOY_REFINERY', 1, 15, 25], ['CRYSTAL_EXTRACTOR', 1, 27, 25]),
    held: [hangar(1, ['SWARM', 3, 6]), hangar(2, ['SWARM', 3, 6])],
    fleet: ships(['BULWARK', 3, 4], ['SWARM', 3, 3]),
  }),
  /** Walls of armour, and behind them the ships that mend them. */
  MENDERS: () => ({
    km: 7, seed: 2, formation: 'STANDARD', capsules: {},
    layout: built(['COMMAND_CENTER', 1, 21, 21], ['FLEET_HANGAR', 1, 14, 16], ['FLEET_HANGAR', 1, 28, 16], ['ALLOY_REFINERY', 1, 14, 27], ['CRYSTAL_EXTRACTOR', 1, 28, 27]),
    held: [hangar(1, ['BULWARK', 3, 3]), hangar(2, ['REPAIR', 4, 3])],
    fleet: ships(['BULWARK', 2, 2], ['SNIPER', 2, 5]),
  }),
  /** One tower in the middle of stores that take long to fall. */
  LONE_TOWER: () => ({
    km: 9, seed: 2, formation: 'STANDARD', held: [], capsules: {},
    layout: built(
      ['HARPOON', 8, 19, 21], ['COMMAND_CENTER', 6, 24, 21],
      ['ALLOY_STORAGE', 9, 21, 14], ['CRYSTAL_STORAGE', 9, 21, 28], ['ALLOY_STORAGE', 9, 13, 21], ['CRYSTAL_STORAGE', 9, 14, 15],
      ['ALLOY_STORAGE', 9, 14, 27], ['CRYSTAL_STORAGE', 9, 27, 15], ['LAUNCH_PAD', 7, 27, 27],
    ),
    fleet: ships(['SWARM', 2, 5]),
  }),
  /** Four guns close together: whoever fights there needs a second breath and a third, neither too soon nor too late. */
  CAULDRON: () => ({
    km: 7, seed: 2, formation: 'STANDARD', held: [], capsules: { MEND: 2 },
    layout: built(
      ['HARPOON', 5, 19, 19], ['HARPOON', 3, 23, 19], ['HARPOON', 4, 19, 23], ['HARPOON', 4, 23, 23],
      ['COMMAND_CENTER', 1, 21, 12], ['ALLOY_REFINERY', 1, 12, 21], ['CRYSTAL_EXTRACTOR', 1, 30, 21], ['ALLOY_STORAGE', 1, 21, 30],
    ),
    fleet: ships(['BULWARK', 4, 7]),
  }),
  /** Small and whole: guns heaped on two sides, a home fleet with menders, one gun by the centre, a capsule to spend. */
  STRONGHOLD: () => ({
    km: 7, seed: 2, formation: 'STANDARD', capsules: { MEND: 1 },
    layout: built(
      ['COMMAND_CENTER', 1, 21, 26], ['HARPOON', 6, 21, 21], ['FLEET_HANGAR', 2, 13, 16], ['FLEET_HANGAR', 2, 29, 16],
      ['BASTION', 4, 16, 36], ['HARPOON', 4, 20, 36], ['BASTION', 4, 24, 36], ['MORTAR', 1, 28, 36], ['BASTION', 4, 16, 6], ['HARPOON', 4, 20, 6], ['BASTION', 4, 24, 6],
      ['ALLOY_STORAGE', 2, 14, 21], ['CRYSTAL_STORAGE', 2, 28, 21], ['ALLOY_REFINERY', 2, 8, 19], ['CRYSTAL_EXTRACTOR', 2, 34, 19], ['ALLOY_REFINERY', 2, 8, 24], ['CRYSTAL_EXTRACTOR', 2, 34, 24],
    ),
    held: [hangar(1, ['SWARM', 2, 7], ['BULWARK', 3, 2]), hangar(2, ['REPAIR', 4, 3])],
    fleet: ships(['BULWARK', 3, 3], ['HUNTER', 3, 4], ['SNIPER', 3, 6]),
  }),
};
