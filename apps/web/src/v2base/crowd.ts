import type { ShipType } from '@astera/rules/base2d';
import { MOST_OFF, crowdRoom } from './shipLook.js';

/**
 * WHERE SHIPS ARE DRAWN (owner 2026-12-03, 6). The battle lets any number stand on one spot; on the screen each
 * body takes its room: every frame each ship is carried with its place in the battle, drawn back towards it, and
 * pushed out of the ships and buildings it would touch. Nothing here is read by the battle.
 */
/** Half the room a ship takes, in tiles: twice what it was (owner 2026-12-05, "2 katı"); a Swarm's drones, five to a ship, half again so a swarm still reads. */
export const SHIP_BODY: Readonly<Record<ShipType, number>> = { SWARM: 0.9, SNIPER: 1.7, SHIELD: 2.2, BOMBER: 1.9, HUNTER: 1.7, REPAIR: 2, GUARDIAN: 2, ASSASSIN: 1.84, LANCER: 1.8, VORTEX: 2, EMP: 2.1 };

export interface CrowdUnit { idx: number; ship: ShipType; x: number; y: number }
/** A building still standing, by its tiles. */
export interface CrowdBlock { x: number; y: number; size: number }
interface Body { x: number; y: number; ex: number; ey: number; r: number; seen: number; drawn: { x: number; y: number } }

/** How fast a ship is drawn back to its place (per second), and the passes that push bodies apart. */
const PULL = 2.4;
const PASSES = 5;
/** At least the most two bodies' rooms (`crowdRoom`) add up to, so every touching pair is in neighbouring cells. */
const CELL = 4.5;

export class Crowd {
  private bodies = new Map<number, Body>();
  private turn = 0;

  /** Where it is drawn: its place in the crowd, never farther than `MOST_OFF` from where the battle has it. */
  at(idx: number): { x: number; y: number } | undefined {
    return this.bodies.get(idx)?.drawn;
  }

  step(units: readonly CrowdUnit[], blocks: readonly CrowdBlock[], seconds: number): void {
    this.turn++;
    const pull = 1 - Math.exp(-PULL * seconds);
    const list: Body[] = [];
    for (const u of units) {
      let b = this.bodies.get(u.idx);
      if (!b) {
        // Too little to see, enough to tell two dropped on one spot which way to part.
        const turn = u.idx * 2.399963;
        b = { x: u.x + Math.cos(turn) * 1e-3, y: u.y + Math.sin(turn) * 1e-3, ex: u.x, ey: u.y, r: crowdRoom(u.ship), seen: this.turn, drawn: { x: u.x, y: u.y } };
        this.bodies.set(u.idx, b);
      } else {
        b.x += u.x - b.ex;
        b.y += u.y - b.ey;
        b.x += (u.x - b.x) * pull;
        b.y += (u.y - b.y) * pull;
        b.ex = u.x;
        b.ey = u.y;
        b.seen = this.turn;
      }
      list.push(b);
    }
    for (const [idx, b] of this.bodies) if (b.seen !== this.turn) this.bodies.delete(idx);
    for (let pass = 0; pass < PASSES; pass++) {
      this.part(list);
      for (const b of list) keepOut(b, blocks);
    }
    // The crowd may be too deep to part within reach; what is drawn is held to `MOST_OFF` (the crowd itself stays steady).
    for (const b of list) {
      const dx = b.x - b.ex, dy = b.y - b.ey;
      const d = Math.hypot(dx, dy);
      b.drawn.x = d <= MOST_OFF ? b.x : b.ex + (dx / d) * MOST_OFF;
      b.drawn.y = d <= MOST_OFF ? b.y : b.ey + (dy / d) * MOST_OFF;
      keepOut(b.drawn, blocks);
    }
  }

  /** Every two bodies too close are pushed apart, half each, found through a coarse grid. */
  private part(list: readonly Body[]): void {
    const grid = new Map<number, Body[]>();
    const key = (cx: number, cy: number) => (cy + 64) * 512 + cx + 64;
    for (const b of list) {
      const k = key(Math.floor(b.x / CELL), Math.floor(b.y / CELL));
      const cell = grid.get(k);
      if (cell) cell.push(b); else grid.set(k, [b]);
    }
    for (const [k, cell] of grid) {
      const cx = (k % 512) - 64, cy = Math.floor(k / 512) - 64;
      for (const [ox, oy] of NEAR) {
        const other = ox === 0 && oy === 0 ? cell : grid.get(key(cx + ox, cy + oy));
        if (!other) continue;
        for (let i = 0; i < cell.length; i++) {
          for (let j = other === cell ? i + 1 : 0; j < other.length; j++) push(cell[i]!, other[j]!);
        }
      }
    }
  }
}

/** Each pair of cells once. */
const NEAR = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1]] as const;

function push(a: Body, b: Body): void {
  const dx = b.x - a.x, dy = b.y - a.y;
  const room = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= room * room) return;
  const d = Math.sqrt(d2);
  const ux = d > 1e-9 ? dx / d : 1;
  const uy = d > 1e-9 ? dy / d : 0;
  // The heavier of two gives way less: a tank is not elbowed about by drones.
  const share = b.r / room;
  const gap = room - d;
  a.x -= ux * gap * share;
  a.y -= uy * gap * share;
  b.x += ux * gap * (1 - share);
  b.y += uy * gap * (1 - share);
}

/** Over a standing building a ship is set out through its nearest side. */
function keepOut(b: { x: number; y: number }, blocks: readonly CrowdBlock[]): void {
  for (const k of blocks) {
    const west = b.x - k.x, east = k.x + k.size - b.x, north = b.y - k.y, south = k.y + k.size - b.y;
    const near = Math.min(west, east, north, south);
    if (near <= 0) continue;
    if (near === west) b.x = k.x;
    else if (near === east) b.x = k.x + k.size;
    else if (near === north) b.y = k.y;
    else b.y = k.y + k.size;
  }
}
