import { COC_TRAPS, applyWideHold, destructionPercent, lootTaken, starsOf, type CommanderHull, type LayoutItem, type LootTable, type ShipType, type StoredResource, type TreeLevels } from '@astera/rules/base2d';
import { moveNumbers, type Renumbering } from './renumber.js';
import { EMP_TRAP_FUSE_TICKS, RUN_UP, SIEGE, SIEGE_REACH, SWEEP, avenges, mendFatigue, placed, shipProfile, siegeResult, type PartState, type SiegeEvent, type SiegeMark, type SiegeState, type SiegeUnit } from '@astera/rules/siege2d';
import { sceneItems, type SceneItem } from './baseView.js';
import { KIT_OBSTACLES } from './kitModels.js';
import type { Motion } from './machines.js';

/**
 * WHAT THE LIVE RAID DRAWS (notebook §10.7, step 4.7b). The field from the siege as it stands:
 * a fallen building is rubble (the kit's rubble pile), a broken wall is gone, an armed trap and an
 * unrevealed defense are not there until they act. `SiegeWatcher` names the moments the effects
 * tell; `unitSprites` the ships on the field.
 */
const RUBBLE = KIT_OBSTACLES.DEBRIS!.node;
const N = 42;

/** The barrier with its field out: the posts only. */
export const darkened = (items: readonly SceneItem[]): SceneItem[] => items.map((i) => (i.kind === 'WALL' ? { ...i, dark: true } : i));

/** `silenced`: an EMP holds the base; its posts stand dark, with no field, to the end. */
export function fieldItems(layout: readonly LayoutItem[], siege: SiegeState | null, silenced = false): SceneItem[] {
  const items = silenced ? darkened(sceneItems(layout)) : sceneItems(layout);
  if (!siege) return items;
  const byId = new Map(siege.buildings.map((b) => [b.id, b]));
  const traps = new Map(siege.traps.map((t) => [t.id, t]));
  return items.flatMap((item): SceneItem[] => {
    if (item.kind === 'WALL') return silenced || siege.walls[item.y * N + item.x]! > 0 ? [item] : [];
    if (item.kind === 'TRAP') {
      const trap = traps.get(item.id);
      if (trap?.armed === false) return [{ ...item, ruin: true }];
      if (trap && (trap.fuse ?? 0) > 0) return [item];
      return [];
    }
    if (item.kind !== 'BUILDING') return [item];
    const b = byId.get(item.id);
    if (!b) return [item];
    if (!b.alive) return [{ ...item, ruin: true, node: RUBBLE, yaw: 0, scale: item.span / 2 }];
    return b.revealed ? [item] : [];
  });
}

/**
 * SHOT: a defense (or a defending ship) fires; BLOW: an attacking ship strikes; HEAL: a Repair ship mends; HIT: a
 * building (`id`) or a wall piece (`wall`, where it stands) loses health; TRAP: a trap goes off; FALL: a building falls; BREAK: a wall piece goes; LAND: a ship
 * is dropped; OUT: a garrison ship comes out; LOSS: a ship is lost; BURST: a mortar's shell goes off. `by` is the type that acts, `from`
 * and `to` the ships it is between (their drawn places are the crowd's). DROP: a capsule (`by`) is thrown from ship `from`
 * and lands at (x1, y1) after `flight` s; BOLT: one of a Plasma capsule's strikes (`CapsuleWatcher`).
 * The mid and end game (2026-12-24): HOOKED: a cable bites; REFLECT: a Mirror sends a shot back; SWEEP: a Colossus's
 * beam runs its arc; CRUSH: a Vortex's well closes; BOUNCE: a Ricochet's hop, out of the hull or building it struck;
 * PLATE: a plate takes a blow whole; SHARE: a Tether passes its part of a blow on; EVADE: a leap; AVENGE: a loaded blow.
 */
