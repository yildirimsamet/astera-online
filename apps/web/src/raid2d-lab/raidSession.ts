import { SHIP_TYPES, deployMask, type ShipType } from '@astera/rules/base2d';
import {
  createSiege, queueDrops, sampleKm5Base, sampleKm5Garrisons, sampleShips, stepSiege, validateDrops,
  type DropCommand, type DropRefusal, type FleetShip, type SiegeLayoutItem, type SiegeState,
} from '@astera/rules/siege2d';

/**
 * THE `?raid2d=1` LAB SESSION (v2 step 2.12, DF-09): the sample KM 5 base, a mixed fleet, the
 * live siege and the drops made so far. The clock starts at the first drop (CoC) and runs at 30
 * ticks a second; every drop is checked exactly as the server will check it (EN-21).
 */
export interface RaidSession {
  layout: SiegeLayoutItem[];
  mask: Uint8Array;
  fleet: FleetShip[];
  siege: SiegeState;
  drops: DropCommand[];
  selected: ShipType | null;
  /** Elapsed time not yet turned into ticks, in ms × 30. */
  carry: number;
}

const LAB_FLEET: FleetShip[] = [
  ...sampleShips('SWARM', 2, 4), ...sampleShips('SNIPER', 2, 8), ...sampleShips('SHIELD', 2, 4), ...sampleShips('BOMBER', 2, 3),
  ...sampleShips('REPAIR', 1, 1), ...sampleShips('ASSASSIN', 1, 3), ...sampleShips('VORTEX', 1, 2), ...sampleShips('EMP', 1, 2),
];
/** At most a second of catch-up per frame, so a stalled tab does not freeze the page on return. */
const MAX_STEPS_PER_CALL = 30;

export function createRaidSession(): RaidSession {
  const layout = sampleKm5Base();
  const fleet = LAB_FLEET.map((f) => ({ ...f }));
  return {
    layout, mask: deployMask(layout), fleet, drops: [], selected: null, carry: 0,
    siege: createSiege({ layout, garrisons: sampleKm5Garrisons(), seed: 7, reserve: fleet.length }),
  };
}

export function trayOf(s: RaidSession): { ship: ShipType; left: number; level: number }[] {
  return SHIP_TYPES.flatMap((ship) => {
    const all = s.fleet.filter((f) => f.ship === ship);
    if (all.length === 0) return [];
    const used = s.drops.filter((d) => d.ship === ship).length;
    return [{ ship, left: all.length - used, level: all[Math.min(used, all.length - 1)]!.level }];
  });
}

export function selectShip(s: RaidSession, ship: ShipType): void {
  s.selected = ship;
}

/** Drop the chosen ship at a field point (tiles), as the server would allow it. */
export function dropAt(s: RaidSession, x: number, y: number): { ok: true } | { ok: false; code: DropRefusal | 'NO_SHIP_CHOSEN' | 'FINISHED' } {
  if (s.siege.finished) return { ok: false, code: 'FINISHED' };
  if (!s.selected) return { ok: false, code: 'NO_SHIP_CHOSEN' };
  const cmd: DropCommand = { tick: s.siege.tick, ship: s.selected, x, y };
  const checked = validateDrops([...s.drops, cmd], s.fleet, s.mask);
  if (!checked.ok) return { ok: false, code: checked.code };
  s.drops.push(cmd);
  queueDrops(s.siege, [checked.drops[checked.drops.length - 1]!]);
  return { ok: true };
}

export function screenToTile(px: number, py: number, view: { left: number; top: number; tilePx: number }): { x: number; y: number } {
  return { x: (px - view.left) / view.tilePx, y: (py - view.top) / view.tilePx };
}

/** Read through a call: a step can end the battle, which a narrowed property would hide. */
const over = (s: RaidSession): boolean => s.siege.finished;

/** Run the battle for `ms` of real time; returns the ticks stepped. Nothing runs before the first drop. */
export function advanceRaid(s: RaidSession, ms: number): number {
  if (s.drops.length === 0 || s.siege.finished) return 0;
  s.carry += ms * 30;
  let steps = 0;
  while (s.carry >= 1000 && steps < MAX_STEPS_PER_CALL && !over(s)) {
    stepSiege(s.siege);
    s.carry -= 1000;
    steps++;
  }
  if (steps === MAX_STEPS_PER_CALL) s.carry = 0;
  return steps;
}
