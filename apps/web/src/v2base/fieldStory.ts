import type { ShipType } from '@astera/rules/base2d';
import type { FieldEvent } from '@astera/rules/siege2d';

type Team = 'ATTACK' | 'DEFENSE';
/** One craft on the field; `fleetIdx` is the ship it belongs to (a Swarm is five craft). */
interface Ship { idx: number; ship: ShipType; team: Team; fleetIdx: number; alive: boolean }

/** What the field did, kept tick by tick while it fights (the picture's events skip a catch-up; this does not). */
export interface FieldTally {
  dealt: Record<Team, Partial<Record<ShipType, number>>>;
  blocked: Record<Team, number>;
  /** Ships lost, counted as their cards count them: a Swarm falls once, with its last craft. */
  downs: { tick: number; team: Team; ship: ShipType; fleetIdx: number }[];
  overloads: { tick: number; team: Team }[];
  /** Damage each side's armour shrugged off (DEFLECT), and dealt by its dying ships' shrapnel (Faz 4). */
  deflected: Record<Team, number>;
  shrapnel: Record<Team, number>;
  /** Each ship type's part (owner 2026-12-17), and who struck each ship last (its fall is theirs). */
  deeds: Record<Team, Partial<Record<ShipType, Deeds>>>;
  lastBy: Record<number, number>;
}

/** What a ship type of a side did on the field: harm done and taken, hull mended, rounds stopped, harm shrugged off, ships finished. */
export interface Deeds { dealt: number; taken: number; healed: number; blocked: number; absorbed: number; kills: number }

/** The battle's report card for one side (savaş kalbi §5.3): who hurt most, what its Shields stopped, what decided it. */
export interface FieldStory {
  top: { ship: ShipType; amount: number } | null;
  blocked: number;
  deflected: number;
  shrapnel: number;
  /** The 3 s a side lost the most ships (2 or more), when it began, the type if they were all of one, and if a Shield of theirs fell just before. */
  moment: { tick: number; team: Team; ship: ShipType | null; lost: number; overload: boolean } | null;
}

const TICKS = 30;
const WINDOW = 3 * TICKS;
/** A Shield down this long before the losses began is part of the moment. */
const BEFORE = 2 * TICKS;

export const newTally = (): FieldTally => ({ dealt: { ATTACK: {}, DEFENSE: {} }, blocked: { ATTACK: 0, DEFENSE: 0 }, downs: [], overloads: [],
  deflected: { ATTACK: 0, DEFENSE: 0 }, shrapnel: { ATTACK: 0, DEFENSE: 0 }, deeds: { ATTACK: {}, DEFENSE: {} }, lastBy: {} });

const NONE: Deeds = { dealt: 0, taken: 0, healed: 0, blocked: 0, absorbed: 0, kills: 0 };
/** Adds `n` to one of a ship's type's deeds. */
function credit(t: FieldTally, u: Ship | undefined, key: keyof Deeds, n: number): void {
  if (!u) return;
  const d = t.deeds[u.team][u.ship] ??= { ...NONE };
  d[key] += n;
}

/** Each ship type's part for `team`. */
export const deedsOf = (t: FieldTally, team: Team): Partial<Record<ShipType, Deeds>> => t.deeds[team];

export function tallyField(t: FieldTally, tick: number, events: readonly FieldEvent[], ships: readonly Ship[]): void {
  const of = (idx: number): Ship | undefined => ships.find((s) => s.idx === idx);
  for (const e of events) {
    if (e.kind === 'HIT') {
      const by = of(e.by);
      if (by) t.dealt[by.team][by.ship] = (t.dealt[by.team][by.ship] ?? 0) + e.amount;
      credit(t, by, 'dealt', e.amount);
      credit(t, of(e.to), 'taken', e.amount);
      t.lastBy[e.to] = e.by;
    } else if (e.kind === 'HEAL') {
      credit(t, of(e.by), 'healed', e.amount);
    } else if (e.kind === 'BLOCK') {
      const wall = of(e.to);
      if (wall) t.blocked[wall.team]++;
      credit(t, wall, 'blocked', 1);
    } else if (e.kind === 'DOWN') {
      const u = of(e.to);
      if (!u || ships.some((s) => s.alive && s.team === u.team && s.fleetIdx === u.fleetIdx)) continue;
      if (t.downs.some((d) => d.team === u.team && d.fleetIdx === u.fleetIdx)) continue;   // two last craft in one tick
      t.downs.push({ tick, team: u.team, ship: u.ship, fleetIdx: u.fleetIdx });
      const last = t.lastBy[e.to];
      if (last !== undefined) credit(t, of(last), 'kills', 1);
    } else if (e.kind === 'DEFLECT') {
      const wall = of(e.to);
      if (wall) t.deflected[wall.team] += e.absorbed;
      credit(t, wall, 'absorbed', e.absorbed);
    } else if (e.kind === 'SHRAPNEL') {
      // A burst's hits come in the same tick, from the dead ship: it fires nothing else once dead.
      const by = of(e.by);
      if (by) t.shrapnel[by.team] += events.reduce((n, h) => n + (h.kind === 'HIT' && h.by === e.by ? h.amount : 0), 0);
    } else if (e.kind === 'OVERLOAD') {
      const u = of(e.to);
      if (u) t.overloads.push({ tick, team: u.team });
    }
  }
}

export function storyOf(t: FieldTally, team: Team): FieldStory {
  const dealt = Object.entries(t.dealt[team]) as [ShipType, number][];
  const best = dealt.reduce<[ShipType, number] | null>((a, d) => (a === null || d[1] > a[1] ? d : a), null);
  return { top: best && { ship: best[0], amount: Math.round(best[1]) }, blocked: t.blocked[team],
    deflected: Math.round(t.deflected[team]), shrapnel: Math.round(t.shrapnel[team]), moment: momentOf(t) };
}

function momentOf(t: FieldTally): FieldStory['moment'] {
  let found: FieldStory['moment'] = null;
  for (const start of t.downs) {
    const lost = t.downs.filter((d) => d.team === start.team && d.tick >= start.tick && d.tick < start.tick + WINDOW);
    if (lost.length < 2 || (found && lost.length <= found.lost)) continue;
    const ship = lost.every((d) => d.ship === start.ship) ? start.ship : null;
    const overload = t.overloads.some((o) => o.team === start.team && o.tick <= start.tick && o.tick >= start.tick - BEFORE);
    found = { tick: start.tick, team: start.team, ship, lost: lost.length, overload };
  }
  return found;
}
