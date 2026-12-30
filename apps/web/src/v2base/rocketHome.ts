import type { PendingThread } from '../api/schemas.js';
import type { RaidView } from '../api/v2Schemas.js';
import { rocketPlace } from '../galaxy/cargoRocket.js';
import { rocketAlone } from '../lib/flights.js';

/**
 * WHERE THE CARGO ROCKET IS (owner 2026-12-04, L10). One rule for the base's scene and the launch sheet, mirroring the
 * server's `assertRocketHome`: it flies with every raid, so it is away while one of ours is out or over its target, and
 * rides home on the return. Our own flights count as the galaxy draws them (`rocketPlace`), so the rocket is never on the
 * pad and with a fleet at once (owner 2026-12-08: a raid flying out has no raid row until it gets there).
 */
export type RocketHome = { kind: 'NO_PAD' } | { kind: 'HOME' } | { kind: 'AWAY' } 
  /** `alone`: every ship was lost, and the rocket flies back without one (owner 2026-12-29). */
  | { kind: 'RETURNING'; homeAt: number; alone?: true };

export function rocketHome(hasPad: boolean, raids: readonly RaidView[], now: number, flights: readonly PendingThread[] = []): RocketHome {
  if (!hasPad) return { kind: 'NO_PAD' };
  const mine = raids.filter((r) => r.role === 'ATTACKER');
  const carrying = flights.filter((f) => rocketPlace(f, true) !== null);
  if (mine.some((r) => r.status !== 'RESOLVED' && r.status !== 'TURNED') || carrying.some((f) => f.leg !== 'return')) return { kind: 'AWAY' };
  const homeward = [
    ...mine.flatMap(({ result }) => (result?.homeAt === undefined ? [] : [{ at: Date.parse(result.homeAt), alone: result.survivors?.length === 0 }])),
    ...carrying.map((f) => ({ at: f.arriveAt.getTime(), alone: rocketAlone(f) })),
  ].filter(({ at }) => at > now);
  if (homeward.length === 0) return { kind: 'HOME' };
  return { kind: 'RETURNING', homeAt: Math.max(...homeward.map(({ at }) => at)), ...(homeward.every(({ alone }) => alone) ? { alone: true } : {}) };
}

/** What the launch sheet says about the rocket: no pad, or not home yet (out, or still riding home). */
export function rocketRefusal(home: RocketHome): 'NO_PAD' | 'CAPSULE_AWAY' | null {
  return home.kind === 'NO_PAD' ? 'NO_PAD' : home.kind === 'AWAY' || home.kind === 'RETURNING' ? 'CAPSULE_AWAY' : null;
}
