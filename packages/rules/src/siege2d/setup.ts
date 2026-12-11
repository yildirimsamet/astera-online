import { COC_BUILDINGS, COC_TRAPS } from '../base2d/cocData.generated.js';
import { GRID, spanAt } from '../base2d/grid.js';
import { levelsOf } from '../base2d/settle.js';
import { isAsteraBuilding } from '../base2d/asteraBuildings.js';
import { raisedHp, type SiegeBoosts } from '../base2d/tech.js';
import type { FleetShip } from './drops.js';
import type { SiegeBuilding, SiegeLayoutItem, SiegeState, SiegeTrap } from './types.js';

export const SIEGE = { tickRate: 30, dt: 1 / 30, maxTicks: 180 * 30, size: GRID.size, takeoffTicks: 30 } as const;
/** A hangar sounds its alarm when a raider comes this close (tiles), and SCRAMBLE adds a second of the advance per level. */
export const ALARM_TILES = 10;
export const SCRAMBLE_TILES_PER_SEC = 8;

const isDefense = (b: SiegeLayoutItem): boolean => b.kind === 'BUILDING' && !isAsteraBuilding(b.type) && COC_BUILDINGS[b.type].combat !== undefined;

/** The battlefield at tick 0 from a layout the server has already validated (`validateLayout`). */
export function createSiege(input: {
  layout: readonly SiegeLayoutItem[];
  seed: number;
  reserve?: number;
  /** Ships held in a Garrison Bay or Clan Hangar of the layout, by building id. */
  garrisons?: readonly { buildingId: string; ships: readonly FleetShip[] }[];
  /** An EMP holds the base (owner 2026-12-03): its guns stay silent and its barrier is down for the whole battle. */
  silenced?: boolean;
  /** Research tree boosts (docs/arastirma-agaci-plani-2026-12-06.md): whole percents, see `SiegeBoosts`. */
  boosts?: SiegeBoosts;
  /** Open-space fleet-vs-fleet mode (G9): symmetric targeting across the field, ends when one team is eliminated. */
  openSpace?: boolean;
}): SiegeState {
  const walls = new Float64Array(SIEGE.size * SIEGE.size);
  const wallMaxHp = new Float64Array(SIEGE.size * SIEGE.size);
  const gates = new Uint8Array(SIEGE.size * SIEGE.size);
  const buildings: SiegeBuilding[] = [];
  const traps: SiegeTrap[] = [];
  const boosts = input.boosts ?? {};
  for (const item of input.layout) {
    if (item.kind === 'OBSTACLE' || item.level < 1) continue;
    if (item.kind === 'WALL') {
      const raw = COC_BUILDINGS.ENERGY_WALL.levels[item.level - 1]?.hp ?? 0;
      const hp = raisedHp(raw, boosts.wallHp);
      const tile = item.y * SIEGE.size + item.x;
      walls[tile] = input.silenced ? 0 : hp;
      wallMaxHp[tile] = hp;
      if (item.gate) gates[tile] = 1;
      continue;
    }
    const { w, h } = spanAt(item);
    if (item.kind === 'TRAP') {
      if (COC_TRAPS[item.type].levels[item.level - 1]) {
        traps.push({ idx: traps.length, id: item.id, type: item.type, level: item.level, cx: item.x + w / 2, cy: item.y + h / 2, armed: true });
      }
      continue;
    }
    const defense = isDefense(item);
    const raw = levelsOf(item.type)[item.level - 1]?.hp ?? 0;
    const hp = raisedHp(raw, boosts.buildingHp);
    const hidden = !isAsteraBuilding(item.type) && COC_BUILDINGS[item.type].combat?.hidden === true;
    buildings.push({
      idx: buildings.length, id: item.id, type: item.type, level: item.level, x: item.x, y: item.y, w, h,
      cx: item.x + w / 2, cy: item.y + h / 2, hp, maxHp: hp, alive: true, isDefense: defense,
      cooldown: 0, targetIdx: -1, revealed: !hidden, locked: input.silenced ? SIEGE.maxTicks : 0, slowed: 0,
    });
  }
  const garrisons = (input.garrisons ?? []).flatMap((g) => {
    const b = buildings.find((x) => x.id === g.buildingId);
    return b ? [{ buildingIdx: b.idx, ships: [...g.ships], alarmed: false, launched: 0, nextTick: -1, drops: g.ships.map(() => -1) }] : [];
  });
  const takeoffTicks = boosts.takeoffTicks ?? SIEGE.takeoffTicks;
  return { openSpace: input.openSpace === true, seed: input.seed, tick: 0, finished: false, buildings, walls, wallMaxHp, gates, traps, units: [], countedBuildings: buildings.length, pending: [], pendingCapsules: [], zones: [], nextZoneId: 0, capsulesUsed: {}, firstDropTick: null, drops: 0, reserve: input.reserve ?? 0, garrisons, released: 0, takeoffTicks, boosts, surrendered: false, fields: new Map(), stale: new Set(), defenderFields: new Map(), rebuildsLeft: 2 };
}

/** Wall hit points on a tile (0 when there is none or the tile is off the field). */
export function wallAt(state: SiegeState, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= SIEGE.size || y >= SIEGE.size) return 0;
  return state.walls[y * SIEGE.size + x]!;
}
