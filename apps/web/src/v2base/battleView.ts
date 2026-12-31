import { CAPSULES, GRID, capsuleHeal, commanderEdge, type CapsuleType, type CommanderHull, type SiegeBoosts } from '@astera/rules/base2d';
import {
  BASE_SIDES, DOME, FIELD_GAP, WELL, FIELD_ROLE, MEYDAN, RUN_UP, SIEGE, SIEGE_REACH, SWEEP, TAUNT_RADIUS, barrierClock, bodiesOf, createField, fieldToWorld, isFocusCommand, isOrderCommand, mendFatigue, placed,
  type BaseSide, type BattleState, type FieldEvent, type FieldShip, type FieldZone, type SiegeState, type SiegeTeam, type SiegeZone,
} from '@astera/rules/siege2d';
import { ISO, NO_HUD, broughtIn, framed, framedWith, tacticalPose, type Clear, type Pose } from './cameraView.js';
import { rocketSpotOf } from './rocket.js';
import { DROP_S, LANDING_S, SHIP_H, type Cable, type Charge, type MendField } from './siegeFx.js';
import { flightHeight } from './shipLook.js';
import { FIELD, lineUpZoom, zoomRange } from './terrain.js';
import { ABILITY_REACH, COMMANDER, COMMANDER_CARD, canFocus, leadShip, nextOf, placeOf, roomAt, roomOf, shipsAt, type LiveRaid } from './liveRaid.js';
import { moveNumbers, type Renumbering } from './renumber.js';
import { BIG_BLOW, barrierLeft, loadedBlow, unitSprites, type SiegeMoment, type UnitSprite } from './siegeView.js';

/**
 * THE MEYDAN ON SCREEN (meydan plan 2026-12-06). Before the battle the fleet hovers where it will line up on the
 * chosen side's field; on the field both fleets are drawn where the engine has them, turned onto that side of the
 * base; in the siege the siege's own ships. What the fleets do to each other on the field becomes the moments the
 * siege's effects already draw: an attacker's blow, a defender's shot, a heal, a loss.
 */
/** The home fleet where the battle will start it, by its line-up (fixed for a raid, so laid out once). */
const homeFleets = new WeakMap<object, FieldShip[]>();
function homeFleet(defence: NonNullable<LiveRaid['defence']>): FieldShip[] {
  let ships = homeFleets.get(defence);
  if (!ships) {
    ships = createField({ seed: 0, attack: { fleet: [], places: [] }, defence, ...(defence.commander ? { defenderCommander: defence.commander } : {}) }).ships;
    homeFleets.set(defence, ships);
  }
  return ships;
}

/** Where the camera looks over a touched field: the middle of the home fleet seen there (owner 2026-12-08); null when none is. */
/**
 * Where the camera goes when a field is touched (savaş kalbi §12 Z1): over the home fleet waiting there, as near as the
 * line-up's view, so the player reads the line-up they are agreeing to fight. Null while no field is touched.
 */
export function askFocus(live: LiveRaid, size: { width: number }): { x: number; z: number; zoom: number } | null {
  if (!live.asking) return null;
  const mid = homeMiddle(live) ?? fieldToWorld(live.side, MEYDAN.width / 2, MEYDAN.depth / 2);
  return { x: mid.x - FIELD, z: mid.y - FIELD, zoom: lineUpZoom(size.width) };
}

/** The siege's score (destroyed %, stars) is shown only once the siege runs (savaş kalbi §12 C14). */
export const scoreShown = (live: LiveRaid): boolean => live.battle !== null && live.battle.phase !== 'FIELD';

export function homeMiddle(live: LiveRaid): { x: number; y: number } | null {
  if (live.battle) return null;
  const home = battleSprites(live).filter((u) => u.team === 'DEFENSE');
  if (home.length === 0) return null;
  return { x: home.reduce((n, u) => n + u.x, 0) / home.length, y: home.reduce((n, u) => n + u.y, 0) / home.length };
}

export function battleSprites(live: LiveRaid): UnitSprite[] {
  const b = live.battle;
  if (!b) {
    // Owner 2026-12-08: "İlk aşamada bir alan seçince rakibin formasyonu görünsün": numbered after the whole fleet, as the battle numbers it.
    const seen = live.defence && (live.asking || live.step === 'FORM') ? live.defence : null;
    const after = live.fleet.reduce((n, f) => n + bodiesOf(f.ship), 0);
    const home = seen ? homeFleet(seen).map((u) => ({ ...fieldSprite(u), idx: after + u.idx + (u.commander && live.commander ? 1 : 0), ...fieldToWorld(live.side, u.x, u.y) })) : [];
    // Only the ships placed by hand, each body numbered as in the whole fleet so a sprite keeps its number as more land.
    const placed = live.fleet.flatMap((f, k) => { const p = live.places[k]; return p && !live.dragged?.some((d) => d.k === k) ? [{ f, k, p }] : []; });
    const first = live.fleet.reduce<number[]>((a, f, k) => [...a, (a[k - 1] ?? 0) + (k > 0 ? bodiesOf(live.fleet[k - 1]!.ship) : 0)], []);
    const plan = createField({ seed: 0, attack: { fleet: placed.map((x) => x.f), places: placed.map((x) => x.p) }, defence: { fleet: [], formation: 'STANDARD' } });
    const lead = new Map<number, number>();
    for (const u of plan.ships) if (!lead.has(u.fleetIdx)) lead.set(u.fleetIdx, u.idx);
    return [...plan.ships.map((u) => {
      const k = placed[u.fleetIdx]!.k;
      return { ...fieldSprite(u), idx: first[k]! + u.idx - lead.get(u.fleetIdx)!, ...fieldToWorld(live.side, u.x, u.y) };
    }), ...(live.commanderPlace && !live.dragged?.some((d) => d.k === COMMANDER) ? aloneSprites(live, first, COMMANDER, live.commanderPlace) : []), ...heldSprites(live, first), ...(live.dragged ?? []).flatMap((d) => aloneSprites(live, first, d.k, d).map(barredSprite)), ...home];
  }
  if (b.phase === 'SIEGE') return unitSprites(b.siege);
  const at = shipsAt(b);
  return b.field.ships.flatMap((u) => {
    const p = at.get(u.idx);
    return u.alive && p ? [{ ...fieldSprite(u, b.field.zones), x: p.x, y: p.y }] : [];
  });
}

/** Fleet ship `k` at a field point, on a field of its own so it pushes no placed ship; numbered as it is once set down. */
function aloneSprites(live: LiveRaid, first: readonly number[], k: number, at: { x: number; y: number }): UnitSprite[] {
  const lead = k === COMMANDER ? leadShip(live, at) : null;
  if (lead) return [{ ...fieldSprite(lead), ...fieldToWorld(live.side, lead.x, lead.y) }];
  const alone = createField({ seed: 0, attack: { fleet: [live.fleet[k]!], places: [{ x: at.x, y: at.y }] }, defence: { fleet: [], formation: 'STANDARD' } });
  return alone.ships.map((u) => ({ ...fieldSprite(u), idx: first[k]! + u.idx, ...fieldToWorld(live.side, u.x, u.y) }));
}

/** A ship in the hand where it cannot stand: red, and out of its cloak, which would hide the red. */
const barredSprite = (u: UnitSprite): UnitSprite => ({ ...u, held: true, barred: true, faded: false });

