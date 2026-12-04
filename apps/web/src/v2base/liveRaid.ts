import { SHIP_TYPES, deployMask, type LootTable, type ShipType, type SiegeBoosts, type StoredResource } from '@astera/rules/base2d';
import {
  createSiege, queueDrops, stepSiege, surrender, validateDrops,
  type DropCommand, type DropRefusal, type FleetShip, type SiegeLayoutItem, type SiegeState,
} from '@astera/rules/siege2d';

/**
 * THE LIVE RAID ON THE PHONE (notebook §10.7, step 4.7a; plan §4.3 rules 4, 5, 7). Scouting shows
 * the base without its traps and hidden defenses; the first drop is the commit, and the server's
 * answer (the seed and the whole base) starts the siege the server will fight again. The clock
 * runs at 30 ticks a second from there; every drop is checked as the server checks it (EN-21) and
 * waits in the outbox for the next checkpoint.
 */
export type LivePhase = 'SCOUT' | 'COMMITTING' | 'LIVE' | 'OVER';
export interface LiveRaid {
  raidId: string;
  phase: LivePhase;
  layout: SiegeLayoutItem[];
  mask: Uint8Array;
  fleet: FleetShip[];
  siege: SiegeState | null;
  drops: DropCommand[];
  /** How many of `drops` the server has been sent. */
  sent: number;
  selected: ShipType | null;
  /** What the base holds to be taken: the whole of it while scouting, each building's share once committed. */
  offer: Record<StoredResource, number> | null;
  loot: LootTable | null;
  /** An EMP holds the base: its guns and barrier are out for the whole battle. */
  silenced: boolean;
  /** Elapsed time not yet turned into ticks, in ms × 30. */
  carry: number;
}

/** At most a second of catch-up per call, so a stalled tab does not freeze the page on return. */
const MAX_STEPS_PER_CALL = 30;

export function scoutSession(input: { raidId: string; layout: SiegeLayoutItem[]; fleet: FleetShip[]; offer?: Record<StoredResource, number>; silenced?: boolean }): LiveRaid {
  return {
    raidId: input.raidId, phase: 'SCOUT', layout: input.layout, mask: deployMask(input.layout), fleet: input.fleet.map((f) => ({ ...f })),
    siege: null, drops: [], sent: 0, selected: null, carry: 0, offer: input.offer ?? null, loot: null, silenced: input.silenced ?? false,
  };
}

export function trayOf(s: LiveRaid): { ship: ShipType; left: number; level: number }[] {
  return SHIP_TYPES.flatMap((ship) => {
    const all = s.fleet.filter((f) => f.ship === ship);
    if (all.length === 0) return [];
    const used = s.drops.filter((d) => d.ship === ship).length;
    return [{ ship, left: all.length - used, level: all[Math.min(used, all.length - 1)]!.level }];
  });
}

export function selectShip(s: LiveRaid, ship: ShipType): void {
  s.selected = ship;
}

export type DropAnswer =
  | { ok: true; commit?: DropCommand }
  | { ok: false; code: DropRefusal | 'NO_SHIP_CHOSEN' | 'FINISHED' };

/**
 * Drop the chosen ship at a field point (tiles). While scouting it is the commit, sent at once; while the server
 * answers, ships keep coming down and fight from the battle's start.
 */
export function dropAt(s: LiveRaid, x: number, y: number): DropAnswer {
  if (s.phase === 'OVER' || s.siege?.finished) return { ok: false, code: 'FINISHED' };
  if (!s.selected) return { ok: false, code: 'NO_SHIP_CHOSEN' };
  const cmd: DropCommand = { tick: s.siege?.tick ?? 0, ship: s.selected, x, y };
  const checked = validateDrops([...s.drops, cmd], s.fleet, s.mask);
  if (!checked.ok) return { ok: false, code: checked.code };
  s.drops.push(cmd);
  if (s.phase === 'SCOUT') {
    s.phase = 'COMMITTING';
    s.sent = s.drops.length;
    return { ok: true, commit: cmd };
  }
  if (s.siege) queueDrops(s.siege, [checked.drops[checked.drops.length - 1]!]);
  return { ok: true };
}

/** The commit was refused: back to scouting, every drop undone. */
export function commitRefused(s: LiveRaid): void {
  s.drops = [];
  s.sent = 0;
  s.phase = 'SCOUT';
}

/** The server's answer to the commit: the whole base (traps and all) and the seed; the siege starts. */
export function beginBattle(s: LiveRaid, battle: { seed: number; layout: SiegeLayoutItem[]; garrisons: { buildingId: string; ships: FleetShip[] }[]; loot?: LootTable; silenced?: boolean; boosts?: SiegeBoosts }): void {
  s.silenced = battle.silenced ?? false;
  s.loot = battle.loot ?? null;
  s.layout = battle.layout;
  s.mask = deployMask(battle.layout);
  s.siege = createSiege({ layout: battle.layout, seed: battle.seed, reserve: s.fleet.length, garrisons: battle.garrisons, silenced: s.silenced, ...(battle.boosts ? { boosts: battle.boosts } : {}) });
  // One put down while the base's hidden guns were still unseen may stand on their ground: it goes back to the tray.
  let checked = validateDrops(s.drops, s.fleet, s.mask);
  while (!checked.ok) {
    s.drops.splice(checked.index, 1);
    checked = validateDrops(s.drops, s.fleet, s.mask);
  }
  queueDrops(s.siege, checked.drops);
  s.phase = 'LIVE';
}

/** Drops the server has not been sent yet; they count as sent from here. */
export function takeOutbox(s: LiveRaid): DropCommand[] {
  const out = s.drops.slice(s.sent);
  s.sent = s.drops.length;
  return out;
}

/** Run the battle for `ms` of real time; returns the ticks stepped. */
export function advanceLive(s: LiveRaid, ms: number): number {
  const siege = s.siege;
  if (s.phase !== 'LIVE' || !siege || s.drops.length === 0) return 0;
  s.carry += ms * 30;
  let steps = 0;
  while (s.carry >= 1000 && steps < MAX_STEPS_PER_CALL && !ended(siege)) {
    stepSiege(siege);
    s.carry -= 1000;
    steps++;
  }
  if (steps === MAX_STEPS_PER_CALL) s.carry = 0;
  return steps;
}

/** Read through a call: a step can end the battle, which a narrowed property would hide. */
const ended = (siege: SiegeState): boolean => siege.finished;

/**
 * The end: what to tell the server. A battle that played itself out ends where the server's own run
 * will; one the attacker stops ends at this tick (surrender).
 */
export function endBattle(s: LiveRaid): { drops: DropCommand[]; endTick?: number } {
  const siege = s.siege;
  const drops = takeOutbox(s);
  s.phase = 'OVER';
  if (!siege || siege.finished) return { drops };
  const endTick = siege.tick;
  surrender(siege);
  stepSiege(siege);
  return { drops, endTick };
}
