import { isCommanderHull, type CommanderHull, type ShipType } from '@astera/rules/base2d';
import type { FieldEvent, SiegeEvent, SiegeState } from '@astera/rules/siege2d';

type Team = 'ATTACK' | 'DEFENSE';
/** Who the story names: a ship type, or a Commander Ship by its hull (its `ship` is only the one it borrows its moves from). */
export type Fighter = ShipType | CommanderHull;
const fighter = (u: { ship: ShipType; commander?: CommanderHull }): Fighter => u.commander ?? u.ship;
/** One craft on the field; `fleetIdx` is the ship it belongs to (a Swarm is three craft). */
interface Ship { idx: number; ship: ShipType; commander?: CommanderHull; team: Team; fleetIdx: number; alive: boolean }

/** What felled a ship: another ship (its number in the battle), or a building or a trap of the base (its id). */
export interface Striker { type: Fighter | SiegeState['buildings'][number]['type'] | SiegeState['traps'][number]['type']; id: number | string }
/** A ship lost: `idx`, its last craft's number; `siege`, it fell in the base and not on the field; `by`, null when nothing struck it. */
export interface Down { tick: number; team: Team; ship: Fighter; fleetIdx: number; idx: number; siege: boolean; by: Striker | null }

/** What the field did, kept tick by tick while it fights (the picture's events skip a catch-up; this does not). */
export interface FieldTally {
  dealt: Record<Team, Partial<Record<Fighter, number>>>;
  blocked: Record<Team, number>;
  /** Ships lost, on the field and in the siege, counted as their cards count them: a Swarm falls once, with its last craft. */
  downs: Down[];
  overloads: { tick: number; team: Team }[];
  /** Damage each side's armour shrugged off (DEFLECT), and dealt by its dying ships' shrapnel (Faz 4). */
  deflected: Record<Team, number>;
  shrapnel: Record<Team, number>;
  /** Each ship type's part (owner 2026-12-17), and who struck each ship last (its fall is theirs). */
  deeds: Record<Team, Partial<Record<Fighter, Deeds>>>;
  lastBy: Record<number, number>;
}

/** What a ship type of a side did on the field: harm done and taken, hull mended, rounds stopped, harm shrugged off, ships finished. */
export interface Deeds { dealt: number; taken: number; healed: number; blocked: number; absorbed: number; kills: number }

/** The battle's report card for one side (savaş kalbi §5.3): who hurt most, what its Shields stopped, what decided it. */
export interface FieldStory {
  top: { ship: Fighter; amount: number } | null;
  blocked: number;
  deflected: number;
  shrapnel: number;
  /**
   * The 3 s a side lost the most ships (2 or more), when it began, the type if they were all of one, if a Shield of theirs
   * fell just before, and the type that felled the most of them.
   */
  moment: { tick: number; team: Team; ship: Fighter | null; lost: number; overload: boolean; by: Striker['type'] | null } | null;
}

const TICKS = 30;
export const WINDOW = 3 * TICKS;
/** A Shield down this long before the losses began is part of the moment. */
const BEFORE = 2 * TICKS;

export const newTally = (): FieldTally => ({ dealt: { ATTACK: {}, DEFENSE: {} }, blocked: { ATTACK: 0, DEFENSE: 0 }, downs: [], overloads: [],
  deflected: { ATTACK: 0, DEFENSE: 0 }, shrapnel: { ATTACK: 0, DEFENSE: 0 }, deeds: { ATTACK: {}, DEFENSE: {} }, lastBy: {} });

const NONE: Deeds = { dealt: 0, taken: 0, healed: 0, blocked: 0, absorbed: 0, kills: 0 };
/** Adds `n` to one of a ship's type's deeds. */
function credit(t: FieldTally, u: Ship | undefined, key: keyof Deeds, n: number): void {
  if (!u) return;
  const d = t.deeds[u.team][fighter(u)] ??= { ...NONE };
  d[key] += n;
}

/** Each ship type's part for `team`. */
export const deedsOf = (t: FieldTally, team: Team): Partial<Record<Fighter, Deeds>> => t.deeds[team];

