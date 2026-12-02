import { shipCanFight, type BaseDoc, type ShipType } from '@astera/rules/base2d';
import type { RaidView } from '../api/v2Schemas.js';

/**
 * A RAID'S CLOCK ON THE PHONE (notebook §10.7, step 4.6; plan §4.3). Flight → orbit (10 min to
 * attack) → scout and live fight → flight home. Each leg is timed from the server's own times; a leg
 * whose clock has run out is `due`, and the phone asks the server again (it moves raids on read).
 */
export type RaidPhase = 'FLYING' | 'ORBIT' | 'SCOUTING' | 'FIGHTING' | 'RESOLVED' | 'RETURNING' | 'DONE';
export interface RaidStatus {
  id: string;
  role: RaidView['role'];
  phase: RaidPhase;
  endsAt: number | null;
  totalMs: number;
  due: boolean;
  canAbort: boolean;
  canAttack: boolean;
}

/** Plan §4.3-2: the fleet waits 10 minutes in orbit for the order. */
const ORBIT_MS = 10 * 60_000;
const at = (s: string | null): number | null => (s === null ? null : Date.parse(s));

export function raidStatus(raid: RaidView, now: number): RaidStatus {
  const flight = raid.flightSec * 1000;
  const mine = raid.role === 'ATTACKER';
  const leg = ((): Pick<RaidStatus, 'phase' | 'endsAt' | 'totalMs'> => {
    switch (raid.status) {
      case 'IN_FLIGHT': return { phase: 'FLYING', endsAt: at(raid.arrivesAt), totalMs: flight };
      case 'ORBIT_READY': return { phase: 'ORBIT', endsAt: at(raid.orbitExpiresAt), totalMs: ORBIT_MS };
      case 'SCOUTING': return { phase: 'SCOUTING', endsAt: null, totalMs: 0 };
      case 'ACTIVE': return { phase: 'FIGHTING', endsAt: null, totalMs: 0 };
      case 'RESOLVED': return { phase: 'RESOLVED', endsAt: null, totalMs: 0 };
      case 'RETURNING': return { phase: 'RETURNING', endsAt: at(raid.returnArrivesAt), totalMs: flight };
      case 'COMPLETED':
      case 'ABORTED': return { phase: 'DONE', endsAt: null, totalMs: 0 };
    }
  })();
  return {
    id: raid.id, role: raid.role, ...leg,
    due: leg.endsAt !== null && now >= leg.endsAt,
    canAbort: mine && (leg.phase === 'FLYING' || leg.phase === 'ORBIT' || leg.phase === 'SCOUTING'),
    canAttack: mine && leg.phase === 'ORBIT',
  };
}

/** When to ask the server again: the soonest leg end still ahead. */
export function nextRefresh(raids: readonly RaidView[], now: number): number | null {
  const ends = raids.map((r) => raidStatus(r, now).endsAt).filter((e): e is number => e !== null && e > now);
  return ends.length > 0 ? Math.min(...ends) : null;
}

/** The commander's own raid still under way (one at a time). */
export function myRaid(raids: readonly RaidView[]): RaidView | null {
  return raids.find((r) => r.role === 'ATTACKER' && r.status !== 'COMPLETED' && r.status !== 'ABORTED') ?? null;
}

const COMING: readonly RaidView['status'][] = ['IN_FLIGHT', 'ORBIT_READY', 'SCOUTING', 'ACTIVE'];

/** The first fleet on its way to or over the commander's base. */
export function incomingAlarm(raids: readonly RaidView[], now: number): RaidStatus | null {
  const r = raids.find((x) => x.role === 'DEFENDER' && COMING.includes(x.status));
  return r ? raidStatus(r, now) : null;
}

/** How many of each type stand in the army able to fight (a ship at 95 % lost stays home). */
export function readyShips(doc: BaseDoc): Partial<Record<ShipType, number>> {
  const out: Partial<Record<ShipType, number>> = {};
  for (const s of doc.army) if (shipCanFight(s)) out[s.ship] = (out[s.ship] ?? 0) + 1;
  return out;
}
