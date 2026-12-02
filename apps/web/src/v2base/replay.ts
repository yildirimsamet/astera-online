import type { DropCommand, FleetShip, SiegeLayoutItem } from '@astera/rules/siege2d';
import type { NewsOutcome } from '../game-ui/index.js';
import { beginBattle, scoutSession, type LiveRaid } from './liveRaid.js';

/**
 * A FOUGHT RAID PLAYED AGAIN (notebook §10.7, step 4.8; plan §4.3 rule 8). The stored inputs —
 * seed, base, held ships, fleet, every drop — go into the same siege the live screen runs; with as
 * many ships held back as were dropped, it ends where the server's own run ended.
 */
export function replaySession(input: {
  raidId: string;
  seed: number;
  layout: SiegeLayoutItem[];
  garrisons: { buildingId: string; ships: FleetShip[] }[];
  fleet: FleetShip[];
  commands: DropCommand[];
}): LiveRaid {
  const s = scoutSession({ raidId: input.raidId, layout: input.layout, fleet: input.fleet });
  s.drops = [...input.commands];
  s.sent = s.drops.length;
  beginBattle(s, { seed: input.seed, layout: input.layout, garrisons: input.garrisons });
  if (s.siege) s.siege.reserve = input.commands.length;
  return s;
}

/** How a logged battle went for the reader: an attack is won with a star; a defence with none, lost at three. */
export function logOutcome(e: { role: 'ATTACKER' | 'DEFENDER'; result: { stars?: number | undefined } | null }): NewsOutcome {
  const stars = e.result?.stars ?? 0;
  if (e.role === 'ATTACKER') return stars > 0 ? 'win' : 'loss';
  return stars === 0 ? 'win' : stars === 3 ? 'loss' : 'partial';
}