export interface SiegeMoment {
  kind: 'SHOT' | 'BLOW' | 'HEAL' | 'HIT' | 'TRAP' | 'TRAP_ARM' | 'FALL' | 'BREAK' | 'LAND' | 'OUT' | 'LOSS' | 'AIM' | 'GUARD' | 'SHATTER' | 'RAISE' | 'DEFLECT' | 'SHRED' | 'SHRAPNEL' | 'DROP' | 'BOLT'
    | 'HOOKED' | 'REFLECT' | 'SWEEP' | 'CRUSH' | 'BOUNCE' | 'PLATE' | 'SHARE' | 'EVADE' | 'AVENGE' | 'BURST' | 'HERO_ACTIVE' | 'HERO_SHOCK';
  id?: string; by?: string; from?: number; to?: number;
  /** True when the acting or fallen unit is a Commander Ship (heroic detonation/VFX scale). */
  commander?: boolean;
  /** The blow of the Commander Ship that beats the one it struck (`commanderEdge`). */
  edge?: boolean;
  /** A building's side in tiles. */
  size?: number;
  /** A heal: how much it mended each ship it reached, rounded. A round landing on a ship: how much it took. */
  amount?: number;
  /** On the field: seconds a shot flies before it lands; seconds a gun aims before it fires (owner 2026-12-07). */
  flight?: number;
  aim?: number;
  /** A Lancer's lance (K2): where it strikes each ship it goes through, and when (seconds after it leaves). */
  through?: readonly { x: number; y: number; delay: number }[];
  /** A Colossus's sweep: the ground angles (radians, x to y) its beam runs between, in the order it strikes. */
  arc?: readonly [number, number];
  /** A death's shrapnel, a sweep's beam: how far (base tiles) it reaches. */
  reach?: number;
  /** A Guardian's dome stopped the shot (at its edge, x1/y1), broke or came back (G3): its reach in base tiles. */
  dome?: number;
  /** An aim's side: the defender's draws in the base's warm colour. */
  foe?: boolean;
  /** A HIT on a wall piece rather than a building (owner 2026-12-15: the blows on a wall could not be told). */
  wall?: boolean;
  /**
   * A field shot (savaş okunabilirliği R1, 2026-12-17): the engine tells each round's landing as its own moment (HIT,
   * DEFLECT, GUARD), so the shot draws its flight and its weapon's mark, never the hull's hurt.
   */
  hurtApart?: boolean;
  /** A shot a barrier stops on its way: it ends on the Shield's (`to`) or at a dome's edge (no `to`), nothing lands past it. */
  blocked?: boolean;
  /** A round landing on a ship (HIT, DEFLECT): the share of the ship's whole health it took, 0–1. */
  weight?: number;
  /** A glancing round (DEFLECT): the share of its blow that got through the armour, 0–1. */
  share?: number;
  /** A mend (R2): its strength now, the rules' mend fatigue, 1 whole to 0.35 at the floor. */
  pace?: number;
  /** A hit in a big moment (R4): a Lancer's pierce, a Bomber's burst, a wreck's shrapnel, a Colossus's sweep; its damage is told as a number. */
  an?: 'LANCE' | 'BOMB' | 'WRECK' | 'SWEEP';
  /** An Assassin's first round that lands (R8): heavy, torn, with its own sound and a "!" number. */
  first?: boolean;
  /** A mend's splash on a hull beside the one it was meant for: only its crosses rise, one flow a healer (GF-15). */
  splash?: boolean;
  /** A Bulwark's cleave (R6): the ships its blast swept into from the one it struck, and where they are (base tiles). */
  sweep?: readonly { idx: number; x: number; y: number }[];
  x0: number; y0: number; x1: number; y1: number;
}

/** A Shield's barrier left, 0–1: nothing while it is down (as on the field, K1b). */
export const barrierLeft = (u: Pick<SiegeUnit, 'barrier' | 'barrierMax' | 'down'>): number =>
  (u.down > 0 || u.barrierMax <= 0 ? 0 : u.barrier / u.barrierMax);

/**
 * Compares each frame with the last, for what the siege does not tell as it happens (`siegeMoments` draws the blows): who
 * was mended, landed, fell, broke or was lost.
 */
export class SiegeWatcher {
  private unitCooldown: number[] = [];
  private unitHp: number[] = [];
  private armed: boolean[] = [];
  private fusing: boolean[] = [];
  private alive: boolean[] = [];
  private walls: Uint8Array | null = null;
  private down: number[] = [];
  private plates: number[] = [];
  private dash: number[] = [];
  private grief: number[] = [];

