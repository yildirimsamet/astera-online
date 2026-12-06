import { createField, fieldToWorld, type BattleState, type FieldEvent, type FieldShip } from '@astera/rules/siege2d';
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
export function battleForce(b: BattleState): { ours: number; theirs: number } {
  let ours = 0, theirs = 0;
  if (b.phase === 'SIEGE') { for (const u of b.siege.units) if (u.alive && u.team === 'ATTACK') ours += u.hp; }
  else for (const u of b.field.ships) if (u.alive) { if (u.team === 'ATTACK') ours += u.hp; else theirs += u.hp; }
  for (const u of b.siege.buildings) if (u.isDefense && u.alive) theirs += u.hp;
  return { ours, theirs };
}
