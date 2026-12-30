import { detAtan2, detCos } from '../combat2d/detMath.js';
import { blockShot, burstOn, damageBuilding, hitHull, shielded, stopOf, type BlowFrom } from './defenses.js';
import { invalidateFields } from './flow.js';
import { wrapAngle } from './mind/board.js';
import { RICOCHET } from './modifiers.js';
import { CABLE, FIELD_ROLE, PULSE, SIEGE_REACH, SWEEP, WELL, armourDealt, facesFrom } from './roles.js';
import { SIEGE } from './setup.js';
import type { SiegeBuilding, SiegeMark, SiegeRound, SiegeState, SiegeUnit } from './types.js';
import { edgeDistSq } from './ways.js';

/**
 * THE SIEGE'S ROUNDS (owner 2026-12-29: "Kuşatma aşamasını Meydandaki yapıya çevir", docs/kusatma-atis-plani-2026-12-29.md).
 * A blow is weighed as it leaves and does everything it does as it lands, as on the field: the damage, the armour, an
 * EMP's pulse, a Vortex's well, a Hook's hold, a Ricochet's hop, a Mirror's answer. What is in the air stands in its
 * mark's ledger, and nobody fires at what the ledger will finish: ships and guns go on to their next mark as soon as they
 * did when a blow landed at once, so the flight costs neither side the battle.
 */
const RATE = SIEGE.tickRate;
/**
 * How fast rounds fly over the base, in tiles a second: a ship's as on the field (roles.ts `fly`), a gun's, a lobbed
 * shell's. No round is in the air for less than `least` s, no shell for less than `lob`. Measured over 788 battles
 * against the engine that landed a blow at once (docs/kusatma-atis-plani-2026-12-29.md).
 */
export const SIEGE_FLIGHT = { gun: 24, shell: 22, least: 0.1, lob: 0.34 } as const;

const flight = (tiles: number, speed: number, least: number): number => Math.max(Math.round(least * RATE), Math.round((tiles / speed) * RATE));

/** Whether it still stands when every round in the air has landed: one that does not is nobody's mark any more. */
export const lasts = (o: SiegeUnit | SiegeBuilding): boolean => o.alive && o.incoming < o.hp;
export const wallLasts = (state: SiegeState, tile: number): boolean => state.walls[tile]! > state.wallIncoming[tile]!;

/** Puts a round (1) into its mark's ledger, or takes it out (−1). */
function enter(state: SiegeState, r: SiegeRound, sign: 1 | -1): void {
  const put = (held: number): number => Math.max(0, held + sign * r.toll);
  if (r.stop) { const w = state.units[r.stop.by]!; w.soaking = put(w.soaking); }
  else if (r.to.kind === 'WALL') state.wallIncoming[r.to.idx] = put(state.wallIncoming[r.to.idx]!);
  else { const o = r.to.kind === 'UNIT' ? state.units[r.to.idx]! : state.buildings[r.to.idx]!; o.incoming = put(o.incoming); }
}

function loose(state: SiegeState, r: Omit<SiegeRound, 'land' | 'toll'>, ticks: number): void {
  const u = r.to.kind === 'UNIT' ? state.units[r.to.idx]! : null;
  const toll = r.stop || r.to.kind === 'WALL' ? r.blow : u ? (u.plates > 0 ? 0 : armourDealt(r.blow, u.armor)) : shielded(state, r.blow);
  const round = { ...r, land: state.tick + ticks, toll };
  enter(state, round, 1);
  state.rounds.push(round);
}

/** The middle of what is struck, and how far (tiles) its nearest edge is from (x, y). */
function reachTo(state: SiegeState, to: SiegeMark, x: number, y: number): { x: number; y: number; tiles: number } {
  if (to.kind === 'UNIT') { const o = state.units[to.idx]!; return { x: o.x, y: o.y, tiles: Math.sqrt((o.x - x) * (o.x - x) + (o.y - y) * (o.y - y)) }; }
  const wx = to.idx % SIEGE.size, wy = (to.idx - wx) / SIEGE.size;
  const b = to.kind === 'BUILDING' ? state.buildings[to.idx]! : { cx: wx + 0.5, cy: wy + 0.5, x: wx, y: wy, w: 1, h: 1 };
  return { x: b.cx, y: b.cy, tiles: Math.sqrt(edgeDistSq(x, y, b.x, b.y, b.w, b.h)) };
}