  observe(s: SiegeState): SiegeMoment[] {
    const out: SiegeMoment[] = [];
    for (const u of s.units) {
      const at = { by: u.ship, from: u.idx, x0: u.x, y0: u.y, x1: u.x, y1: u.y };
      const was = this.unitHp[u.idx];
      if (was === undefined) out.push({ kind: u.team === 'ATTACK' ? 'LAND' : 'OUT', ...at });
      else if (was > 0 && !u.alive) out.push({ kind: 'LOSS', ...at, foe: u.team === 'DEFENSE', ...(u.commander ? { commander: true } : {}) });
      this.unitHp[u.idx] = u.alive ? u.hp : 0;
    }
    for (const u of s.units) {
      const acted = u.alive && u.cooldown > (this.unitCooldown[u.idx] ?? 0);
      this.unitCooldown[u.idx] = u.cooldown;
      if (!acted || !u.healer) continue;
      // What it put back, where it did, as on the field (battleView `fieldMoments`): one flow, the rest its splash.
      const pace = mendFatigue((s.tick - (s.firstDropTick ?? s.tick)) / SIEGE.tickRate);
      u.mends.forEach(({ to, amount }, i) => {
        const o = s.units[to];
        if (o) out.push({ kind: 'HEAL', by: u.ship, from: u.idx, to, x0: u.x, y0: u.y, x1: o.x, y1: o.y, amount: Math.round(amount), weight: amount / o.maxHp, pace, ...(i > 0 ? { splash: true } : {}) });
      });
    }
    out.push(...this.acts(s));
    // A Shield's barrier, as on the field (Faz 5): its breaking, its coming back (K1/K1b).
    for (const u of s.units) {
      if (u.barrierMax <= 0) continue;
      const wasDown = this.down[u.idx];
      this.down[u.idx] = u.down;
      if (!u.alive || wasDown === undefined) continue;
      const front = { x1: u.x + Math.cos(u.face), y1: u.y + Math.sin(u.face) };
      const dome = u.dome > 0 ? { dome: u.dome } : {};
      if (wasDown === 0 && u.down > 0) out.push({ kind: 'SHATTER', by: u.ship, from: u.idx, x0: u.x, y0: u.y, ...front, ...dome });
      else if (wasDown > 0 && u.down === 0) out.push({ kind: 'RAISE', by: u.ship, from: u.idx, x0: u.x, y0: u.y, ...front, ...dome });
    }
    for (const t of s.traps) {
      const isFusing = t.armed && (t.fuse ?? 0) > 0;
      if (!(this.fusing[t.idx] ?? false) && isFusing) {
        out.push({
          kind: 'TRAP_ARM',
          by: t.type,
          x0: t.cx,
          y0: t.cy,
          x1: t.cx,
          y1: t.cy,
          reach: COC_TRAPS[t.type].combat.damageRadius / 100,
          flight: (t.fuse ?? EMP_TRAP_FUSE_TICKS) / SIEGE.tickRate,
        });
      }
      this.fusing[t.idx] = isFusing;
      if ((this.armed[t.idx] ?? true) && !t.armed) out.push({ kind: 'TRAP', by: t.type, x0: t.cx, y0: t.cy, x1: t.cx, y1: t.cy });
      this.armed[t.idx] = t.armed;
    }
    for (const b of s.buildings) {
      const at = { id: b.id, by: b.type, x0: b.cx, y0: b.cy, x1: b.cx, y1: b.cy };
      if ((this.alive[b.idx] ?? true) && !b.alive) out.push({ kind: 'FALL', size: Math.max(b.w, b.h), ...at });
      this.alive[b.idx] = b.alive;
    }
    const walls = this.walls ??= Uint8Array.from(s.walls, (hp) => (hp > 0 ? 1 : 0));
    for (let i = 0; i < walls.length; i++) {
      if (!walls[i] || s.walls[i]! > 0) continue;
      walls[i] = 0;
      const x = (i % N) + 0.5, y = Math.floor(i / N) + 0.5;
      out.push({ kind: 'BREAK', x0: x, y0: y, x1: x, y1: y });
    }
    return out;
  }

  /** What the mid and end game ships and parts did since the last look (2026-12-24), as the field tells it. */
  private acts(s: SiegeState): SiegeMoment[] {
    const out: SiegeMoment[] = [];
    for (const u of s.units) {
      const me = { by: u.ship, from: u.idx, x0: u.x, y0: u.y, x1: u.x, y1: u.y, foe: u.team === 'DEFENSE' };
      const plates = this.plates[u.idx], dash = this.dash[u.idx], grief = this.grief[u.idx];
      if (plates !== undefined && u.plates < plates) out.push({ ...me, kind: 'PLATE', to: u.idx });
      if (dash === 0 && u.dash > 0) out.push({ ...me, kind: 'EVADE' });
      if (grief !== undefined && u.alive && avenges({ ...u, grief }) && u.grief === 0) out.push({ ...me, kind: 'AVENGE' });
      this.plates[u.idx] = u.plates;
      this.dash[u.idx] = u.dash;
      this.grief[u.idx] = u.grief;
    }
    return out;
  }
}

/** A blow this hard or harder on a building or a wall piece is a whole one (`weight` 1). Its share of the building's
 *  health would read every blow light: half of them take under 3 % (measured over 7470, 2026-12-30). */
const WHOLE_BLOW = 200;
/** A round whose armour kept this much of it or more glances off, as on the field (rules' `queueHit`). */
const GLANCES = 0.4;
/** The ships whose every blow is a big moment (R4), by what they strike with. */
export const BIG_BLOW: Partial<Record<ShipType, 'LANCE' | 'BOMB' | 'SWEEP'>> = { LANCER: 'LANCE', BOMBER: 'BOMB', COLOSSUS: 'SWEEP' };

