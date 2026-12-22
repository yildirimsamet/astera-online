import type { ShipType } from '../src/base2d/ships.js';
import {
  createBattle, formationPlaces, sampleKm5Base, sampleKm5Garrisons, sampleShips, stepBattle,
  type FleetShip, type SiegeUnit,
} from '../src/siege2d/index.js';
import { DOME } from '../src/siege2d/roles.js';
import { coverValue } from '../src/siege2d/mind/commander.js';
import { roomOf } from '../src/siege2d/ways.js';

/**
 * F6 (docs/savas-zekasi-plani-2026-12-16.md §6): the siege's menders and Guardians watched as the field's are
 * (fleetMetrics.ts), over the sample KM 5 base taken from each of its four sides by fleets with menders and Guardians,
 * on three seeds (one seed's twenty sieges swung the Guardian's figures more than its numbers did). Only the siege is
 * counted: the field before it is fleetMetrics' work.
 */

interface Share { yes: number; all: number }
export interface SiegeMetrics {
  battles: number;
  /** Ticks with two or more menders and two or more ships hurt (under 90 %): all menders on one ship. */
  healHerd: Share;
  /** Mender ticks while a ship of its side in its reach is hurt (under 90 %): it has not mended for more than 2 s. Not
   *  while the hurt are out of its reach: at a base it walks to them (owner 2026-12-17, question 19: ships are one ship
   *  on the field and at a base, so a mender's pace and reach stay; on the field the gate counts any hurt ship). */
  healIdle: Share;
  /** Guardian ticks: the worth under its dome (`coverValue`, ships under another Guardian's dome left out), and the most
   *  a post beside one of its side's ships could hold. */
  guardValue: number; guardValueBest: number;
  /** A Guardian changing the ship its post is set by, that ship still alive; Guardian minutes. */
  wardSwitches: number; guardMinutes: number;
  /** Guardian ticks on its way (over 0.4 of its pace) not striking: its nose over 60° off its flight and not turning to it. */
  guardSideways: Share;
}

const fleetOf = (...parts: [ShipType, number][]): FleetShip[] => parts.flatMap(([ship, n]) => sampleShips(ship, 3, n));
export const SIEGE_METRIC_FLEETS: readonly (readonly [string, FleetShip[]])[] = [
  ['snipers', fleetOf(['SHIELD', 3], ['SNIPER', 12], ['REPAIR', 2], ['BOMBER', 2], ['HUNTER', 1])],
  ['late', fleetOf(['BULWARK', 1], ['SHIELD', 2], ['ASSASSIN', 2], ['HUNTER', 2], ['LANCER', 2], ['VORTEX', 1], ['BOMBER', 1], ['GUARDIAN', 2], ['REPAIR', 2], ['EMP', 1], ['SHREDDER', 1])],
  ['menders', fleetOf(['BULWARK', 3], ['SNIPER', 4], ['REPAIR', 3], ['GUARDIAN', 2], ['SHIELD', 2])],
  ['guards', fleetOf(['SWARM', 4], ['SNIPER', 6], ['GUARDIAN', 3], ['REPAIR', 2], ['BOMBER', 2])],
];
const SIDES = ['N', 'E', 'S', 'W'] as const;
const SEEDS = [1, 2, 3] as const;
const T = 30;
const HURT = 0.9;
/** A mender mends from its reach and a body off (units.ts). */
const BODY = 0.5;

const span = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

export function measureSiege(): SiegeMetrics {
  const m: SiegeMetrics = { battles: 0, healHerd: { yes: 0, all: 0 }, healIdle: { yes: 0, all: 0 }, guardValue: 0, guardValueBest: 0, wardSwitches: 0, guardMinutes: 0, guardSideways: { yes: 0, all: 0 } };
  const add = (s: Share, yes: boolean): void => { s.all++; if (yes) s.yes++; };
  for (const [, fleet] of SIEGE_METRIC_FLEETS) for (const side of SIDES) for (const seed of SEEDS) {
    const b = createBattle({ layout: sampleKm5Base(), seed, fleet, plan: { side, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, held: sampleKm5Garrisons(), formation: 'FORTRESS' });
    const lastMend = new Map<number, number>();
    const lastWard = new Map<number, number>();
    const lastAt = new Map<number, { x: number; y: number; face: number }>();
    while (!b.finished) {
      stepBattle(b);
      if (b.phase !== 'SIEGE') continue;
      const s = b.siege, now = s.tick;
      const mine = s.units.filter((u) => u.alive && u.team === 'ATTACK');
      const menders = mine.filter((u) => u.healer);
      const hurt = mine.filter((u) => !u.healer && u.hp < HURT * u.maxHp);
      const patient = (h: SiegeUnit): number => (h.target?.kind === 'UNIT' ? h.target.idx : -1);
      if (menders.length >= 2 && hurt.length >= 2) add(m.healHerd, new Set(menders.map(patient)).size === 1);
      for (const h of menders) {
        const near = hurt.some((o) => span(o.x, o.y, h.x, h.y) <= h.range + BODY);
        // a mender that mended this tick has its reload whole again
        if (!near || h.cooldown === h.attackTicks || !lastMend.has(h.idx)) lastMend.set(h.idx, now);
        if (near) add(m.healIdle, now - lastMend.get(h.idx)! > 2 * T);
      }
      const guardians = mine.filter((u) => u.escort);
      const under = (g: SiegeUnit, o: SiegeUnit): boolean => span(g.x, g.y, o.x, o.y) <= DOME.radius;
      for (const g of guardians) {
        const from = lastAt.get(g.idx);
        lastAt.set(g.idx, { x: g.x, y: g.y, face: g.face });
        const dx = from ? g.x - from.x : 0, dy = from ? g.y - from.y : 0;
        const way = Math.hypot(dx, dy);
        if (g.target?.kind === 'UNIT' && way * T > 0.4 * g.speed) {
          const off = (face: number): number => (dx * Math.cos(face) + dy * Math.sin(face)) / way;
          add(m.guardSideways, off(g.face) < 0.5 && off(g.face) <= off(from!.face));
        }
        const free = mine.filter((o) => !o.escort && !guardians.some((x) => x !== g && under(x, o)));
        if (free.length === 0) continue;
        const held = (x: number, y: number): number => free.reduce((sum, o) => (span(o.x, o.y, x, y) <= DOME.radius ? sum + coverValue(o) : sum), 0);
        let best = 0;
        for (const o of free) {
          const reach = roomOf(o.ship) + roomOf(g.ship) + 0.6;
          for (let k = 0; k < 8; k++) best = Math.max(best, held(o.x + Math.cos((k * Math.PI) / 4) * reach, o.y + Math.sin((k * Math.PI) / 4) * reach));
        }
        m.guardValue += Math.min(best, held(g.x, g.y));
        m.guardValueBest += best;
        m.guardMinutes += 1 / T / 60;
        const was = lastWard.get(g.idx) ?? -1;
        if (was !== g.ward && was >= 0 && s.units[was]!.alive) m.wardSwitches++;
        lastWard.set(g.idx, g.ward);
      }
    }
    m.battles++;
  }
  return m;
}
