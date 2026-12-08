import type { PendingThread } from '../api/schemas.js';
import type { RaidView } from '../api/v2Schemas.js';
import { rocketPlace } from '../galaxy/cargoRocket.js';

/**
 * WHERE THE CARGO ROCKET IS (owner 2026-12-04, L10). One rule for the base's scene and the launch sheet, mirroring the
 * server's `assertRocketHome`: it flies with every raid, so it is away while one of ours is out or over its target, and
 * rides home on the return. Our own flights count as the galaxy draws them (`rocketPlace`), so the rocket is never on the
 * pad and with a fleet at once (owner 2026-12-08: a raid flying out has no raid row until it gets there).
 */
export type RocketHome = { kind: 'NO_PAD' } | { kind: 'HOME' } | { kind: 'AWAY' } | { kind: 'RETURNING'; homeAt: number };

export function rocketHome(hasPad: boolean, raids: readonly RaidView[], now: number, flights: readonly PendingThread[] = []): RocketHome {
  if (!hasPad) return { kind: 'NO_PAD' };
  const mine = raids.filter((r) => r.role === 'ATTACKER');
  const carrying = flights.filter((f) => rocketPlace(f, true) !== null);
  if (mine.some((r) => r.status !== 'RESOLVED' && r.status !== 'TURNED') || carrying.some((f) => f.leg !== 'return')) return { kind: 'AWAY' };
  const homeAts = [
    ...mine.flatMap((r) => (r.result?.homeAt === undefined ? [] : [Date.parse(r.result.homeAt)])),
    ...carrying.map((f) => f.arriveAt.getTime()),
  ].filter((at) => at > now);
  return homeAts.length > 0 ? { kind: 'RETURNING', homeAt: Math.max(...homeAts) } : { kind: 'HOME' };
}

/** What the launch sheet says about the rocket: no pad, or not home yet (out, or still riding home). */
export function rocketRefusal(home: RocketHome): 'NO_PAD' | 'CAPSULE_AWAY' | null {
  return home.kind === 'NO_PAD' ? 'NO_PAD' : home.kind === 'AWAY' || home.kind === 'RETURNING' ? 'CAPSULE_AWAY' : null;
}
