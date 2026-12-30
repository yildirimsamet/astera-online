import { allowedPaces, distance, fleetCount, fleetPace, fleetTravelExact, missionFuel, type Fleet, type FlightModifiers, type MissionPace, type Vec3 } from '@astera/rules';
import { SHIP_TYPES, raidFuelCost, raidMinutes, raidSpeedMult, type TreeLevels } from '@astera/rules/base2d';

/**
 * A FLEET SENT AT A BASE (notebook §11 G5). The galaxy's own rules quote the flight and its fuel, as the server charges
 * them; the sheet adds nothing of its own.
 */
export interface LaunchOrigin {
  position: Vec3;
  /** Ships at home that can fight. */
  ready: Fleet;
  deuterium: number;
  baysFree: number;
  mods: FlightModifiers;
  /** Completed specialisation tree on this base (TUNED_ENGINES, FUEL_RECOVERY). */
  tree?: TreeLevels;
  /** Why the cargo rocket cannot fly, when the client knows (owner 2026-12-04, L10): no pad, or it is still out. */
  rocket?: 'NO_PAD' | 'CAPSULE_AWAY' | null;
  /** Quick first raids left, over an abandoned base only (owner 2026-12-26). */
  quickRaids?: number;
  /** Minutes until the target itself goes: a pirate fleet (owner 2026-12-26). */
  leavesIn?: number;
}
export type LaunchRefusal = 'EMPTY' | 'NO_BAY' | 'NO_FUEL' | 'NO_PAD' | 'CAPSULE_AWAY' | 'LEAVES_FIRST';
export interface BaseLaunch {
  distance: number;
  paces: readonly MissionPace[];
  pace: MissionPace;
  /** One way; home again takes as long. */
  minutes: number;
  /** One of the first raids, flown in a minute (`raidMinutes`): it has one speed. */
  quick: boolean;
  fuel: number;
  /** The same flight at full speed, what a pace is weighed against. */
  full: { minutes: number; fuel: number };
  refusal: LaunchRefusal | null;
}

/** The whole fleet goes, as in CoC; a ship kept home is taken off its card. */
export const wholeFleet = (ready: Fleet): Fleet => Object.fromEntries(SHIP_TYPES.flatMap((s) => ((ready[s] ?? 0) > 0 ? [[s, ready[s]]] : [])));

export function baseLaunchPlan(origin: LaunchOrigin, target: Vec3, sending: Fleet, wanted: MissionPace): BaseLaunch {
  const span = distance(origin.position, target);
  const mods: FlightModifiers = { ...origin.mods, boost: origin.mods.boost * raidSpeedMult(origin.tree) };
  const left = origin.quickRaids ?? 0;
  const any = fleetCount(sending) > 0 && fleetPace(sending, mods) > 0;
  const quick = any && left > 0;
  const paces = quick ? [1 as const] : any ? allowedPaces(span, sending, mods) : [];
  const pace = paces.includes(wanted) ? wanted : 1;
  const at = (p: MissionPace) => any
    ? { minutes: raidMinutes(fleetTravelExact(span, sending, { ...mods, pace: p }), { neutral: true, pace: p, left }), fuel: raidFuelCost(missionFuel(sending, span, 2, 'HOSTILE', p), origin.tree) }
    : { minutes: 0, fuel: 0 };
  const quote = at(pace);
  const refusal = origin.rocket ?? (!any ? 'EMPTY' : origin.baysFree <= 0 ? 'NO_BAY' : quote.fuel > origin.deuterium ? 'NO_FUEL' : origin.leavesIn !== undefined && quote.minutes > origin.leavesIn ? 'LEAVES_FIRST' : null);
  return { distance: span, paces, pace, quick, ...quote, full: at(1), refusal };
}