/** Where a mark stands, and the ship it is (`to`); a building is struck where ship `striker` strikes it, or in its middle. */
function markAt(s: SiegeState, mark: SiegeMark, striker?: number): { to?: number; x1: number; y1: number } | null {
  if (mark.kind === 'WALL') return { x1: (mark.idx % N) + 0.5, y1: Math.floor(mark.idx / N) + 0.5 };
  if (mark.kind === 'UNIT') { const u = s.units[mark.idx]; return u ? { to: u.idx, x1: u.x, y1: u.y } : null; }
  const b = s.buildings[mark.idx];
  if (!b) return null;
  return striker === undefined ? { x1: b.cx, y1: b.cy } : strikeSpot(b, striker);
}

/**
 * The siege's events as moments (owner 2026-12-29: the siege strikes as the field does), the twin of battleView's
 * `fieldMoments`: a shot draws its flight, and where it lands is its own moment, told as it lands — a HIT, a glancing
 * DEFLECT, or the GUARD of the barrier that stopped it. A trap's or a capsule's blow is drawn by its own fire.
 */
export function siegeMoments(s: SiegeState, events: readonly SiegeEvent[]): SiegeMoment[] {
  const out: SiegeMoment[] = [];
  const seconds = (ticks: number): number => ticks / SIEGE.tickRate;
  let wreck: SiegeUnit | undefined;
  for (const e of events) {
    if (e.kind === 'SHOT') {
      const ship = e.by.kind === 'UNIT' ? s.units[e.by.idx] : undefined, gun = e.by.kind === 'BUILDING' ? s.buildings[e.by.idx] : undefined;
      const wall = e.stop ? s.units[e.stop.by] : undefined;
      // A dome stops it at its edge, where the rules say, and not on the Guardian under it: no `to`, as its GUARD.
      const end = e.stop && wall ? (wall.dome > 0 ? { x1: e.stop.x, y1: e.stop.y } : { to: wall.idx, x1: wall.x, y1: wall.y }) : markAt(s, e.to, ship?.idx);
      if (!end) continue;
      const flies = { flight: seconds(e.flight), hurtApart: true, ...(wall ? { blocked: true } : {}) };
      if (ship) out.push({ kind: ship.team === 'ATTACK' ? 'BLOW' : 'SHOT', by: ship.ship, from: ship.idx, x0: ship.x, y0: ship.y, ...end, ...flies });
      else if (gun) out.push({ kind: 'SHOT', by: gun.type, id: gun.id, x0: gun.cx, y0: gun.cy, ...end, ...flies });
    } else if (e.kind === 'HIT') {
      const torn = e.by === null && wreck?.x === e.x && wreck.y === e.y ? wreck : undefined;
      const ship = torn ?? (e.by?.kind === 'UNIT' ? s.units[e.by.idx] : undefined), gun = e.by?.kind === 'BUILDING' ? s.buildings[e.by.idx] : undefined;
      const at = markAt(s, e.to, torn ? undefined : ship?.idx);
      if (!at) continue;
      const b = e.to.kind === 'BUILDING' ? s.buildings[e.to.idx] : undefined, u = e.to.kind === 'UNIT' ? s.units[e.to.idx] : undefined;
      const mark = { ...(b ? { id: b.id, size: Math.max(b.w, b.h) } : e.to.kind === 'WALL' ? { wall: true } : {}), x0: e.x, y0: e.y, ...at };
      if (!ship && !gun) { if (!u) out.push({ kind: 'HIT', ...mark }); continue; }
      const glances = u !== undefined && e.absorbed >= (e.amount + e.absorbed) * GLANCES && e.absorbed > 0.5;
      const an = torn ? 'WRECK' : ship && e.to.kind !== 'WALL' ? BIG_BLOW[ship.ship] : undefined;
      out.push({
        kind: glances ? 'DEFLECT' : 'HIT', by: ship?.ship ?? gun!.type, ...(ship ? { from: ship.idx } : {}), ...mark,
        amount: e.amount, weight: u ? e.amount / u.maxHp : Math.min(1, e.amount / WHOLE_BLOW), foe: ship ? ship.team === 'DEFENSE' : true,
        ...(glances ? { share: e.amount / (e.amount + e.absorbed) } : {}), ...(an ? { an } : {}),
      });
    } else if (e.kind === 'BURST') {
      // A Bomber's is drawn by the shot that made it, as on the field.
      const gun = e.by.kind === 'BUILDING' ? s.buildings[e.by.idx] : undefined;
      if (gun) out.push({ kind: 'BURST', by: gun.type, x0: e.x, y0: e.y, x1: e.x, y1: e.y, reach: e.radius, ...(e.stopped ? { blocked: true } : {}) });
    } else if (e.kind === 'BLOCK') {
      const w = s.units[e.by]!;
      out.push({ kind: 'GUARD', by: w.ship, x0: e.from.x, y0: e.from.y, foe: w.team === 'DEFENSE', ...(w.dome > 0 ? { x1: e.x, y1: e.y, dome: w.dome } : { to: w.idx, x1: w.x, y1: w.y }) });
    } else if (e.kind === 'RICOCHET') {
      const a = s.buildings[e.from]!, b = s.buildings[e.to]!, u = s.units[e.by]!;
      out.push({ kind: 'BOUNCE', by: u.ship, x0: a.cx, y0: a.cy, x1: b.cx, y1: b.cy, flight: seconds(e.flight), foe: u.team === 'DEFENSE' });
    } else if (e.kind === 'TETHER') {
      const a = s.units[e.from]!, b = s.units[e.to]!;
      if (!out.some((m) => m.kind === 'SHARE' && m.from === a.idx && m.to === b.idx)) out.push({ kind: 'SHARE', by: a.ship, from: a.idx, to: b.idx, x0: a.x, y0: a.y, x1: b.x, y1: b.y, foe: a.team === 'DEFENSE' });
    } else {
      const u = s.units[e.by]!;
      const me = { by: u.ship, from: u.idx, x0: u.x, y0: u.y }, foe = u.team === 'DEFENSE';
      if (e.kind === 'SHRAPNEL') { wreck = u; out.push({ kind: 'SHRAPNEL', by: u.ship, x0: u.x, y0: u.y, x1: u.x, y1: u.y, reach: e.radius }); }
      else if (e.kind === 'AIM') { const at = u.target && markAt(s, u.target, u.idx); if (at) out.push({ kind: 'AIM', ...me, ...at, aim: seconds(e.ticks), foe }); }
      else if (e.kind === 'REFLECT') { const gun = s.buildings[e.to]!; out.push({ kind: 'REFLECT', ...me, x1: gun.cx, y1: gun.cy, flight: seconds(e.flight), foe }); }
      else {
        const reach = u.range + SWEEP.past * SIEGE_REACH;
        out.push({ kind: 'SWEEP', ...me, x1: u.x + Math.cos(e.face) * reach, y1: u.y + Math.sin(e.face) * reach, reach, arc: [e.face - SWEEP.arc / 2, e.face + SWEEP.arc / 2], flight: seconds(e.ticks), foe });
      }
    }
  }
  return out;
}

