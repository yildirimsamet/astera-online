import type { CapsuleCounts, LootTable, SiegeBoosts, StoredResource } from '@astera/rules/base2d';
import { isPlanCommand, type BattleCommand, type BattleCommander, type FleetShip, type Formation, type SiegeLayoutItem } from '@astera/rules/siege2d';
import type { ReplayView } from '../api/v2Schemas.js';
import { beginBattle, chooseSide, scoutSession, type LiveRaid } from './liveRaid.js';

/**
 * A FOUGHT RAID PLAYED AGAIN (notebook §10.7, step 4.8; plan §4.3 rule 8; meydan plan 2026-12-06). The stored
 * inputs (seed, base, defender's formation, held ships, fleet, capsules, every command) go into the same battle the
 * live screen runs, so it ends where the server's own run ended.
 */
export function replaySession(input: {
  raidId: string;
  seed: number;
  layout: SiegeLayoutItem[];
  garrisons: { buildingId: string; ships: FleetShip[] }[];
  formation: Formation;
  fleet: FleetShip[];
  capsules?: CapsuleCounts;
  commands: BattleCommand[];
  silenced?: boolean;
  boosts?: SiegeBoosts;
  attackerCommander?: BattleCommander;
  defenderCommander?: BattleCommander;
  autoCommander?: boolean;
  /** A live battle come back to after a reload (A): its loot and hold, and when it started on this phone's clock. */
  loot?: LootTable;
  hold?: Record<StoredResource, number>;
  startedAt?: number;
}): LiveRaid {
  const s = scoutSession({ raidId: input.raidId, layout: input.layout, fleet: input.fleet, ...(input.capsules ? { capsules: input.capsules } : {}) });
  const plan = input.commands.find(isPlanCommand);
  if (plan) { chooseSide(s, plan.side); s.places = [...plan.places]; }
  s.commands = [...input.commands];
  s.sent = s.commands.length;
  beginBattle(s, {
    seed: input.seed, layout: input.layout, garrisons: input.garrisons, formation: input.formation, silenced: input.silenced ?? false,
    ...(input.boosts ? { boosts: input.boosts } : {}), ...(input.loot ? { loot: input.loot } : {}), ...(input.hold ? { hold: input.hold } : {}),
    ...(input.attackerCommander ? { attackerCommander: input.attackerCommander } : {}),
    ...(input.defenderCommander ? { defenderCommander: input.defenderCommander } : {}),
    ...(input.autoCommander ? { autoCommander: true } : {}),
    ...(input.startedAt !== undefined ? { startedAt: input.startedAt } : {}),
  });
  return s;
}

/** The battle in a stored raid's replay, at its start; null when an older engine fought it. */
export function replayOf(raidId: string, replay: ReplayView): LiveRaid | null {
  if (!replay.replayable || replay.seed === undefined || !replay.layout || !replay.fleet || !replay.commands) return null;
  return replaySession({
    raidId, seed: replay.seed, layout: replay.layout, garrisons: replay.garrisons ?? [], fleet: replay.fleet,
    ...(replay.capsules ? { capsules: replay.capsules } : {}), formation: replay.formation, commands: replay.commands,
    silenced: replay.silenced, ...(replay.boosts ? { boosts: replay.boosts } : {}),
    ...(replay.attackerCommander ? { attackerCommander: replay.attackerCommander } : {}),
    ...(replay.defenderCommander ? { defenderCommander: replay.defenderCommander } : {}),
    ...(replay.autoCommander ? { autoCommander: true } : {}),
  });
}
