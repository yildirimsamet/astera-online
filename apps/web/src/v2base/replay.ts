import type { CapsuleCounts, LootTable, SiegeBoosts, StoredResource } from '@astera/rules/base2d';
import { isPlanCommand, type BattleCommand, type FleetShip, type Formation, type SiegeLayoutItem } from '@astera/rules/siege2d';
import type { NewsOutcome } from '../game-ui/index.js';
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
    ...(input.startedAt !== undefined ? { startedAt: input.startedAt } : {}),
  });
  return s;
}

const SEEN_KEY = 'astera.v2.logSeenAt';
/** When the battle log was last opened on this phone (server time); null: never, or a broken entry. */
export function readLogSeen(): number | null {
  try {
    const at = Number(localStorage.getItem(SEEN_KEY));
    return Number.isFinite(at) && at > 0 ? at : null;
  } catch { return null; }
}
export function writeLogSeen(at: number): void {
  try { localStorage.setItem(SEEN_KEY, String(at)); } catch { /* A blocked store only means the news shows again. */ }
}

/** Defences fought since the log was last opened (`seenAt`; null: never): the log button's news. */
export function unseenDefences(rows: readonly { role: 'ATTACKER' | 'DEFENDER'; resolvedAt: string }[], seenAt: number | null): number {
  return rows.filter((e) => e.role === 'DEFENDER' && (seenAt === null || Date.parse(e.resolvedAt) > seenAt)).length;
}

/** How a logged battle went for the reader: an attack is won with a star; a defence with none, lost at three. */
export function logOutcome(e: { role: 'ATTACKER' | 'DEFENDER'; result: { stars?: number | undefined } | null }): NewsOutcome {
  const stars = e.result?.stars ?? 0;
  if (e.role === 'ATTACKER') return stars > 0 ? 'win' : 'loss';
  return stars === 0 ? 'win' : stars === 3 ? 'loss' : 'partial';
}