/** Where on a building's body a ship strikes: each in its own place, spread by the golden angle. */
export function strikeSpot(b: { cx: number; cy: number; w: number; h: number }, idx: number): { x1: number; y1: number } {
  const turn = idx * 2.399963;
  const out = Math.min(b.w, b.h) * 0.34 * Math.sqrt(((idx * 0.618034) % 1) * 0.85 + 0.15);
  return { x1: b.cx + Math.cos(turn) * out, y1: b.cy + Math.sin(turn) * out };
}

/** Where what a ship is after stands: its spot on a building, a wall tile's centre, a ship (where that is drawn). */
function aimOf(s: SiegeState, { idx, target }: Pick<SiegeState['units'][number], 'idx' | 'target'>, drawnAt?: Drawn): { x: number; y: number } | null {
  if (!target) return null;
  if (target.kind === 'BUILDING') {
    const b = s.buildings[target.idx];
    if (!b) return null;
    const spot = strikeSpot(b, idx);
    return { x: spot.x1, y: spot.y1 };
  }
  if (target.kind === 'WALL') return { x: (target.idx % N) + 0.5, y: Math.floor(target.idx / N) + 0.5 };
  const u = s.units[target.idx];
  return u ? drawnAt?.(u.idx) ?? { x: u.x, y: u.y } : null;
}

/** A hurt wall piece still standing, by its tile: what is left of it, 0–1 (owner 2026-12-15). */
export interface WallBar { tile: number; x: number; y: number; health: number }

export function wallBars(s: SiegeState): WallBar[] {
  const out: WallBar[] = [];
  for (let i = 0; i < s.walls.length; i++) {
    const hp = s.walls[i]!, max = s.wallMaxHp[i]!;
    if (hp > 0 && hp < max) out.push({ tile: i, x: (i % N) + 0.5, y: Math.floor(i / N) + 0.5, health: hp / max });
  }
  return out;
}

/** The buildings that smoke, by id: half gone, their power is cut and their lights are out (review 2026-12-31; `Live.dark`). */
export const powerCut = (s: SiegeState | null): string => (s ? s.buildings.filter((b) => b.alive && b.maxHp > 0 && b.hp / b.maxHp <= 0.5).map((b) => b.id).join('|') : '');
/** A hurt building still standing (CoC shows its bar only once it is hit); at half health or less it smokes, at a quarter it burns. */
export interface BuildingBar { id: string; x: number; y: number; size: number; health: number; smoking: boolean; burning: boolean }

