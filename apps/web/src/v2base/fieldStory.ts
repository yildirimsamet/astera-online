import type { ShipType } from '@astera/rules/base2d';
import type { FieldEvent } from '@astera/rules/siege2d';

type Team = 'ATTACK' | 'DEFENSE';
interface Ship { idx: number; ship: ShipType; team: Team }

/** What the field did, kept tick by tick while it fights (the picture's events skip a catch-up; this does not). */
export interface FieldTally {
  dealt: Record<Team, Partial<Record<ShipType, number>>>;
  blocked: Record<Team, number>;
  downs: { tick: number; team: Team; ship: ShipType }[];
  overloads: { tick: number; team: Team }[];
  /** Damage each side's armour shrugged off (DEFLECT), and dealt by its dying ships' shrapnel (Faz 4). */
  deflected: Record<Team, number>;
  shrapnel: Record<Team, number>;
}

/** The battle's report card for one side (savaş kalbi §5.3): who hurt most, what its Shields stopped, what decided it. */
export interface FieldStory {
  top: { ship: ShipType; amount: number } | null;
  blocked: number;
  deflected: number;
  shrapnel: number;
  /** The 3 s a side lost the most ships (2 or more), when it began, the type lost most, and if a Shield of theirs fell just before. */
  moment: { tick: number; team: Team; ship: ShipType; lost: number; overload: boolean } | null;
}

const TICKS = 30;
const WINDOW = 3 * TICKS;
/** A Shield down this long before the losses began is part of the moment. */
const BEFORE = 2 * TICKS;

export const newTally = (): FieldTally => ({ dealt: { ATTACK: {}, DEFENSE: {} }, blocked: { ATTACK: 0, DEFENSE: 0 }, downs: [], overloads: [],
  deflected: { ATTACK: 0, DEFENSE: 0 }, shrapnel: { ATTACK: 0, DEFENSE: 0 } });

export function tallyField(t: FieldTally, tick: number, events: readonly FieldEvent[], ships: readonly Ship[]): void {
  const of = (idx: number): Ship | undefined => ships.find((s) => s.idx === idx);
  for (const e of events) {
    if (e.kind === 'HIT') {
      const by = of(e.by);
      if (by) t.dealt[by.team][by.ship] = (t.dealt[by.team][by.ship] ?? 0) + e.amount;
    } else if (e.kind === 'BLOCK') {
      const wall = of(e.to);
      if (wall) t.blocked[wall.team]++;
    } else if (e.kind === 'DOWN') {
      const u = of(e.to);
      if (u) t.downs.push({ tick, team: u.team, ship: u.ship });
    } else if (e.kind === 'DEFLECT') {
      const wall = of(e.to);
      if (wall) t.deflected[wall.team] += e.absorbed;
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
    const count = new Map<ShipType, number>();
    for (const d of lost) count.set(d.ship, (count.get(d.ship) ?? 0) + 1);
    const ship = [...count].reduce((a, c) => (c[1] > a[1] ? c : a))[0];
    const overload = t.overloads.some((o) => o.team === start.team && o.tick <= start.tick && o.tick >= start.tick - BEFORE);
    found = { tick: start.tick, team: start.team, ship, lost: lost.length, overload };
  }
  return found;
}