export function tallyField(t: FieldTally, tick: number, events: readonly FieldEvent[], ships: readonly Ship[]): void {
  const of = (idx: number): Ship | undefined => ships.find((s) => s.idx === idx);
  for (const e of events) {
    if (e.kind === 'HIT') {
      const by = of(e.by);
      if (by) t.dealt[by.team][fighter(by)] = (t.dealt[by.team][fighter(by)] ?? 0) + e.amount;
      credit(t, by, 'dealt', e.amount);
      credit(t, of(e.to), 'taken', e.amount);
      t.lastBy[e.to] = e.by;
    } else if (e.kind === 'TETHER') {
      // The share of a hit on the ship it is tethered to: its shooter's too, unless it was struck itself in this step.
      const by = t.lastBy[e.from];
      if (by !== undefined && !events.some((h) => h.kind === 'HIT' && h.to === e.to)) t.lastBy[e.to] = by;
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
      const last = t.lastBy[e.to], by = last === undefined ? undefined : of(last);
      t.downs.push({ tick, team: u.team, ship: fighter(u), fleetIdx: u.fleetIdx, idx: u.idx, siege: false, by: by ? { type: fighter(by), id: by.idx } : null });
      credit(t, by, 'kills', 1);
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

/** The parts of a siege its losses and deeds are read from. */
interface Siege {
  units: readonly (Pick<SiegeState['units'][number], 'idx' | 'team' | 'ship' | 'drop' | 'alive' | 'down' | 'barrierMax' | 'struckBy'> & Partial<Pick<SiegeState['units'][number], 'commander' | 'x' | 'y' | 'mends'>>)[];
  buildings: readonly Pick<SiegeState['buildings'][number], 'id' | 'type'>[];
  traps: readonly Pick<SiegeState['traps'][number], 'id' | 'type'>[];
  events?: readonly SiegeEvent[];
}
export interface SiegeBefore {
  alive: readonly boolean[];
  down: readonly number[];
  mends: readonly (Siege['units'][number]['mends'])[];
}
/** What a step of the siege changes that tells its losses, taken before the step. */
export const siegeBefore = (s: Siege): SiegeBefore => ({
  alive: s.units.map((u) => u.alive),
  down: s.units.map((u) => u.down),
  mends: s.units.map((u) => u.mends),
});

/** Adds `n` to one of a siege ship's type's deeds. */
function creditUnit(t: FieldTally, u: Siege['units'][number] | undefined, key: keyof Deeds, n: number): void {
  if (!u || n <= 0) return;
  const d = t.deeds[u.team][fighter(u)] ??= { ...NONE };
  d[key] += n;
}

/** Counts losses, barrier breaks, healing and Phase 2 siege events (HIT/BLOCK/SHRAPNEL) so reports work even without a home fleet. */
export function tallySiege(t: FieldTally, tick: number, was: SiegeBefore, s: Siege): void {
  for (const u of s.units) {
    // `u.mends` persists on the healer unit across idle ticks; credit only when `actHealer` writes a fresh array this tick.
    if (u.mends && u.mends.length > 0 && u.mends !== was.mends[u.idx]) {
      let healed = 0;
      for (const m of u.mends) healed += m.amount;
      creditUnit(t, u, 'healed', healed);
    }
    if (u.barrierMax > 0 && was.down[u.idx] === 0 && u.down > 0) t.overloads.push({ tick, team: u.team });
    if (u.alive || !was.alive[u.idx]) continue;
    if (s.units.some((o) => o.alive && o.team === u.team && o.drop === u.drop) || t.downs.some((d) => d.team === u.team && d.fleetIdx === u.drop)) continue;
    t.downs.push({ tick, team: u.team, ship: fighter(u), fleetIdx: u.drop, idx: u.idx, siege: true, by: strikerOf(u, s) });
  }
  if (!s.events || s.events.length === 0) return;
  let wreck: Siege['units'][number] | undefined;
  for (const e of s.events) {
    if (e.kind === 'SHRAPNEL') {
      wreck = s.units[e.by];
    } else if (e.kind === 'HIT') {
      const torn = e.by === null && wreck?.x === e.x && wreck.y === e.y ? wreck : undefined;
      const by = torn ?? (e.by?.kind === 'UNIT' ? s.units[e.by.idx] : undefined);
      if (by && e.amount > 0) {
        t.dealt[by.team][fighter(by)] = (t.dealt[by.team][fighter(by)] ?? 0) + e.amount;
        creditUnit(t, by, 'dealt', e.amount);
        if (torn) t.shrapnel[by.team] += e.amount;
      }
      if (e.to.kind === 'UNIT') {
        const to = s.units[e.to.idx];
        if (to) {
          creditUnit(t, to, 'taken', e.amount);
          if (e.absorbed > 0) {
            t.deflected[to.team] += e.absorbed;
            creditUnit(t, to, 'absorbed', e.absorbed);
          }
        }
      }
    } else if (e.kind === 'BLOCK') {
      const wall = s.units[e.by];
      if (wall) {
        t.blocked[wall.team]++;
        creditUnit(t, wall, 'blocked', 1);
      }
    }
  }
}

/** What felled a ship: the gun or the trap the battle says struck its hull last. */
function strikerOf(u: Siege['units'][number], s: Siege): Striker | null {
  const struck = s.buildings.find((b) => b.id === u.struckBy) ?? s.traps.find((p) => p.id === u.struckBy);
  return struck ? { type: struck.type, id: struck.id } : null;
}

/** `lost`: the side's own losses come first, whatever the other side lost (`storyTold` says when). */
export function storyOf(t: FieldTally, team: Team, lost = false): FieldStory {
  const dealt = Object.entries(t.dealt[team]) as [Fighter, number][];
  const best = dealt.reduce<[Fighter, number] | null>((a, d) => (a === null || d[1] > a[1] ? d : a), null);
  return { top: best && { ship: best[0], amount: Math.round(best[1]) }, blocked: t.blocked[team],
    deflected: Math.round(t.deflected[team]), shrapnel: Math.round(t.shrapnel[team]),
    moment: (lost ? momentOf(t, t.downs.filter((d) => d.team === team), true) : null) ?? momentOf(t, t.downs, false) };
}

/**
 * The card for the one who fought it as `team`: the moment is their own losses where they lost, were the one attacked, or
 * won at the cost of half the fleet; else whichever side's was the heavier.
 */
export const storyTold = ({ tally, fleet }: { tally: FieldTally; fleet: readonly unknown[] }, team: Team, won: boolean): FieldStory =>
  storyOf(tally, team, team === 'DEFENSE' || !won || tally.downs.filter((d) => d.team === 'ATTACK').length * 2 >= fleet.length);

/** The ships a moment is made of, in the order they fell. */
export const fallenIn = (downs: readonly Down[], m: { tick: number; team: Team }): Down[] =>
  downs.filter((d) => d.team === m.team && d.tick >= m.tick && d.tick < m.tick + WINDOW);

function momentOf(t: FieldTally, downs: readonly Down[], allowSingle: boolean): FieldStory['moment'] {
  let found: FieldStory['moment'] = null;
  for (const start of downs) {
    const lost = fallenIn(downs, start);
    if (lost.length < 2 || (found && lost.length <= found.lost)) continue;
    const ship = lost.every((d) => d.ship === start.ship) ? start.ship : null;
    const overload = t.overloads.some((o) => o.team === start.team && o.tick <= start.tick && o.tick >= start.tick - BEFORE);
    found = { tick: start.tick, team: start.team, ship, lost: lost.length, overload, by: mostBy(lost) };
  }
  if (found) return found;
  // Small fleets or a lone Commander Ship loss: still offer the breaking moment so the player can watch what felled them.
  const lone = downs.find((d) => isCommanderHull(d.ship)) ?? (allowSingle ? downs[0] : undefined);
  if (!lone) return null;
  const overload = t.overloads.some((o) => o.team === lone.team && o.tick <= lone.tick && o.tick >= lone.tick - BEFORE);
  return { tick: lone.tick, team: lone.team, ship: lone.ship, lost: 1, overload, by: lone.by?.type ?? null };
}

/** The type that felled the most; as many, the one that felled the first. */
function mostBy(downs: readonly Down[]): Striker['type'] | null {
  const count = new Map<Striker['type'], number>();
  for (const { by } of downs) if (by) count.set(by.type, (count.get(by.type) ?? 0) + 1);
  return [...count].reduce<[Striker['type'], number] | null>((a, c) => (a === null || c[1] > a[1] ? c : a), null)?.[0] ?? null;
}