/** The card's ship in the player's hand; red where it cannot stand. */
function heldSprites(live: LiveRaid, first: readonly number[]): UnitSprite[] {
  const held = live.held;
  const k = held ? nextOf(live, held.ship) : null;
  if (!held || k === null) return [];
  return aloneSprites(live, first, k, held).map((u) => (held.ok ? { ...u, held: true } : barredSprite(u)));
}

/** How high a ship in the hand is carried, as a share of the height a tapped one falls from: it is set down, not dropped. */
const CARRIED = 0.3;

/** How each ship comes down when it is set on the field (the line-up has it there at once): 1 high above, 0 down. */
export class Landings {
  private age = new Map<number, number>();

  /** Ships fly on under other numbers: they are down already. */
  renumber(moved: Renumbering): void {
    moveNumbers(this.age, moved);
  }

  over(units: readonly UnitSprite[], seconds: number): UnitSprite[] {
    const here = new Set(units.map((u) => u.idx));
    for (const idx of this.age.keys()) if (!here.has(idx)) this.age.delete(idx);
    return units.map((u) => {
      const age = u.held ? LANDING_S * (1 - Math.sqrt(CARRIED)) : (this.age.get(u.idx) ?? -seconds) + seconds;
      this.age.set(u.idx, age);
      if (u.held) return { ...u, fall: CARRIED };
      const down = u.team === 'ATTACK' ? Math.min(1, age / LANDING_S) : 1;
      return { ...u, fall: (1 - down) * (1 - down) };
    });
  }
}

/** The fleet places set down in the line-up since the last look (`seen`): each lands once, a Swarm as one. */
export function landingMoments(seen: Set<number>, live: LiveRaid): SiegeMoment[] {
  if (live.battle) return [];
  let lead = 0;
  const ship = live.commanderPlace && !seen.has(COMMANDER) ? leadShip(live, live.commanderPlace) : null;
  if (!live.commanderPlace) seen.delete(COMMANDER);
  const at = ship && fieldToWorld(live.side, ship.x, ship.y);
  if (ship) seen.add(COMMANDER);
  const set: SiegeMoment[] = ship && at ? [{ kind: 'LAND', by: ship.ship, commander: true, from: ship.idx, x0: at.x, y0: at.y, x1: at.x, y1: at.y }] : [];
  return [...set, ...live.fleet.flatMap((f, k): SiegeMoment[] => {
    const p = live.places[k], from = lead;
    lead += bodiesOf(f.ship);
    if (!p) { seen.delete(k); return []; }
    if (seen.has(k)) return [];
    seen.add(k);
    const at = fieldToWorld(live.side, p.x, p.y);
    return [{ kind: 'LAND', by: f.ship, from, x0: at.x, y0: at.y, x1: at.x, y1: at.y }];
  })];
}

/** The two Commander Ships before the fight, each with the plate that names it: mine once it is put down, theirs once its field is seen. */
export interface CommanderTag { hull: CommanderHull; level: number; team: 'ATTACK' | 'DEFENSE'; idx: number; x: number; y: number }
export function commanderTags(live: LiveRaid): CommanderTag[] {
  if (live.battle) return [];
  return battleSprites(live).flatMap((u) => {
    const own = u.team === 'ATTACK' ? live.commander : live.defence?.commander;
    return u.commander && own ? [{ hull: u.commander, level: own.level, team: u.team, idx: u.idx, x: u.x, y: u.y }] : [];
  });
}

/**
 * A ship as drawn. One state mark a ship (R5): jammed over torn armour over a Rage capsule's drive. Rage lifts only the
 * attackers inside its reach, as the rules' `inZone` measures it.
 */
function fieldSprite(u: FieldShip, zones: readonly FieldZone[] = []): UnitSprite {
  const raged = u.team === 'ATTACK' && u.jammed === 0 && u.shredTicks === 0 && zones.some((z) => z.capsule === 'RAGE' && Math.hypot(u.x - z.x, u.y - z.y) <= z.radius);
  const sprite: UnitSprite = {
    idx: u.idx, ship: u.ship, ...(u.commander ? { commander: u.commander } : {}), team: u.team, x: u.x, y: u.y, health: u.maxHp > 0 ? u.hp / u.maxHp : 0, faded: u.stealth > 0,
    ...(u.jammed > 0 ? { jammed: true } : {}), ...(u.jammed === 0 && u.shredTicks > 0 ? { shredded: true } : {}), ...(raged ? { raged: true } : {}),
  };
  if (loadedBlow(u, RUN_UP.tiles)) sprite.charged = true;
  if (u.barrierMax <= 0) return sprite;
  return { ...sprite, guard: guardOf(u), ...(u.down > 0 ? { back: 1 - u.down / (barrierClock(u.dome).downSeconds * MEYDAN.tickRate) } : {}) };
}

/** A Shield's barrier left, 0–1: nothing while it is broken or jammed (K1b). */
const guardOf = (u: FieldShip): number => (u.down > 0 || u.jammed > 0 || u.barrierMax <= 0 ? 0 : u.barrier / u.barrierMax);

/** Where a field ship's true nose (`u.face`) looks, in base tiles: synced with `facesByNose` in `field.ts`. */
function frontOf(b: BattleState, u: FieldShip): { x: number; y: number } {
  return fieldToWorld(b.side, u.x + Math.cos(u.face) * 2, u.y + Math.sin(u.face) * 2);
}

/** The ground angle a ring turns to so its +x points from `a` to `b` (three.js turns about +y: x to −z). */
const ringYaw = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.atan2(-(b.y - a.y), b.x - a.x);

/**
 * Before the battle the two fleets face each other (owner 2026-12-08: the foe stood with its back to us): ours faces
 * the base from its field, theirs the other way, at us. The screen's yaw as in `fieldYaw`.
 */
export function lineUpYaw(side: BaseSide, team: 'ATTACK' | 'DEFENSE'): number {
  const toBase = side === 'S' ? Math.PI : side === 'N' ? 0 : side === 'E' ? -Math.PI / 2 : Math.PI / 2;
  return team === 'ATTACK' ? toBase : toBase + Math.PI;
}

/** The screen's yaw (atan2 of base x, base y) of the way a field ship's nose points. */
export function fieldYaw(b: BattleState, u: Pick<FieldShip, 'x' | 'y' | 'face'>): number {
  const a = fieldToWorld(b.side, u.x, u.y);
  const c = fieldToWorld(b.side, u.x + Math.cos(u.face), u.y + Math.sin(u.face));
  return Math.atan2(c.x - a.x, c.y - a.y);
}

/** The ground angles (base tiles, x to y) a Colossus's beam runs between, in the order the rules strike (`field.ts` `sweep`). */
function arcOf(b: BattleState, u: Pick<FieldShip, 'x' | 'y' | 'team'>, face: number): [number, number] {
  const a = fieldToWorld(b.side, u.x, u.y);
  const seen = (angle: number): number => { const p = fieldToWorld(b.side, u.x + Math.cos(angle), u.y + Math.sin(angle)); return Math.atan2(p.y - a.y, p.x - a.x); };
  const half = ((u.team === 'ATTACK' ? 1 : -1) * SWEEP.arc) / 2;
  const from = seen(face - half), turn = seen(face + half) - from;
  return [from, from + Math.atan2(Math.sin(turn), Math.cos(turn))];
}

