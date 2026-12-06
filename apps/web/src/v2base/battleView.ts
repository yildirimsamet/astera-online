import { GRID } from '@astera/rules/base2d';
import { BASE_SIDES, FIELD_GAP, MEYDAN, TAUNT_RADIUS, createField, fieldToWorld, type BattleState, type FieldEvent, type FieldShip, type SiegeZone } from '@astera/rules/siege2d';
import { shipsAt, type LiveRaid } from './liveRaid.js';
import { unitSprites, type SiegeMoment, type UnitSprite } from './siegeView.js';

/**
 * THE MEYDAN ON SCREEN (meydan plan 2026-12-06). Before the battle the fleet hovers where it will line up on the
 * chosen side's field; on the field both fleets are drawn where the engine has them, turned onto that side of the
 * base; in the siege the siege's own ships. What the fleets do to each other on the field becomes the moments the
 * siege's effects already draw: an attacker's blow, a defender's shot, a heal, a loss.
 */
export function battleSprites(live: LiveRaid): UnitSprite[] {
  const b = live.battle;
  if (!b) {
    const plan = createField({ seed: 0, attack: { fleet: live.fleet, places: live.places }, defence: { fleet: [], formation: 'STANDARD' } });
    return plan.ships.map((u) => ({ ...fieldSprite(u), ...fieldToWorld(live.side, u.x, u.y) }));
  }
  if (b.phase === 'SIEGE') return unitSprites(b.siege);
  const at = shipsAt(b);
  return b.field.ships.flatMap((u) => {
    const p = at.get(u.idx);
    return u.alive && p ? [{ ...fieldSprite(u), x: p.x, y: p.y }] : [];
  });
}

function fieldSprite(u: FieldShip): UnitSprite {
  return { idx: u.idx, ship: u.ship, team: u.team, x: u.x, y: u.y, health: u.maxHp > 0 ? u.hp / u.maxHp : 0, faded: u.stealth > 0 };
}

/** The screen's yaw (atan2 of base x, base y) of the way a field ship's nose points. */
export function fieldYaw(b: BattleState, u: Pick<FieldShip, 'x' | 'y' | 'face'>): number {
  const a = fieldToWorld(b.side, u.x, u.y);
  const c = fieldToWorld(b.side, u.x + Math.cos(u.face), u.y + Math.sin(u.face));
  return Math.atan2(c.x - a.x, c.y - a.y);
}