/** A ship's blow leaves for what it is after; a blow on a ship may splash (`burst`, a radius) or be stopped on its way. Told: how long it flies. */
export function fireShip(state: SiegeState, u: SiegeUnit, to: SiegeMark, blow: number, burst = 0): number {
  const by: SiegeMark = { kind: 'UNIT', idx: u.idx };
  const stop = to.kind === 'UNIT' && burst === 0 ? stopOf(state, state.units[to.idx]!, u.x, u.y) : null;
  const tiles = stop ? Math.sqrt((stop.x - u.x) * (stop.x - u.x) + (stop.y - u.y) * (stop.y - u.y)) : reachTo(state, to, u.x, u.y).tiles;
  const ticks = flight(tiles, FIELD_ROLE[u.ship].fly, u.ship === 'BOMBER' ? SIEGE_FLIGHT.lob : SIEGE_FLIGHT.least);
  loose(state, { by, x: u.x, y: u.y, to, blow, burst, stop }, ticks);
  state.events.push({ kind: 'SHOT', by, to, flight: ticks, stop, burst });
  return ticks;
}

/** A gun's blow leaves for a ship: straight, or a shell that bursts (`burst`, a radius) where the ship is as it lands. */
export function fireGun(state: SiegeState, b: SiegeBuilding, mark: SiegeUnit, blow: number, burst: number): void {
  const by: SiegeMark = { kind: 'BUILDING', idx: b.idx }, to: SiegeMark = { kind: 'UNIT', idx: mark.idx };
  const stop = burst === 0 ? stopOf(state, mark, b.cx, b.cy) : null, end = stop ?? mark;
  const tiles = Math.sqrt((end.x - b.cx) * (end.x - b.cx) + (end.y - b.cy) * (end.y - b.cy));
  const ticks = burst > 0 ? flight(tiles, SIEGE_FLIGHT.shell, SIEGE_FLIGHT.lob) : flight(tiles, SIEGE_FLIGHT.gun, SIEGE_FLIGHT.least);
  loose(state, { by, x: b.cx, y: b.cy, to, blow, burst, stop }, ticks);
  state.events.push({ kind: 'SHOT', by, to, flight: ticks, stop, burst });
}

/** A Mirror's answer to a gun: a round like any other. */
export function sendBack(state: SiegeState, w: SiegeUnit, gun: SiegeBuilding, blow: number): void {
  const to: SiegeMark = { kind: 'BUILDING', idx: gun.idx };
  const ticks = flight(reachTo(state, to, w.x, w.y).tiles, SIEGE_FLIGHT.gun, SIEGE_FLIGHT.least);
  loose(state, { by: { kind: 'UNIT', idx: w.idx }, x: w.x, y: w.y, to, blow, burst: 0, stop: null, hop: true }, ticks);
  state.events.push({ kind: 'REFLECT', by: w.idx, to: gun.idx, flight: ticks });
}

/** A Ricochet over the base: the blow carries on to the nearest seen building beside the one it struck. */
function hopOn(state: SiegeState, u: SiegeUnit, from: SiegeBuilding, blow: number): void {
  let next: SiegeBuilding | undefined, best = RICOCHET.siegeRadius * RICOCHET.siegeRadius;
  for (const o of state.buildings) {
    if (o === from || !o.alive || !o.revealed) continue;
    const dx = Math.max(o.x - (from.x + from.w), from.x - (o.x + o.w), 0), dy = Math.max(o.y - (from.y + from.h), from.y - (o.y + o.h), 0);
    const d = dx * dx + dy * dy;
    if (d < best || (d === best && !next)) { next = o; best = d; }
  }
  if (!next) return;
  const ticks = flight(Math.sqrt(best), FIELD_ROLE[u.ship].fly, SIEGE_FLIGHT.least);
  loose(state, { by: { kind: 'UNIT', idx: u.idx }, x: from.cx, y: from.cy, to: { kind: 'BUILDING', idx: next.idx }, blow: (blow * u.ricochetPct) / 100, burst: 0, stop: null, hop: true }, ticks);
  state.events.push({ kind: 'RICOCHET', by: u.idx, from: from.idx, to: next.idx, flight: ticks });
}

/**
 * A Colossus's beam over the base, swept round what it strikes (`to`, with `blow`): it comes on every seen building a part
 * of which is in its arc and reach (with `burn`) as it passes it, as on the field.
 */