/** A hit's big moment (R4), by what made it: a Lancer's pierce, a Bomber's burst, a Colossus's sweep, or a ship gone (its wreck's shrapnel). */
const bigMoment = (by: FieldShip): { an?: 'LANCE' | 'BOMB' | 'WRECK' | 'SWEEP' } =>
  (!by.alive ? { an: 'WRECK' } : BIG_BLOW[by.ship] ? { an: BIG_BLOW[by.ship] } : {});

/**
 * An Assassin's first strike (savaş okunabilirliği R8): the rules strike it harder once, on its first release, and tell
 * no more. `seen` keeps the Assassins that have fired, `armed` those whose first round is still flying; the first round
 * of theirs that lands is marked `first`. One a barrier stopped never lands, so it arms nothing. Keeps both sets.
 */
export function firstStrikes(seen: Set<number>, armed: Set<number>, moments: readonly SiegeMoment[]): SiegeMoment[] {
  return moments.map((m) => {
    if (m.from === undefined || m.by !== 'ASSASSIN') return m;
    if (m.kind === 'BLOW' || m.kind === 'SHOT') {
      if (!seen.has(m.from)) { seen.add(m.from); if (m.blocked !== true) armed.add(m.from); }
      return m;
    }
    if ((m.kind === 'HIT' || m.kind === 'DEFLECT') && armed.delete(m.from)) return { ...m, first: true };
    return m;
  });
}

/**
 * The field's events as the siege's moments, in base tiles. One shot, one outcome (savaş okunabilirliği R1, R6): a shot
 * draws its flight; where it lands is its own moment, as the engine tells it when it lands — a HIT on the hull, a
 * glancing DEFLECT (the hit and the armour's share folded into one), or, for a shot a barrier stopped, the GUARD. A
 * Bulwark's hits one after another are one cleave: the first carries the ships the blast swept into.
 */
export function fieldMoments(b: BattleState, events: readonly FieldEvent[]): SiegeMoment[] {
  const ships = b.field.ships;
  const world = (x: number, y: number) => fieldToWorld(b.side, x, y);
  const out: SiegeMoment[] = [];
  // The Bulwark whose hits are running one after another, and the first of them, which carries the sweep.
  const cleave: { by: number; first: SiegeMoment | undefined } = { by: -1, first: undefined };
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (e.kind === 'HIT') {
      const by = ships[e.by], to = ships[e.to];
      if (!by || !to) continue;
      const next = events[i + 1];
      const glance = next?.kind === 'DEFLECT' && next.by === e.by && next.to === e.to ? next : undefined;
      if (glance) i++;
      const a = world(by.x, by.y), p = world(to.x, to.y);
      const m: SiegeMoment = {
        kind: glance ? 'DEFLECT' : 'HIT', by: by.ship, from: by.idx, to: to.idx, x0: a.x, y0: a.y, x1: p.x, y1: p.y,
        amount: e.amount, weight: to.maxHp > 0 ? e.amount / to.maxHp : 0, foe: by.team === 'DEFENSE', ...bigMoment(by), ...(commanderEdge(by.commander, to.commander) > 1 ? { edge: true } : {}),
        ...(glance ? { share: e.amount / (e.amount + glance.absorbed) } : {}),
      };
      const first = cleave.by === e.by && by.ship === 'BULWARK' ? cleave.first : undefined;
      if (first) first.sweep = [...(first.sweep ?? []), { idx: to.idx, x: p.x, y: p.y }];
      else { cleave.by = e.by; cleave.first = m; }
      out.push(m);
      continue;
    }
    cleave.by = -1;
    if (e.kind === 'DOWN') {
      const u = ships[e.to];
      if (!u) continue;
      const p = world(u.x, u.y);
      out.push({ kind: 'LOSS', by: u.ship, from: u.idx, x0: p.x, y0: p.y, x1: p.x, y1: p.y, foe: u.team === 'DEFENSE', ...(u.commander ? { commander: true } : {}) });
      continue;
    }
    if (e.kind === 'OVERLOAD' || e.kind === 'RAISE') {
      const u = ships[e.to];
      if (!u) continue;
      const p = world(u.x, u.y), f = frontOf(b, u);
      out.push({ kind: e.kind === 'OVERLOAD' ? 'SHATTER' : 'RAISE', by: u.ship, from: u.idx, x0: p.x, y0: p.y, x1: f.x, y1: f.y, foe: u.team === 'DEFENSE', ...(u.dome > 0 ? { dome: u.dome } : {}) });
      continue;
    }
    if (e.kind === 'SHRAPNEL') {
      const by = ships[e.by];
      const p = world(e.x, e.y), edge = world(e.x + e.radius, e.y);
      out.push({ kind: 'SHRAPNEL', by: by?.ship ?? 'SWARM', x0: p.x, y0: p.y, x1: p.x, y1: p.y, reach: Math.hypot(edge.x - p.x, edge.y - p.y) });
      continue;
    }
    if (e.kind === 'DEFLECT' || e.kind === 'SHRED') {
      const by = ships[e.by], to = ships[e.to];
      if (!by || !to) continue;
      const a = world(by.x, by.y), p = world(to.x, to.y);
      out.push({ kind: e.kind, by: by.ship, from: by.idx, to: to.idx, x0: a.x, y0: a.y, x1: p.x, y1: p.y });
      continue;
    }
    // A shell's burst, a well and a pulse are drawn by the shot that made them; the ships they hurt by their own HITs.
    if (e.kind === 'BURST' || e.kind === 'WELL' || e.kind === 'PULSE') continue;
    if (e.kind === 'TETHER' || e.kind === 'RICOCHET') {
      // Out of the hull the blow came on, not the gun.
      const a = ships[e.from], b = ships[e.to];
      if (!a || !b) continue;
      const p = world(a.x, a.y), q = world(b.x, b.y);
      const way = { from: a.idx, to: b.idx, x0: p.x, y0: p.y, x1: q.x, y1: q.y };
      if (e.kind === 'RICOCHET') out.push({ kind: 'BOUNCE', by: ships[e.by]?.ship ?? a.ship, ...way, flight: e.flight / MEYDAN.tickRate, foe: a.team === 'ATTACK' });
      else if (!out.some((m) => m.kind === 'SHARE' && m.from === a.idx && m.to === b.idx)) out.push({ kind: 'SHARE', by: a.ship, ...way, foe: a.team === 'DEFENSE' });
      continue;
    }
    const by = ships[e.by];
    if (!by) continue;
    const from = world(by.x, by.y);
    const foe = by.team === 'DEFENSE';
    if (e.kind === 'CRUSH') {
      const p = world(e.x, e.y);
      out.push({ kind: 'CRUSH', by: by.ship, x0: p.x, y0: p.y, x1: p.x, y1: p.y, foe });
      continue;
    }
    if (e.kind === 'EVADE') { out.push({ kind: 'EVADE', by: by.ship, from: by.idx, x0: from.x, y0: from.y, x1: from.x, y1: from.y, foe }); continue; }
    if (e.kind === 'SWEEP') {
      const end = world(by.x + Math.cos(e.face) * e.reach, by.y + Math.sin(e.face) * e.reach);
      out.push({ kind: 'SWEEP', by: by.ship, from: by.idx, x0: from.x, y0: from.y, x1: end.x, y1: end.y, reach: e.reach, arc: arcOf(b, by, e.face), flight: e.ticks / MEYDAN.tickRate, foe });
      continue;
    }
    const kind = e.kind === 'HEAL' ? 'HEAL' : foe ? 'SHOT' : 'BLOW';
    if (e.kind === 'LANCE') {
      const end = world(e.x, e.y);
      const run = Math.hypot(end.x - from.x, end.y - from.y) || 1, flight = e.flight / MEYDAN.tickRate;
      const through = e.through.flatMap((i) => {
        const v = ships[i];
        if (!v) return [];
        const p = world(v.x, v.y);
        return [{ x: p.x, y: p.y, delay: flight * Math.min(1, Math.hypot(p.x - from.x, p.y - from.y) / run) }];
      });
      // No `to`: the beam is drawn to the end of its run, not cut at its mark (R2-F1).
      out.push({ kind, by: by.ship, from: by.idx, x0: from.x, y0: from.y, x1: end.x, y1: end.y, flight, through, hurtApart: true });
      continue;
    }
    if (e.kind === 'SHELL') {
      const p = world(e.x, e.y);
      out.push({ kind, by: by.ship, from: by.idx, x0: from.x, y0: from.y, x1: p.x, y1: p.y, flight: e.flight / MEYDAN.tickRate, hurtApart: true });
      continue;
    }
    const to = ships[e.to];
    if (!to) continue;
    const p = world(to.x, to.y);
    const at = { by: by.ship, from: by.idx, to: to.idx, x0: from.x, y0: from.y, x1: p.x, y1: p.y };
    if (e.kind === 'HOOKED' || e.kind === 'PLATE' || e.kind === 'AVENGE') out.push({ kind: e.kind, ...at, foe });
    else if (e.kind === 'REFLECT') out.push({ kind: 'REFLECT', ...at, flight: e.flight / MEYDAN.tickRate, foe });
    else if (e.kind === 'BLOCK') {
      const stopped = { by: to.ship, flight: e.flight / MEYDAN.tickRate, foe: to.team === 'DEFENSE' };
      // A Guardian's dome stops it at its edge, where the rules say (G3): drawn there, not moved with the Guardian (no `to`).
      if (to.dome > 0) { const edge = world(e.x, e.y); out.push({ kind: 'GUARD', from: by.idx, x0: from.x, y0: from.y, x1: edge.x, y1: edge.y, ...stopped, dome: to.dome }); }
      else out.push({ kind: 'GUARD', ...at, ...stopped });
    }
    else if (e.kind === 'HEAL') {
      // The rules tell a mend's splash right after its mark, from the same healer.
      const splash = out.some((m) => m.kind === 'HEAL' && m.from === by.idx);
      const to = ships[e.to];
      out.push({ kind, ...at, amount: Math.round(e.amount), weight: to && to.maxHp > 0 ? e.amount / to.maxHp : 0, pace: mendFatigue(b.field.tick / MEYDAN.tickRate), ...(splash ? { splash: true } : {}) });
    }
    else if (e.kind === 'AIM') out.push({ kind: 'AIM', ...at, aim: e.ticks / MEYDAN.tickRate, foe: by.team === 'DEFENSE' });
    else {
      // The engine tells a stopped shot right after it: SHOT, then BLOCK from the same gun.
      const next = events[i + 1];
      const blocked = next?.kind === 'BLOCK' && next.by === e.by;
      // A dome stops it at its edge, where the rules say, and not on the Guardian under it: no `to`, as its GUARD.
      const edge = blocked && to.dome > 0 ? world(next.x, next.y) : null;
      const end = edge ? { by: at.by, from: at.from, x0: at.x0, y0: at.y0, x1: edge.x, y1: edge.y } : at;
      out.push({ kind, ...end, flight: e.flight / MEYDAN.tickRate, hurtApart: true, ...(blocked ? { blocked: true } : {}) });
    }
  }
  return out;
}