export function buildingBars(s: SiegeState): BuildingBar[] {
  return s.buildings.filter((b) => b.alive && b.revealed && b.hp < b.maxHp).map((b) => {
    const health = b.maxHp > 0 ? b.hp / b.maxHp : 0;
    return { id: b.id, x: b.cx, y: b.cy, size: Math.max(b.w, b.h), health, smoking: health <= 0.5, burning: health <= 0.25 };
  });
}

export interface UnitSprite { idx: number; ship: ShipType; /** Commander Ship hull when this unit is a flagship (rendered with its dedicated 3D GLB). */ commander?: CommanderHull; team: 'ATTACK' | 'DEFENSE'; x: number; y: number; health: number; faded: boolean; /** A Shield's barrier left, 0–1 (0 while broken); none for other ships (K1b). */ guard?: number; /** A broken barrier's return, 0 just broken to 1 raised (R3); none while it stands. */ back?: number; /** An EMP has it: it cannot fire or hold a barrier. */ jammed?: boolean; /** Its armour is torn (a Shredder's), for as long as it lasts (R5). */ shredded?: boolean; /** A Rage capsule drives it (R5): its engines burn red-violet. */ raged?: boolean; /** Its next blow is loaded (a full Run-up, an Avenger's three fallen): its engines burn longer. */ charged?: boolean; /** In the player's hand over the field, not yet set down. */ held?: boolean; /** Held over a place it cannot have: drawn red. */ barred?: boolean; /** 1 high above, 0 down. */ fall?: number; /** The height it is drawn at, before the fall. */ h?: number; /** Nose down, and turn about its own up axis (radians): a role's drawn motion. */ pitch?: number; spin?: number; /** What it asks of its drives (`Thrust`), and how far they leap at the order to attack. */ pace?: number; flare?: number; }

/** A ship whose next blow is loaded: run up all the way (`full` tiles), or enough of its side fallen near it. */
export const loadedBlow = (u: PartState, full: number): boolean => (u.runUpPct > 0 && u.run >= full) || avenges(u);

export function unitSprites(s: SiegeState): UnitSprite[] {
  return s.units.filter((u) => u.alive).map((u) => ({
    idx: u.idx, ship: u.ship, ...(u.commander ? { commander: u.commander } : {}), team: u.team, x: u.x, y: u.y, health: u.maxHp > 0 ? u.hp / u.maxHp : 0, faded: u.stealth > 0,
    ...(u.barrierMax > 0 ? { guard: barrierLeft(u) } : {}), ...(loadedBlow(u, RUN_UP.siegeTiles) ? { charged: true } : {}),
  }));
}

/** The live score: destruction, stars, and the battle's seconds left (3 minutes from the first drop). */
export function liveScore(s: SiegeState): { percent: number; stars: number; secondsLeft: number } {
  const percent = destructionPercent(s.buildings.filter((b) => !b.alive).length, s.countedBuildings);
  const cc = s.buildings.some((b) => b.type === 'COMMAND_CENTER' && !b.alive);
  return { percent, stars: starsOf(percent, cc), secondsLeft: Math.max(0, Math.ceil((SIEGE.maxTicks - s.tick) / SIEGE.tickRate)) };
}

/** A turn's speed: most of the way round in a fifth of a second. */
const TURN_RATE = 12;

/** Where a ship is drawn, when that is not where the battle has it. */
type Drawn = (idx: number) => { x: number; y: number } | undefined;

/** Which way each ship points (the kit's noses point down +z): at what it strikes or has in reach, seen from where it is DRAWN; else where it flies. */
export class Headings {
  private at = new Map<number, { x: number; y: number; yaw: number; want: number; aimed: boolean }>();
  private tick = -1;