export function fireSweep(state: SiegeState, u: SiegeUnit, to: SiegeMark, blow: number, burn: number): number {
  const by: SiegeMark = { kind: 'UNIT', idx: u.idx }, mark = reachTo(state, to, u.x, u.y);
  const face = detAtan2(mark.y - u.y, mark.x - u.x), reach = u.range + SWEEP.past * SIEGE_REACH, ticks = Math.round(SWEEP.seconds * RATE);
  const inArc = (px: number, py: number): boolean => facesFrom(face, px - u.x, py - u.y, detCos(SWEEP.arc / 2));
  const at = (x: number, y: number): number => {
    const off = Math.max(-0.5, Math.min(0.5, wrapAngle(detAtan2(y - u.y, x - u.x) - face) / SWEEP.arc));
    return 1 + Math.round((0.5 + off) * ticks);
  };
  const shot = { by, x: u.x, y: u.y, burst: 0, stop: null };
  const first = at(mark.x, mark.y);
  loose(state, { ...shot, to, blow }, first);
  for (const b of state.buildings) {
    if ((to.kind === 'BUILDING' && to.idx === b.idx) || !b.alive || !b.revealed || edgeDistSq(u.x, u.y, b.x, b.y, b.w, b.h) > reach * reach) continue;
    if (inArc(b.cx, b.cy) || [b.x, b.x + b.w].some((px) => [b.y, b.y + b.h].some((py) => inArc(px, py)))) loose(state, { ...shot, to: { kind: 'BUILDING', idx: b.idx }, blow: burn, hop: true }, at(b.cx, b.cy));
  }
  state.events.push({ kind: 'SWEEP', by: u.idx, face, ticks });
  return first;
}

export function damageWall(state: SiegeState, tile: number, amount: number, from: BlowFrom): void {
  if (state.walls[tile]! <= 0) return;
  state.events.push({ kind: 'HIT', ...from, to: { kind: 'WALL', idx: tile }, amount, absorbed: 0 });
  state.walls[tile] = Math.max(0, state.walls[tile]! - amount);
  if (state.walls[tile] === 0) invalidateFields(state);
}

/** Where an EMP's or a Vortex's round lands, its pulse locks the guns round it, its well slows their reload. */
function pulse(state: SiegeState, effect: 'EMP' | 'VORTEX', x: number, y: number): void {
  const { radius, ticks } = effect === 'EMP' ? PULSE : WELL;
  for (const b of state.buildings) {
    if (!b.alive || !b.isDefense || edgeDistSq(x, y, b.x, b.y, b.w, b.h) > radius * radius) continue;
    if (effect === 'EMP') b.locked = Math.max(b.locked, ticks);
    else b.slowed = Math.max(b.slowed, ticks);
  }
}

function land(state: SiegeState, r: SiegeRound): void {
  enter(state, r, -1);
  const u = r.by.kind === 'UNIT' ? state.units[r.by.idx]! : null;
  const from = { by: r.by, x: r.x, y: r.y };
  if (r.to.kind === 'WALL') damageWall(state, r.to.idx, r.blow, from);
  else if (r.to.kind === 'BUILDING') {
    const b = state.buildings[r.to.idx]!, stood = b.alive;
    damageBuilding(state, b, r.blow, from);
    if (u && stood && !r.hop) {
      if (u.ricochetPct > 0) hopOn(state, u, b, r.blow);
      if (u.ship === 'HOOK' && b.isDefense && u.alive) b.held = { by: u.idx, until: state.tick + CABLE.holdSeconds * RATE };
    }
  } else {
    const mark = state.units[r.to.idx]!, gun = r.by.kind === 'BUILDING' ? state.buildings[r.by.idx]! : undefined;
    if (r.burst > 0) {
      const stop = burstOn(state, state.units.filter((o) => o.alive && o.team === mark.team), r.blow, r.x, r.y, mark.x, mark.y, r.burst * r.burst, r.by);
      state.events.push({ kind: 'BURST', by: r.by, x: stop?.x ?? mark.x, y: stop?.y ?? mark.y, radius: r.burst, stopped: stop !== null });
    }
    else if (r.stop) blockShot(state, r.stop, r.blow, r.x, r.y, gun);
    else hitHull(state, mark, r.blow, from);
  }
  if (u?.blowEffect && !r.hop) { const at = r.stop ?? reachTo(state, r.to, r.x, r.y); pulse(state, u.blowEffect, at.x, at.y); }
}

/** The rounds due this tick land, in the order they left. */
export function landRounds(state: SiegeState): void {
  const due = state.rounds.filter((r) => r.land <= state.tick);
  if (due.length === 0) return;
  state.rounds = state.rounds.filter((r) => r.land > state.tick);
  for (const r of due) land(state, r);
}