/** A fleet stood on the field against the attacker, whatever became of it. */
export const fleetMet = (b: { field: { ships: readonly { team: SiegeTeam }[] } }): boolean => b.field.ships.some((u) => u.team === 'DEFENSE');

/**
 * When the camera moves by itself in a fight (owner 2026-12-09 R5: "kendi kendine hareket ediyor … Yapmasın"): never on
 * the field, where the camera is the player's; once, when the field is over and the winners fly into the base
 * (`entered`: that move has been made); then it is the player's again (owner 2026-12-15: following the fleet in was too
 * slow and held the camera).
 */
export const cameraCue = (b: Pick<BattleState, 'phase'>, entered: boolean): 'SIEGE' | null => (b.phase !== 'FIELD' && !entered ? 'SIEGE' : null);

/** How far (tiles) the fight's middle moves before the camera goes after it: a step, not a wobble. */
export const FOLLOW_STEP = 3;

/** On the field, the middle of the ships still flying, when it has moved a step from `was` (owner 2026-12-07). */
export function fieldFollow(b: BattleState, was: { x: number; y: number } | null): { x: number; y: number } | null {
  if (b.phase !== 'FIELD') return null;
  const alive = b.field.ships.filter((u) => u.alive);
  if (alive.length === 0) return null;
  let x = 0, y = 0;
  for (const u of alive) { const p = fieldToWorld(b.side, u.x, u.y); x += p.x; y += p.y; }
  const at = { x: x / alive.length, y: y / alive.length };
  if (was && (at.x - was.x) * (at.x - was.x) + (at.y - was.y) * (at.y - was.y) < FOLLOW_STEP * FOLLOW_STEP) return null;
  return at;
}

/** Each side's strength now: the fleets' hulls (on the field, then in the base) and the base's standing defences. */
/**
 * The camera's angle in a raid (savaş kalbi §10.3 A): square on to the field while the player works on it (a touched
 * field, the line-up, the fight there), isometric over the base otherwise (choosing a field, the siege).
 */
export function raidPose(live: LiveRaid | null): Pose {
  if (!live) return ISO;
  if (live.battle) return live.battle.phase === 'FIELD' ? tacticalPose(live.battle.side) : ISO;
  // The side is asked about looking at the base: its painted art reads only isometric (savaş kalbi §12 Z1).
  return live.step === 'FORM' ? tacticalPose(live.side) : ISO;
}

/** A camera's place over the battle: world tiles and pixels a tile. */
export interface Frame { x: number; y: number; zoom: number }
interface Size { width: number; height: number }

/** Room kept round the fleets when the fight opens (tiles, each side), and the nearest that framing comes (tiles across). */
const FRAME_ROOM = 2;
const FRAME_NEAREST = 16;
/** My Commander Ship stands at least this far in from the picture's edges (pixels): its hull whole. */
const LEAD_ROOM = 30;
/**
 * The fleets' depth alone never takes the ships under this many pixels a tile (owner 2026-12-22): the largest fleets'
 * outer rows open the fight at the edge of the clear part and fly into it at once, instead of every ship being small.
 */
export const SHIP_PX = 10.3;

/**
 * Where the fight opens on screen: both fleets whole and as near as fits (owner 2026-12-06: both fleets first, then the
 * player's), in the tactical pose: as near as the part the HUD leaves clear allows (owner 2026-12-22), in the middle of
 * `middle` (owner 2026-12-31: `betweenBars`). Null once the field is over.
 */
