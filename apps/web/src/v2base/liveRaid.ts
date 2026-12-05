import {
  CAPSULE_TYPES, SHIP_TYPES, deployMask,
  type CapsuleCounts, type CapsuleType, type LootTable, type ShipType, type SiegeBoosts, type StoredResource,
} from '@astera/rules/base2d';
import {
  createSiege, isCapsuleDrop, queueCapsuleDrops, queueDrops, splitCommands, stepSiege, surrender,
  validateCapsuleDrops, validateDrops,
  type CapsuleDrop, type CapsuleDropRefusal, type DropCommand, type DropRefusal, type FleetShip,
  type SiegeCommand, type SiegeLayoutItem, type SiegeState,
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
  capsules: CapsuleCounts;
  siege: SiegeState | null;
  drops: SiegeCommand[];
  /** How many of `drops` the server has been sent. */
  sent: number;
  selected: ShipType | null;
  selectedCapsule: CapsuleType | null;
  /** What the base holds to be taken: the whole of it while scouting, each building's share once committed. */
  offer: Record<StoredResource, number> | null;
  loot: LootTable | null;
  /** What the cargo rocket carries home (owner 2026-12-04, L10); null when the server did not say. */
  hold: Record<StoredResource, number> | null;
  /** An EMP holds the base: its guns and barrier are out for the whole battle. */
  silenced: boolean;
  /** Elapsed time not yet turned into ticks, in ms × 30. */
  carry: number;
  /** Where each unit stood before the last step, so the picture can run a step behind and blend (`drawnAt`). */
  before: Map<number, { x: number; y: number }>;
}

/** At most a second of catch-up per call, so a stalled tab does not freeze the page on return. */
const MAX_STEPS_PER_CALL = 30;

export function scoutSession(input: {
  raidId: string;
  layout: SiegeLayoutItem[];
  fleet: FleetShip[];
  capsules?: CapsuleCounts;
  offer?: Record<StoredResource, number>;
  hold?: Record<StoredResource, number>;
  silenced?: boolean;
}): LiveRaid {
  return {
    raidId: input.raidId, phase: 'SCOUT', layout: input.layout, mask: deployMask(input.layout), fleet: input.fleet.map((f) => ({ ...f })),
    capsules: { ...input.capsules },
    siege: null, drops: [], sent: 0, selected: null, selectedCapsule: null, carry: 0, before: new Map(), offer: input.offer ?? null, loot: null, hold: input.hold ?? null, silenced: input.silenced ?? false,
  };
}

export function trayOf(s: LiveRaid): { ship: ShipType; left: number; level: number }[] {
  const { ships } = splitCommands(s.drops);
  return SHIP_TYPES.flatMap((ship) => {
    const all = s.fleet.filter((f) => f.ship === ship);
    if (all.length === 0) return [];
    const used = ships.filter((d) => d.ship === ship).length;
    return [{ ship, left: all.length - used, level: all[Math.min(used, all.length - 1)]!.level }];
  });
}

export function capsuleTrayOf(s: LiveRaid): { capsule: CapsuleType; left: number }[] {
  const { capsules } = splitCommands(s.drops);
  return CAPSULE_TYPES.flatMap((capsule) => {
    const total = s.capsules[capsule] ?? 0;
    if (total <= 0) return [];
    const used = capsules.filter((d) => d.capsule === capsule).length;
    return [{ capsule, left: Math.max(0, total - used) }];
  });
}

export function selectShip(s: LiveRaid, ship: ShipType): void {
  s.selected = ship;
  s.selectedCapsule = null;
}

export function selectCapsule(s: LiveRaid, capsule: CapsuleType): void {
  s.selectedCapsule = capsule;
  s.selected = null;
}

export type DropAnswer =
  | { ok: true; commit?: DropCommand; capsule?: CapsuleDrop }
  | { ok: false; code: DropRefusal | CapsuleDropRefusal | 'NO_SHIP_CHOSEN' | 'FINISHED' };

/**
 * Drop the chosen ship or capsule at a field point (tiles). A ship drop while scouting is the commit;
 * a capsule drop is allowed anywhere on the field (no red zone) only after the first ship has dropped.
 */
