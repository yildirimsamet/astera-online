import type { RaidView } from '../api/v2Schemas.js';

/**
 * WHERE THE CARGO ROCKET IS (owner 2026-12-04, L10). One rule for the base's scene and the launch sheet, mirroring the
 * server's `assertRocketHome`: it flies with every raid, so it is away while one of ours is out or over its target, and
 * rides home on the return.
 */
export type RocketHome = { kind: 'NO_PAD' } | { kind: 'HOME' } | { kind: 'AWAY' } | { kind: 'RETURNING'; homeAt: number };

export function rocketHome(hasPad: boolean, raids: readonly RaidView[], now: number): RocketHome {
  if (!hasPad) return { kind: 'NO_PAD' };
  const mine = raids.filter((r) => r.role === 'ATTACKER');
  if (mine.some((r) => r.status !== 'RESOLVED' && r.status !== 'TURNED')) return { kind: 'AWAY' };
  const homeAts = mine.flatMap((r) => (r.result?.homeAt === undefined ? [] : [Date.parse(r.result.homeAt)])).filter((at) => at > now);
  return homeAts.length > 0 ? { kind: 'RETURNING', homeAt: Math.max(...homeAts) } : { kind: 'HOME' };
}

/** What the launch sheet says about the rocket: no pad, or not home yet (out, or still riding home). */
export function rocketRefusal(home: RocketHome): 'NO_PAD' | 'CAPSULE_AWAY' | null {
  return home.kind === 'NO_PAD' ? 'NO_PAD' : home.kind === 'AWAY' || home.kind === 'RETURNING' ? 'CAPSULE_AWAY' : null;
}