export function fieldFrame(b: BattleState, size: Size, clear: Clear = NO_HUD, middle: Clear = clear): Frame | null {
  if (b.phase !== 'FIELD') return null;
  const alive = b.field.ships.filter((u) => u.alive);
  if (alive.length === 0) return null;
  let lx = Infinity, hx = -Infinity, ly = Infinity, hy = -Infinity;
  for (const u of alive) { lx = Math.min(lx, u.x); hx = Math.max(hx, u.x); ly = Math.min(ly, u.y); hy = Math.max(hy, u.y); }
  const pose = tacticalPose(b.side);
  const R = FRAME_ROOM;
  const corners = ([[lx - R, ly - R], [hx + R, ly - R], [hx + R, hy + R], [lx - R, hy + R]] as const).map(([x, y]) => onGround(fieldToWorld(b.side, x, y)));
  const across = size.width / (hx - lx + 2 * R);
  const { zoom } = framed(corners, pose, size, clear, Math.min(across, SHIP_PX), size.width / FRAME_NEAREST);
  const view = framed(corners, pose, size, middle, zoom, zoom);
  // A row the largest fleets leave outside is never my Commander Ship's (phase 14 D2).
  const mine = alive.find((u) => u.commander && u.team === 'ATTACK');
  return inTiles(mine ? broughtIn(view, size, middle, onGround(fieldToWorld(b.side, mine.x, mine.y)), LEAD_ROOM) : view);
}

/** A battle's place on the ground as the camera counts it, and a camera's view back as a battle's frame. */
const onGround = (p: { x: number; y: number }): { x: number; y: number; z: number } => ({ x: p.x - FIELD, y: 0, z: p.y - FIELD });
const inTiles = (v: { x: number; z: number; zoom: number }): Frame => ({ x: v.x + FIELD, y: v.z + FIELD, zoom: v.zoom });

/** Room kept over the home fleet's rear row while lining up (tiles): half a ship. */
const HOME_ROOM = 1.5;
/** Pixels between my strip's rear edge and the buttons under it. */
const STRIP_REST = 8;

/**
 * Where the line-up stands on screen: its one nearness (owner 2026-12-07), my strip's rear edge resting on the HUD, so all
 * that is left over shows the enemy waiting above (owner 2026-12-22). A strip taller than the clear part is centred in it.
 * `home`, the fleet waiting there: while part of it would stand behind the clock the view goes out, never past `SHIP_PX`
 * (G-01: the player lines up against ships the HUD covered).
 */
export function lineUpFrame(side: BaseSide, size: Size, clear: Clear = NO_HUD, home: readonly { x: number; y: number }[] = []): Frame {
  const floor = size.height - clear.bottom - STRIP_REST;
  const back = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth);
  const front = fieldToWorld(side, MEYDAN.width / 2, 0);
  const deep = Math.max(0, ...home.map((u) => ((u.x - back.x) * (front.x - back.x) + (u.y - back.y) * (front.y - back.y)) / MEYDAN.depth));
  const near = lineUpZoom(size.width);
  const zoom = deep === 0 ? near : Math.min(near, Math.max(SHIP_PX, (floor - clear.top) / (deep + HOME_ROOM)));
  const rear = floor - clear.top >= MEYDAN.deploy * zoom ? floor : (clear.top + size.height - clear.bottom + MEYDAN.deploy * zoom) / 2;
  const at = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth - (rear - size.height / 2) / zoom);
  return { x: at.x, y: at.y, zoom };
}

/** The siege may open this much farther out than the base's widest view, to hold the fleet too. */
const SIEGE_FAR = 0.7;
/** The middle of the fleet and the Command Center's place stand this far in from the edges (pixels). */
const SIEGE_ROOM = 44;
/** Field depth the siege is looked at from: the middle of the base's near half. */
const NEAR_HALF = -(FIELD_GAP + GRID.size / 4);

/**
 * Where the siege opens on screen: on the base's near half, with the fleet that won the field coming in and the heart of
 * the base it flies at both in sight (owner 2026-12-22: it opened on a base with no fleet for seconds). Null before it.
 */
export function siegeFrame(b: BattleState, size: Size, clear: Clear = NO_HUD): Frame | null {
  if (b.phase !== 'SIEGE') return null;
  const look = fieldToWorld(b.side, MEYDAN.width / 2, NEAR_HALF);
  const fleet = b.siege.units.filter((u) => u.alive && u.team === 'ATTACK');
  const middle = fleet.length === 0 ? look : { x: fleet.reduce((n, u) => n + u.x, 0) / fleet.length, y: fleet.reduce((n, u) => n + u.y, 0) / fleet.length };
  const near = zoomRange(size.width, size.height).min;
  // My Commander Ship when it is farther out than the fleet's middle: then both come in with it (phase 14 D2).
  const lead = fleet.find((u) => u.commander);
  const out = (p: { x: number; y: number }): number => Math.hypot(p.x - look.x, p.y - look.y);
  const other = lead && out(lead) > out(middle) ? lead : middle;
  const view = framedWith(onGround(look), onGround(other), { x: 0, y: 0, z: 0 }, ISO, size, clear, SIEGE_ROOM, near * SIEGE_FAR, near);
  return inTiles(lead ? broughtIn(view, size, clear, onGround(lead), LEAD_ROOM) : view);
}

/** The screen's shorter side at the liftoff (tiles): the rocket is the picture, with sky over it to climb into. */
const LIFTOFF_ACROSS = 16;

/**
 * The cargo rocket lifting off (owner 2026-12-22): the camera looks at the place it stands on, however the player has
 * turned the base, and stays there while it climbs out of the picture. Null when the battle ended on the field: none came.
 */
export function liftoffFrame(b: BattleState, size: Size): Frame | null {
  if (b.siegeAt < 0) return null;
  return { ...rocketSpotOf(b.side), zoom: Math.min(size.width, size.height) / LIFTOFF_ACROSS };
}

export function battleForce(b: BattleState): { ours: number; theirs: number } {
  let ours = 0, theirs = 0;
  if (b.phase === 'SIEGE') { for (const u of b.siege.units) if (u.alive && u.team === 'ATTACK') ours += u.hp; }
  else for (const u of b.field.ships) if (u.alive) { if (u.team === 'ATTACK') ours += u.hp; else theirs += u.hp; }
  for (const u of b.siege.buildings) if (u.isDefense && u.alive) theirs += u.hp;
  return { ours, theirs };
}

/** A Shield's lure on the ground: enemy fire at a ship inside it goes to the Shield (base tiles). */
export interface TauntRing {
  idx: number; x: number; y: number; radius: number; team: FieldShip['team'];
  /** The barrier's front: its ground angle (`ringYaw`), and what is left of it, 0–1 (K1b). */
  face: number; guard: number;
  /** A Guardian's dome (G3): its reach in base tiles, the barrier being all round it; 0 for a Shield's front. */
  dome: number;
  /**
   * Whether its lure's dashed ring is drawn: never while lining up (owner 2026-12-18), and in the fight only round a Shield
   * the player has chosen (savaş kalbi §10.4-4: a reach always on is noise under the swarm; owner 2026-12-09 M1: the home fleet's
   * piled into one red smear, "Effect'e boğmamalıyız").
   */
  lure: boolean;
}