export function dropAt(s: LiveRaid, x: number, y: number): DropAnswer {
  if (s.phase === 'OVER' || s.siege?.finished) return { ok: false, code: 'FINISHED' };
  const { ships, capsules } = splitCommands(s.drops);
  if (s.selectedCapsule !== null) {
    const firstShipTick = ships[0]?.tick ?? null;
    if (s.phase === 'SCOUT' || firstShipTick === null) return { ok: false, code: 'NOT_COMMITTED' };
    const cmd: CapsuleDrop = { tick: s.siege?.tick ?? firstShipTick, capsule: s.selectedCapsule, x, y };
    const checked = validateCapsuleDrops([...capsules, cmd], s.capsules, firstShipTick);
    if (!checked.ok) return { ok: false, code: checked.code };
    s.drops.push(cmd);
    if (s.siege) queueCapsuleDrops(s.siege, [cmd]);
    return { ok: true, capsule: cmd };
  }
  if (!s.selected) return { ok: false, code: 'NO_SHIP_CHOSEN' };
  const cmd: DropCommand = { tick: s.siege?.tick ?? 0, ship: s.selected, x, y };
  const checked = validateDrops([...ships, cmd], s.fleet, s.mask);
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
export function beginBattle(s: LiveRaid, battle: { seed: number; layout: SiegeLayoutItem[]; garrisons: { buildingId: string; ships: FleetShip[] }[]; loot?: LootTable; hold?: Record<StoredResource, number>; silenced?: boolean; boosts?: SiegeBoosts }): void {
  s.silenced = battle.silenced ?? false;
  if (battle.hold) s.hold = battle.hold;
  s.loot = battle.loot ?? null;
  s.layout = battle.layout;
  s.mask = deployMask(battle.layout);
  s.siege = createSiege({ layout: battle.layout, seed: battle.seed, reserve: s.fleet.length, garrisons: battle.garrisons, silenced: s.silenced, ...(battle.boosts ? { boosts: battle.boosts } : {}) });
  // One put down while the base's hidden guns were still unseen may stand on their ground: it goes back to the tray.
  let parts = splitCommands(s.drops);
  let checked = validateDrops(parts.ships, s.fleet, s.mask);
  while (!checked.ok) {
    const badShip = parts.ships[checked.index];
    const at = s.drops.findIndex((d) => d === badShip);
    if (at >= 0) s.drops.splice(at, 1);
    parts = splitCommands(s.drops);
    checked = validateDrops(parts.ships, s.fleet, s.mask);
  }
  queueDrops(s.siege, checked.drops);
  const checkedCaps = validateCapsuleDrops(parts.capsules, s.capsules, checked.drops[0]?.tick ?? null);
  if (checkedCaps.ok) queueCapsuleDrops(s.siege, checkedCaps.drops);
  else s.drops = s.drops.filter((d) => !isCapsuleDrop(d));
  s.phase = 'LIVE';
}

/** Drops the server has not been sent yet; they count as sent from here. */
export function takeOutbox(s: LiveRaid): SiegeCommand[] {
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
    for (const u of siege.units) if (u.alive) s.before.set(u.idx, { x: u.x, y: u.y });
    stepSiege(siege);
    s.carry -= 1000;
    steps++;
  }
  if (steps === MAX_STEPS_PER_CALL) s.carry = 0;
  return steps;
}

/**
 * Where to draw a unit: the battle steps 30 times a second, so the picture runs one step behind and blends the last two
 * positions by how far into the next step the clock is. A unit with no past is drawn where it is.
 */
export function drawnAt(s: LiveRaid, u: { idx: number; x: number; y: number }): { x: number; y: number } {
  const was = s.before.get(u.idx) ?? u;
  const k = Math.min(1, Math.max(0, s.carry / 1000));
  return { x: was.x + (u.x - was.x) * k, y: was.y + (u.y - was.y) * k };
}

/** Read through a call: a step can end the battle, which a narrowed property would hide. */
const ended = (siege: SiegeState): boolean => siege.finished;

/**
 * The end: what to tell the server. A battle that played itself out ends where the server's own run
 * will; one the attacker stops ends at this tick (surrender).
 */
export function endBattle(s: LiveRaid): { drops: SiegeCommand[]; endTick?: number } {
  const siege = s.siege;
  const drops = takeOutbox(s);
  s.phase = 'OVER';
  if (!siege || siege.finished) return { drops };
  const endTick = siege.tick;
  surrender(siege);
  stepSiege(siege);
  return { drops, endTick };
}