  observe(s: SiegeState, seconds: number, drawnAt?: Drawn): void {
    const k = 1 - Math.exp(-TURN_RATE * seconds);
    // A frame the battle did not step in tells nothing new (30 steps a second on a 60 Hz screen): each ship keeps
    // turning to where it was going, never swung at its target for a frame (owner 2026-12-05: zig-zag). A ship
    // facing its prey still follows where it is drawn, which moves between steps.
    const stepped = s.tick !== this.tick;
    this.tick = s.tick;
    for (const u of s.units) {
      if (!u.alive) { this.at.delete(u.idx); continue; }
      const was = this.at.get(u.idx);
      const p = drawnAt?.(u.idx) ?? u;
      // a Guardian does not look at the ship it guards: it looks the way it flies (the engine's `markOf`; owner 2026-12-22)
      const guarding = u.escort && u.target?.kind === 'UNIT' && s.units[u.target.idx]?.team === u.team;
      const aim = guarding ? null : aimOf(s, u, drawnAt);
      const toAim = aim ? Math.atan2(aim.x - p.x, aim.y - p.y) : null;
      let want: number;
      let aimed: boolean;
      if (was && !stepped) {
        aimed = was.aimed && toAim !== null;
        want = aimed ? toAim ?? was.want : was.want;
      } else {
        const dx = u.x - (was?.x ?? u.x);
        const dy = u.y - (was?.y ?? u.y);
        // Firing while still sliding: in reach of its prey it faces it, whatever way it drifts.
        const inReach = aim !== null && (placed(u) || Math.hypot(aim.x - p.x, aim.y - p.y) <= u.range + 1.5);
        const moving = Math.hypot(dx, dy) > 0.002 && !placed(u);
        aimed = inReach || (!moving && toAim !== null);
        want = aimed ? toAim ?? Math.PI : moving ? Math.atan2(dx, dy) : was?.yaw ?? Math.PI;
      }
      const turn = was ? Math.atan2(Math.sin(want - was.yaw), Math.cos(want - was.yaw)) * k : 0;
      const yaw = was ? (seconds >= 1 ? want : was.yaw + turn) : want;
      this.at.set(u.idx, { x: u.x, y: u.y, yaw, want, aimed });
    }
  }

  /** Ships fly on under other numbers, their noses where they were. */
  renumber(moved: Renumbering): void {
    moveNumbers(this.at, moved);
  }

  /** A ship on the meydan: it turns toward the yaw its nose has there (the field engine already turns it smoothly). */
  face(idx: number, x: number, y: number, want: number, seconds: number): void {
    const was = this.at.get(idx);
    const k = 1 - Math.exp(-TURN_RATE * seconds);
    const yaw = was ? was.yaw + Math.atan2(Math.sin(want - was.yaw), Math.cos(want - was.yaw)) * k : want;
    this.at.set(idx, { x, y, yaw, want, aimed: false });
  }

  yaw(idx: number): number {
    return this.at.get(idx)?.yaw ?? 0;
  }
}

/** Where each defense with a target points, by building id. */
export function gunAims(s: SiegeState): Map<string, number> {
  const out = new Map<string, number>();
  for (const b of s.buildings) {
    const target = s.units[b.targetIdx];
    if (b.isDefense && b.alive && b.revealed && target?.alive) out.set(b.id, Math.atan2(target.x - b.cx, target.y - b.cy));
  }
  return out;
}

/** What the attacker has taken so far: the server's own sum on the siege as it stands; with their `tree`, what is paid at home. */
export function liveLoot(s: SiegeState, table: LootTable, hold?: Readonly<Record<StoredResource, number>>, tree?: TreeLevels): Record<StoredResource, number> {
  return hauled(lootTaken(table, siegeResult(s).destroyed).total, hold, tree);
}

/** What comes home of `taken`: the cargo rocket carries what its pad holds (owner 2026-12-04, L10), Wide Hold pays on top of that. */
export const hauled = (taken: Readonly<Record<StoredResource, number>>, hold?: Readonly<Record<StoredResource, number>> | null, tree?: TreeLevels): Record<StoredResource, number> =>
  applyWideHold(hold ? { ALLOY: Math.min(taken.ALLOY, hold.ALLOY), CRYSTAL: Math.min(taken.CRYSTAL, hold.CRYSTAL), DEUTERIUM: Math.min(taken.DEUTERIUM, hold.DEUTERIUM) } : { ...taken }, tree);

/** How full the haul's rocket is, 0–1 (owner 2026-12-17): what was taken over all the raid could carry off. */
export function cargoFill(taken: Readonly<Record<StoredResource, number>>, most: Readonly<Record<StoredResource, number>>): number {
  const all = most.ALLOY + most.CRYSTAL + most.DEUTERIUM;
  return all > 0 ? Math.min(1, (taken.ALLOY + taken.CRYSTAL + taken.DEUTERIUM) / all) : 0;
}