/** Where taunting tanks draw fire and directional barriers face: separated by `taunts` vs `barrierMax > 0`. */
export function tauntRings(live: LiveRaid): TauntRing[] {
  const b = live.battle;
  if (!b) {
    // Each side's front tanks face the other's field: mine the base, the home fleet's (seen in the scout) the attacker.
    const here = fieldToWorld(live.side, 0, 0);
    const face = { ATTACK: ringYaw(here, fieldToWorld(live.side, 0, -1)), DEFENSE: ringYaw(here, fieldToWorld(live.side, 0, 1)) };
    return battleSprites(live).filter((u) => FIELD_ROLE[u.ship].taunts || (FIELD_ROLE[u.ship].barrier ?? FIELD_ROLE[u.ship].dome ?? 0) > 0)
      .map((u) => ({
        idx: u.idx, x: u.x, y: u.y, radius: TAUNT_RADIUS, team: u.team, face: face[u.team],
        guard: (FIELD_ROLE[u.ship].barrier ?? FIELD_ROLE[u.ship].dome ?? 0) > 0 ? 1 : 0,
        dome: FIELD_ROLE[u.ship].dome !== undefined ? DOME.radius : 0,
        // No lure while lining up (owner 2026-12-18: the rings over every Shield read as nothing); only its wall.
        lure: false,
      }));
  }
  if (b.phase === 'SIEGE') return siegeRings(b.siege);
  const chosen = new Set(live.chosen);
  return b.field.ships.filter((u) => u.alive && (u.taunts || u.barrierMax > 0) && u.jammed === 0).map((u) => {
    const at = fieldToWorld(b.side, u.x, u.y);
    const lure = u.taunts && u.team === 'ATTACK' && chosen.has(u.fleetIdx);
    return { idx: u.idx, ...at, radius: TAUNT_RADIUS, team: u.team, face: ringYaw(at, frontOf(b, u)), guard: u.barrierMax > 0 ? guardOf(u) : 0, dome: u.dome, lure };
  });
}

/**
 * In the siege a Shield's barrier works as on the field (Faz 5 step 5.2), so its arc stands round it the same way: facing
 * its nose, as wide as what is left. No lure: the siege has no taunt.
 */
export function siegeRings(s: SiegeState): TauntRing[] {
  return s.units.filter((u) => u.alive && u.barrierMax > 0).map((u) => ({
    idx: u.idx, x: u.x, y: u.y, radius: TAUNT_RADIUS, team: u.team,
    face: ringYaw(u, { x: u.x + Math.cos(u.face), y: u.y + Math.sin(u.face) }), guard: barrierLeft(u), dome: u.dome, lure: false,
  }));
}

/** The capsules lying now: those thrown on the field (turned onto the base's tiles), then the siege's own. */
/** Each Vortex well still open on the field (R5): where it is on the base, its reach (tiles) and its seconds left. */
export function battleWells(live: LiveRaid): { x: number; y: number; radius: number; left: number }[] {
  const b = live.battle;
  if (b?.phase !== 'FIELD') return [];
  return b.field.wells.filter((w) => w.until > b.field.tick).map((w) => ({ ...fieldToWorld(b.side, w.x, w.y), radius: WELL.radius, left: (w.until - b.field.tick) / MEYDAN.tickRate }));
}

/** Each cable now: from its Hook to the ship on it, or at the base to the gun it holds. */
export function battleCables(live: LiveRaid): Cable[] {
  const b = live.battle;
  if (!b) return [];
  if (b.phase === 'SIEGE') return b.siege.buildings.flatMap((g) => (g.held && g.alive ? [{ by: g.held.by, at: { x: g.cx, y: g.cy }, foe: false }] : []));
  return b.field.cables.map((c) => ({ by: c.by, to: c.to, foe: b.field.ships[c.by]!.team === 'DEFENSE' }));
}

/** Each Colossus charging now: the arc it will sweep, where it stands, and how far through its charge it is (0–1). */
export function battleCharges(live: LiveRaid): Charge[] {
  const b = live.battle;
  if (!b) return [];
  const whole = FIELD_ROLE.COLOSSUS.aim * MEYDAN.tickRate;
  const done = (left: number): number => Math.min(1, Math.max(0, 1 - left / whole));
  if (b.phase === 'SIEGE') {
    // Over the base it charges between two sweeps, once it stands in its place.
    return b.siege.units.filter((u) => u.alive && u.ship === 'COLOSSUS' && placed(u) && u.cooldown < whole).map((u) => ({
      idx: u.idx, x: u.x, y: u.y, reach: u.range + SWEEP.past * SIEGE_REACH, arc: [u.face - SWEEP.arc / 2, u.face + SWEEP.arc / 2], done: done(u.cooldown), foe: u.team === 'DEFENSE',
    }));
  }
  return b.field.ships.filter((u) => u.alive && u.ship === 'COLOSSUS' && u.aiming > 0).map((u) => ({
    idx: u.idx, ...fieldToWorld(b.side, u.x, u.y), reach: u.range + u.radius + SWEEP.past, arc: arcOf(b, u, u.face), done: done(u.aiming), foe: u.team === 'DEFENSE',
  }));
}

/** Field zones are numbered from here (`battleZones`): their ticks are the field's, not the siege's. */
export const FIELD_ZONE_ID = 10_000;

/** The clock a zone counts by: a field zone the field's, a siege zone the siege's. */
export const zoneTick = (b: BattleState, z: SiegeZone): number => (z.id >= FIELD_ZONE_ID ? b.field.tick : b.siege.tick);

export function battleZones(live: LiveRaid): SiegeZone[] {
  const b = live.battle;
  if (!b) return [];
  const field = b.phase === 'SIEGE' ? [] : b.field.zones.map((z, i): SiegeZone => ({
    id: FIELD_ZONE_ID + i, capsule: z.capsule, ...fieldToWorld(b.side, z.x, z.y), radius: z.radius,
    startTick: z.from, endTick: z.until, nextBoltTick: z.nextBolt, boltsLeft: z.boltsLeft,
  }));
  return [...field, ...b.siege.zones];
}

/**
 * The capsules' beats (Faz 5 step 5.8b): a capsule just thrown flies from the nearest of my ships (DROP; with none left it
 * falls from the sky), and each Plasma strike is its own BOLT. A zone is known by what and where it is and when it was
 * thrown, never by its place in the list: the field's zones are renumbered as old ones go.
 */
export class CapsuleWatcher {
  private seen = new Map<string, number>();

  observe(zones: readonly SiegeZone[], ships: readonly UnitSprite[]): SiegeMoment[] {
    const out: SiegeMoment[] = [];
    const now = new Map<string, number>();
    for (const z of zones) {
      const key = `${z.capsule}:${String(z.startTick)}:${String(z.x)}:${String(z.y)}`;
      const bolts = this.seen.get(key);
      now.set(key, z.boltsLeft);
      const at = { x1: z.x, y1: z.y };
      if (bolts === undefined) {
        const from = nearest(ships.filter((u) => u.team === 'ATTACK'), z);
        out.push({ kind: 'DROP', by: z.capsule, ...(from ? { from: from.idx, x0: from.x, y0: from.y } : { x0: z.x, y0: z.y }), ...at, flight: DROP_S });
      }
      const struck = z.capsule === 'PLASMA' ? (bolts ?? PLASMA_BOLTS) - z.boltsLeft : 0;
      for (let i = 0; i < struck; i++) out.push({ kind: 'BOLT', by: z.capsule, x0: z.x, y0: z.y, ...at });
    }
    this.seen = now;
    return out;
  }
}

const PLASMA_BOLTS = CAPSULES.PLASMA.bolts ?? 3;

function nearest<T extends { x: number; y: number }>(all: readonly T[], at: { x: number; y: number }): T | undefined {
  let best: T | undefined;
  for (const u of all) if (!best || Math.hypot(u.x - at.x, u.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y)) best = u;
  return best;
}