/** The field's events as the siege's moments, in base tiles. */
export function fieldMoments(b: BattleState, events: readonly FieldEvent[]): SiegeMoment[] {
  const ships = b.field.ships;
  const world = (x: number, y: number) => fieldToWorld(b.side, x, y);
  const out: SiegeMoment[] = [];
  for (const e of events) {
    if (e.kind === 'DOWN') {
      const u = ships[e.to];
      if (!u) continue;
      const p = world(u.x, u.y);
      out.push({ kind: 'LOSS', by: u.ship, from: u.idx, x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      continue;
    }
    if (e.kind === 'BURST') continue; // A shell's landing: its comet already ends in fire there.
    const by = ships[e.by];
    if (!by) continue;
    const from = world(by.x, by.y);
    const kind = e.kind === 'HEAL' ? 'HEAL' : by.team === 'ATTACK' ? 'BLOW' : 'SHOT';
    if (e.kind === 'HIT' || e.kind === 'HEAL') {
      const to = ships[e.to];
      if (!to) continue;
      const p = world(to.x, to.y);
      out.push({ kind, by: by.ship, from: by.idx, to: to.idx, x0: from.x, y0: from.y, x1: p.x, y1: p.y, ...(e.kind === 'HEAL' ? { amount: Math.round(e.amount) } : {}) });
      continue;
    }
    // A shell, a well or a pulse: thrown at a point on the field.
    const p = world(e.x, e.y);
    out.push({ kind, by: by.ship, from: by.idx, x0: from.x, y0: from.y, x1: p.x, y1: p.y });
  }
  return out;
}

/** Each side's strength now: the fleets' hulls (on the field, then in the base) and the base's standing defences. */
/** Field depths the camera looks at: the line-up's strip, and the base's near half as the fleet advances on it. */
export const LOOK_DEEP = { lineUp: MEYDAN.depth - MEYDAN.deploy, advance: -(FIELD_GAP + GRID.size / 4) } as const;

export function battleForce(b: BattleState): { ours: number; theirs: number } {
  let ours = 0, theirs = 0;
  if (b.phase === 'SIEGE') { for (const u of b.siege.units) if (u.alive && u.team === 'ATTACK') ours += u.hp; }
  else for (const u of b.field.ships) if (u.alive) { if (u.team === 'ATTACK') ours += u.hp; else theirs += u.hp; }
  for (const u of b.siege.buildings) if (u.isDefense && u.alive) theirs += u.hp;
  return { ours, theirs };
}

/** A Shield's lure on the ground: enemy fire at a ship inside it goes to the Shield (base tiles). */
export interface TauntRing { idx: number; x: number; y: number; radius: number; team: FieldShip['team'] }

/** Where the Shields draw fire now: mine as I line up, both sides' on the field (a jammed one draws none), none in the siege. */
export function tauntRings(live: LiveRaid): TauntRing[] {
  const b = live.battle;
  if (!b) {
    return battleSprites(live).filter((u) => u.ship === 'SHIELD').map((u) => ({ idx: u.idx, x: u.x, y: u.y, radius: TAUNT_RADIUS, team: u.team }));
  }
  if (b.phase === 'SIEGE') return [];
  return b.field.ships.filter((u) => u.alive && u.ship === 'SHIELD' && u.jammed === 0)
    .map((u) => ({ idx: u.idx, ...fieldToWorld(b.side, u.x, u.y), radius: TAUNT_RADIUS, team: u.team }));
}

/** The capsules lying now: those thrown on the field (turned onto the base's tiles), then the siege's own. */
export function battleZones(live: LiveRaid): SiegeZone[] {
  const b = live.battle;
  if (!b) return [];
  const field = b.phase === 'SIEGE' ? [] : b.field.zones.map((z, i): SiegeZone => ({
    id: 10_000 + i, capsule: z.capsule, ...fieldToWorld(b.side, z.x, z.y), radius: z.radius,
    startTick: z.from, endTick: z.until, nextBoltTick: z.nextBolt, boltsLeft: z.boltsLeft,
  }));
  return [...field, ...b.siege.zones];
}

/** A field drawn on the ground: the chosen one, my deploy strip on it, or another side's field to tap. */
export interface FieldFrame { kind: 'CHOSEN' | 'STRIP' | 'OTHER'; corners: { x: number; y: number }[] }

const frameOf = (side: Parameters<typeof fieldToWorld>[0], kind: FieldFrame['kind'], y0: number, y1: number): FieldFrame =>
  ({ kind, corners: [[0, y0], [MEYDAN.width, y0], [MEYDAN.width, y1], [0, y1]].map(([x, y]) => fieldToWorld(side, x!, y!)) });

/** What stage the fields are drawn for: lining up, the fleets fighting, or the siege. */
export type FrameStage = 'SIDE' | 'PLAN' | 'FIELD' | 'SIEGE';
export function frameStage(live: LiveRaid): FrameStage {
  return !live.battle ? (live.step === 'SIDE' ? 'SIDE' : 'PLAN') : live.battle.phase === 'SIEGE' ? 'SIEGE' : 'FIELD';
}

/** Choosing the side: all four fields; lining up: that field and my strip; on the field: that field; siege: none. */
export function fieldFrames(live: LiveRaid): FieldFrame[] {
  return framesFor(live.battle?.side ?? live.side, frameStage(live));
}
export function framesFor(side: Parameters<typeof fieldToWorld>[0], stage: FrameStage): FieldFrame[] {
  if (stage === 'SIEGE') return [];
  if (stage === 'FIELD') return [frameOf(side, 'CHOSEN', 0, MEYDAN.depth)];
  if (stage === 'PLAN') return [frameOf(side, 'CHOSEN', 0, MEYDAN.depth), frameOf(side, 'STRIP', MEYDAN.depth - MEYDAN.deploy, MEYDAN.depth)];
  return [
    frameOf(side, 'CHOSEN', 0, MEYDAN.depth),
    ...BASE_SIDES.filter((other) => other !== side).map((other) => frameOf(other, 'OTHER', 0, MEYDAN.depth)),
  ];
}