/** The rocket is full: every resource it holds has reached its hold; one full resource leaves room for the rest (owner 2026-12-17). */
export const holdReached = (taken: Readonly<Record<StoredResource, number>>, hold: Readonly<Record<StoredResource, number>>): boolean =>
  hold.ALLOY + hold.CRYSTAL + hold.DEUTERIUM > 0 && (['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const).every((r) => taken[r] >= hold[r]);

/** Guns whose head turns (their models' `yaw` node, assets/pipeline/takes.py); the rest shoot up or all round. */
const TURNS: readonly string[] = ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'PROBE_BATTERY'];
const HIT_MS = 160;
/** A shot's kick (owner 2026-12-10, "hafif bir geri tepme"): back `metres` in the first `out` of `ms`, eased home. */
export const RECOIL = { metres: 0.16, ms: 320, out: 0.12 } as const;

function kick(since: number): number {
  if (!(since >= 0 && since < RECOIL.ms)) return 0;
  const t = since / RECOIL.ms;
  if (t < RECOIL.out) return RECOIL.metres * Math.sin((t / RECOIL.out) * (Math.PI / 2));
  const back = (t - RECOIL.out) / (1 - RECOIL.out);
  return RECOIL.metres * (1 - back) * (1 - back);
}

/** How the buildings move in battle: guns swing to their targets, and one just struck dips and comes back. */
export class SiegeMotion {
  private hits = new Map<string, number>();
  private shots = new Map<string, number>();
  private yaw = new Map<string, { yaw: number; at: number }>();
  private aims: { siege: SiegeState; tick: number; units: number; map: Map<string, number> } | null = null;

  hit(id: string, ms: number): void {
    this.hits.set(id, ms);
  }

  fired(id: string, ms: number): void {
    this.shots.set(id, ms);
  }

  /** `seconds` is the scene's clock, `ms` the one `hit` is told. */
  of(siege: SiegeState | null): (item: Pick<SceneItem, 'id' | 'type'>, seconds: number, ms: number) => Motion | null {
    return (item, seconds, ms) => {
      const since = ms - (this.hits.get(item.id) ?? -Infinity);
      const stretch = since >= 0 && since < HIT_MS ? 1 - 0.09 * Math.sin((since / HIT_MS) * Math.PI) : 1;
      const turns = siege !== null && TURNS.includes(item.type);
      if (!turns) return stretch === 1 ? null : { stretch };
      const recoil = kick(ms - (this.shots.get(item.id) ?? -Infinity));
      const kicked = recoil > 0 ? { recoil } : {};
      if (this.aims?.siege !== siege || this.aims.tick !== siege.tick || this.aims.units !== siege.units.length) this.aims = { siege, tick: siege.tick, units: siege.units.length, map: gunAims(siege) };
      const want = this.aims.map.get(item.id);
      const was = this.yaw.get(item.id);
      if (want === undefined) return was ? { heading: was.yaw, stretch, ...kicked } : stretch === 1 && recoil === 0 ? null : { stretch, ...kicked };
      const from = was ?? { yaw: 0, at: seconds };
      const k = 1 - Math.exp(-TURN_RATE * Math.max(0, Math.min(0.1, seconds - from.at)));
      const yaw = from.yaw + Math.atan2(Math.sin(want - from.yaw), Math.cos(want - from.yaw)) * k;
      this.yaw.set(item.id, { yaw, at: seconds });
      return { heading: yaw, stretch, ...kicked };
    };
  }
}

/** What `fieldItems` depends on: the same key, the same field (a raid's field only ever loses walls and gains reveals). */
export function fieldKey(s: SiegeState): string {
  let walls = 0;
  for (const hp of s.walls) if (hp > 0) walls++;
  const fallen = s.buildings.filter((b) => !b.alive).length;
  const revealed = s.buildings.filter((b) => b.revealed).length;
  const armed = s.traps.filter((t) => t.armed).length;
  const fusing = s.traps.filter((t) => t.armed && (t.fuse ?? 0) > 0).length;
  return [fallen, revealed, walls, armed, fusing].join(':');
}

/** What each side still has to fight with, in hit points. */
export interface ForceLeft { ours: number; theirs: number }

/**
 * WHO IS WINNING (owner 2026-12-05). Ours: the ships flying plus those not yet dropped (`reserve`). Theirs: the defences
 * still standing and any of their ships flying. Only what the siege itself holds is read.
 */
export function forceLeft(s: SiegeState | null, reserve: readonly { ship: ShipType; left: number; level: number }[]): ForceLeft {
  let ours = reserve.reduce((n, r) => n + shipProfile(r.ship, r.level).hp * Math.max(0, r.left), 0);
  let theirs = 0;
  if (!s) return { ours, theirs };
  for (const u of s.units) {
    if (!u.alive) continue;
    if (u.team === 'ATTACK') ours += u.hp;
    else theirs += u.hp;
  }
  for (const b of s.buildings) if (b.isDefense && b.alive) theirs += b.hp;
  return { ours, theirs };
}

/** Each side as a share of the most it has had to fight with (the first sight is the whole). */
export class ForceMeter {
  private most = { ours: 0, theirs: 0 };

  observe(now: ForceLeft): ForceLeft {
    this.most = { ours: Math.max(this.most.ours, now.ours), theirs: Math.max(this.most.theirs, now.theirs) };
    const share = (n: number, most: number): number => (most > 0 ? n / most : 1);
    return { ours: share(now.ours, this.most.ours), theirs: share(now.theirs, this.most.theirs) };
  }
}