/** How much of a zone's time is left, 0–1: its ring counts it down (decision support: when to throw the next). */
export function zoneLeft(z: Pick<SiegeZone, 'startTick' | 'endTick'>, tick: number): number {
  if (z.endTick <= z.startTick) return 0;
  return Math.min(1, Math.max(0, (z.endTick - tick) / (z.endTick - z.startTick)));
}

/** A gun's footprint, as the rules test a Blight cloud against it (`defenses.ts` `blighted`). */
export interface GunSpot { x: number; y: number; w: number; h: number; cx: number; cy: number }
/**
 * The repair fields open now, as `mendMotes` draws them: each once its canister is down, with what it heals a second (the
 * free one by the raider's research) and my damaged ships inside, where they are drawn. `tickOf` is the clock a zone counts by.
 */
export function mendFields(zones: readonly SiegeZone[], tickOf: (z: SiegeZone) => number, boosts: SiegeBoosts, drawn: readonly UnitSprite[]): MendField[] {
  return zones.filter((z) => z.capsule === 'MEND' || z.capsule === 'FIELD_MEND').flatMap((z) => {
    const open = (tickOf(z) - z.startTick) / SIEGE.tickRate - DROP_S;
    const left = (z.endTick - tickOf(z)) / SIEGE.tickRate;
    if (open < 0 || left <= 0) return [];
    const hulls = drawn.filter((u) => u.team === 'ATTACK' && !u.faded && u.health < 1 && Math.hypot(u.x - z.x, u.y - z.y) <= z.radius)
      .map((u) => ({ idx: u.idx, ship: u.ship, x: u.x, y: u.y, h: u.h ?? SHIP_H }));
    return [{ id: z.id, x: z.x, y: z.y, radius: z.radius, open, left, rate: capsuleHeal(z.capsule, boosts), hulls }];
  });
}
/** `mendFields` of the live battle. */
export function openMends(live: LiveRaid, drawn: readonly UnitSprite[]): MendField[] {
  const b = live.battle;
  return b ? mendFields(battleZones(live), (z) => zoneTick(b, z), b.siege.boosts, drawn) : [];
}

export interface ZoneBite { capsule: CapsuleType; idx?: number; x: number; y: number }

/**
 * What Rage and Blight touch now, as the rules do: Rage my ships inside, Blight the enemy's ships inside and
 * the guns it reaches any part of (owner 2026-12-16: "Kuşatmada toplara etki etsin"). The mends are drawn by
 * `mendMotes`; Smoke, Plasma and Breaker bite through their own beats, not each hull.
 */
export function zoneBites(zones: readonly SiegeZone[], ships: readonly UnitSprite[], guns: readonly GunSpot[]): ZoneBite[] {
  const out: ZoneBite[] = [];
  for (const z of zones) {
    const team = z.capsule === 'BLIGHT' ? 'DEFENSE' : z.capsule === 'RAGE' ? 'ATTACK' : null;
    if (!team) continue;
    for (const u of ships) if (u.team === team && Math.hypot(u.x - z.x, u.y - z.y) <= z.radius) out.push({ capsule: z.capsule, idx: u.idx, x: u.x, y: u.y });
    if (z.capsule !== 'BLIGHT') continue;
    for (const g of guns) {
      const dx = Math.max(g.x - z.x, 0, z.x - (g.x + g.w)), dy = Math.max(g.y - z.y, 0, z.y - (g.y + g.h));
      if (dx * dx + dy * dy <= z.radius * z.radius) out.push({ capsule: z.capsule, x: g.cx, y: g.cy });
    }
  }
  return out;
}

/** A field drawn on the ground: the chosen one, my deploy strip on it, the neutral strip between the sides, or another side's field to tap. */
export interface FieldFrame { kind: 'CHOSEN' | 'STRIP' | 'NEUTRAL' | 'OTHER'; corners: { x: number; y: number }[] }

const frameOf = (side: Parameters<typeof fieldToWorld>[0], kind: FieldFrame['kind'], y0: number, y1: number): FieldFrame =>
  ({ kind, corners: [[0, y0], [MEYDAN.width, y0], [MEYDAN.width, y1], [0, y1]].map(([x, y]) => fieldToWorld(side, x!, y!)) });

/** What stage the fields are drawn for: lining up, the fleets fighting, or the siege. */
export type FrameStage = 'PICK' | 'SIDE' | 'PLAN' | 'FIELD' | 'SIEGE';
export function frameStage(live: LiveRaid): FrameStage {
  if (live.battle) return live.battle.phase === 'SIEGE' ? 'SIEGE' : 'FIELD';
  return live.step === 'FORM' ? 'PLAN' : live.asking ? 'SIDE' : 'PICK';
}

/** Lining up with a ship in hand, by its card or already carried: my strip stands out as the place for it (design audit A8). */
export const stripArmed = (live: LiveRaid): boolean => live.phase === 'SCOUT' && live.step === 'FORM' && (live.chosenType !== null || live.held !== null);

/** Choosing: all four fields alike, the one touched standing out; lining up: that field and my strip; fighting: that field. */
export function fieldFrames(live: LiveRaid): FieldFrame[] {
  return framesFor(live.battle?.side ?? live.side, frameStage(live));
}
export function framesFor(side: Parameters<typeof fieldToWorld>[0], stage: FrameStage): FieldFrame[] {
  if (stage === 'SIEGE') return [];
  if (stage === 'FIELD') return [frameOf(side, 'CHOSEN', 0, MEYDAN.depth)];
  // Owner 2026-12-09: the strip between the two sides where no one lines up, seen on the touched field and lining up.
  const neutral = frameOf(side, 'NEUTRAL', MEYDAN.deploy, MEYDAN.deploy + MEYDAN.neutral);
  if (stage === 'PLAN') return [frameOf(side, 'CHOSEN', 0, MEYDAN.depth), neutral, frameOf(side, 'STRIP', MEYDAN.depth - MEYDAN.deploy, MEYDAN.depth)];
  if (stage === 'PICK') return BASE_SIDES.map((other) => frameOf(other, 'OTHER', 0, MEYDAN.depth));
  return [
    frameOf(side, 'CHOSEN', 0, MEYDAN.depth),
    neutral,
    ...BASE_SIDES.filter((other) => other !== side).map((other) => frameOf(other, 'OTHER', 0, MEYDAN.depth)),
  ];
}

/**
 * The neutral strip's hatching, painted on the deck like a no-stand zone: lines at 45° every `step` tiles, each clipped to
 * the strip, as [from, to] in base tiles.
 */
export function neutralHatch(frame: FieldFrame, step: number): [{ x: number; y: number }, { x: number; y: number }][] {
  const c0 = frame.corners[0]!, c1 = frame.corners[1]!, c3 = frame.corners[3]!;
  const at = (u: number, v: number) => ({ x: c0.x + (c1.x - c0.x) * (u / MEYDAN.width) + (c3.x - c0.x) * (v / MEYDAN.neutral), y: c0.y + (c1.y - c0.y) * (u / MEYDAN.width) + (c3.y - c0.y) * (v / MEYDAN.neutral) });
  const lines: [{ x: number; y: number }, { x: number; y: number }][] = [];
  const d = MEYDAN.neutral;
  for (let c = -d + step / 2; c < MEYDAN.width; c += step) {
    const from = Math.max(0, -c / d), to = Math.min(1, (MEYDAN.width - c) / d);
    if (to > from) lines.push([at(c + d * from, d * from), at(c + d * to, d * to)]);
  }
  return lines;
}

/**
 * A mark in each field's very middle while choosing (owner 2026-12-07): "attack from here, toward the base". Three
 * chevrons along the way in, `gap` tiles apart, each drawn `size` tiles square (the arrow fills about half of it);
 * `reach` is how far from the middle the outermost one is drawn: inside the neutral strip, clear of a lined-up foe
 * (owner 2026-12-09: the arrows and the foe's fleet ran into one another).
 */
export const MARK = { gap: 4.2, size: 7.5, reach: 4.2 + 7.5 * 0.3 } as const;
export interface FieldMark { side: BaseSide; x: number; y: number; hot: boolean }
export function fieldMarks(live: LiveRaid): FieldMark[] {
  if (live.battle || live.step !== 'SIDE') return [];
  return BASE_SIDES.map((side) => ({ side, ...fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth / 2), hot: live.asking && live.side === side }));
}

/** Where a fleet ship is drawn now, in base tiles (the middle of its living bodies), or null when it is lost or unplaced. */
function fleetShipAt(live: LiveRaid, k: number): { x: number; y: number } | null {
  const b = live.battle;
  if (!b) { const p = placeOf(live, k); return p ? fieldToWorld(live.side, p.x, p.y) : null; }
  const at = shipsAt(b);
  const bodies = b.phase === 'SIEGE'
    ? b.siege.units.filter((u) => u.alive && u.team === 'ATTACK' && u.drop === k)
    : b.field.ships.filter((u) => u.alive && u.team === 'ATTACK' && u.fleetIdx === k);
  const points = bodies.flatMap((u) => { const p = at.get(u.idx); return p ? [p] : []; });
  if (points.length === 0) return null;
  return { x: points.reduce((a, p) => a + p.x, 0) / points.length, y: points.reduce((a, p) => a + p.y, 0) / points.length };
}

/** A thin ring on the ground under each chosen ship (owner 2026-12-07), as wide as the room the ship takes. */
export interface ChosenRing { k: number; x: number; y: number; radius: number }
export function chosenRings(live: LiveRaid): ChosenRing[] {
  // While the field takes no order (one just given, or none left) a ring there would promise one (owner 2026-12-15). The
  // group stays chosen and its rings come back when it can be sent again.
  if (live.battle?.phase === 'FIELD' && !canFocus(live)) return [];
  // The card's ship in the hand: where it will stand once let go (owner 2026-12-22).
  const held = !live.battle && live.held?.ok ? live.held : null;
  if (held) return [{ k: -1, ...fieldToWorld(live.side, held.x, held.y), radius: (held.ship === COMMANDER_CARD ? roomAt(live, COMMANDER) : roomOf(held.ship)) + 0.25 }];
  return live.chosen.flatMap((k) => {
    const at = live.dragged?.some((d) => d.k === k) ? null : fleetShipAt(live, k);
    return at ? [{ k, ...at, radius: roomAt(live, k) + 0.25 }] : [];
  });
}

/** How long the ability's reach stays drawn (`showReach`). */
const REACH_TICKS = 60;
/** The ability's reach round my Commander Ship, once its shut key was pressed (design audit A7). */
export function abilityReach(live: LiveRaid): { hull: CommanderHull; x: number; y: number; radius: number } | null {
  const b = live.battle;
  if (!b || live.reachAt === undefined || b.tick - live.reachAt > REACH_TICKS) return null;
  const rt = b.phase === 'SIEGE' ? b.siege.commanderRuntime : b.field.commanderRuntime?.ATTACK;
  if (!rt) return null;
  const at = shipsAt(b).get('unitIdx' in rt ? rt.unitIdx : rt.shipIdx);
  return at ? { hull: rt.hull, x: at.x, y: at.y, radius: ABILITY_REACH[rt.hull][b.phase === 'SIEGE' ? 'siege' : 'field'] } : null;
}

/** How long an order's target mark stays, and its lines from the ships sent (owner 2026-12-07: "they took the order"). */
const MARK_TICKS = 75;
const LINE_TICKS = 24;

/**
 * An order's mark on what it was sent at (a building, or on the field a foe ship, `ship:<idx>`): where, how high, how far
 * through its time (0–1), and the ships' lines while they last.
 */
/**
 * THE ORDER'S TRAIL (owner 2026-12-18: the red lines from each ship looked ugly). One line of chevrons on the ground from
 * the middle of the ships sent to just short of the target's edge, `gap` apart, pointing at it; the farthest are dropped
 * past `most`, so the trail always ends at the target.
 */
export const TRAIL = { gap: 2.4, most: 7, size: 1.9 } as const;
export function orderTrail(m: TargetMark): { dir: { x: number; y: number }; points: { x: number; y: number }[] } {
  const n = m.from.length;
  const sx = m.from.reduce((a, p) => a + p.x, 0) / Math.max(1, n);
  const sy = m.from.reduce((a, p) => a + p.y, 0) / Math.max(1, n);
  const dx = m.x - sx, dy = m.y - sy, d = Math.hypot(dx, dy) || 1;
  const dir = { x: dx / d, y: dy / d };
  const stop = d - m.size * 0.6;
  if (n === 0 || stop < TRAIL.gap * 2) return { dir, points: [] };
  const count = Math.min(TRAIL.most, Math.floor(stop / TRAIL.gap));
  const points = Array.from({ length: count }, (_, i) => {
    const along = stop - (count - 1 - i) * TRAIL.gap;
    return { x: sx + dir.x * along, y: sy + dir.y * along };
  });
  return { dir, points };
}

export interface TargetMark { building: string; x: number; y: number; height: number; size: number; age: number; from: { x: number; y: number }[] }
export function targetMarks(live: LiveRaid): TargetMark[] {
  const b = live.battle;
  if (!b) return [];
  const out: TargetMark[] = [];
  for (const c of live.commands) {
    if (isFocusCommand(c)) {
      // A focus order (owner 2026-12-15): each living foe of the group named, marked where it flies.
      const ticks = b.tick - c.tick;
      if (b.phase !== 'FIELD' || ticks < 0 || ticks >= MARK_TICKS) continue;
      const at = shipsAt(b);
      const from = ticks < LINE_TICKS ? c.ships.flatMap((k) => { const p = fleetShipAt(live, k); return p ? [p] : []; }) : [];
      for (const u of b.field.ships) {
        const p = at.get(u.idx);
        if (!u.alive || u.team !== 'DEFENSE' || !c.foes.includes(u.fleetIdx) || !p) continue;
        const first = !out.some((m) => m.from.length > 0);
        out.push({ building: `ship:${u.idx}`, ...p, height: flightHeight(u) + 0.5, size: (u.commander ? u.radius : roomOf(u.ship)) * 2, age: ticks / MARK_TICKS, from: first ? from : [] });
      }
      continue;
    }
    if (!isOrderCommand(c)) continue;
    const ticks = b.tick - c.tick;
    const u = b.siege.buildings.find((x) => x.id === c.building);
    if (ticks < 0 || ticks >= MARK_TICKS || !u?.alive) continue;
    const from = ticks < LINE_TICKS ? c.ships.flatMap((k) => { const p = fleetShipAt(live, k); return p ? [p] : []; }) : [];
    const size = Math.max(u.w, u.h);
    out.push({ building: u.id, x: u.cx, y: u.cy, height: 1.4 + size * 0.45, size, age: ticks / MARK_TICKS, from });
  }
  return out;
}
