import { GRID } from '@astera/rules/base2d';
import type { SceneItem } from './baseView.js';
import type { SpriteLive } from './SpriteLayer.js';

type Spot = readonly [x: number, z: number];
/** A straight piece of a line: how far along the line it begins, and whether it passes a building's plate, whose top it is then lifted to. */
export interface Run { from: number; points: readonly [Spot, Spot]; raised: boolean }
/** A line let into the deck from a machine to the Command Center, and whether its machine works. */
export interface Conduit { id: string; type: string; level: number; works: boolean; runs: readonly Run[] }
/** What the ways between the buildings are read from. */
export type Standing = Pick<SceneItem, 'id' | 'kind' | 'type' | 'wx' | 'wz' | 'w' | 'h' | 'ruin'>;

const HALF = GRID.size / 2, SIDE = GRID.size + 1;
/** Tiles a way would rather go round than turn a corner, or than lie under a building; and the least it is long, for a charge to be seen on it. */
const COST = { turn: 2, under: 12 } as const;
const SHORTEST = 3;
const STEP: readonly Spot[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/**
 * THE DECK'S POWER LINES (owner 2026-12-25), laid like a circuit board's: along the tiles' borders, so between the
 * buildings and never under one however close they stand (a base built wall to wall hid every charge), with few corners,
 * and one trunk for those that come the same way. The cheapest ways from the Command Center to every crossing are found
 * once, then each machine follows its own back.
 */
export function conduitWays(items: readonly Standing[]): ReadonlyMap<string, readonly Run[]> {
  const built = items.filter((i) => i.kind === 'BUILDING' && !i.ruin), core = built.find((i) => i.type === 'COMMAND_CENTER');
  if (!core) return new Map();
  const node = (x: number, z: number) => (Math.abs(x) > HALF || Math.abs(z) > HALF ? -1 : (z + HALF) * SIDE + x + HALF);
  const spot = (n: number): Spot => [(n % SIDE) - HALF, Math.floor(n / SIDE) - HALF];
  // The step right of a crossing (0) and the one down from it (1): how many buildings it lies under, and whether it lies on a border.
  const under = [new Uint8Array(SIDE * SIDE), new Uint8Array(SIDE * SIDE)] as const, border = [new Uint8Array(SIDE * SIDE), new Uint8Array(SIDE * SIDE)] as const;
  const sideOf = new Map<string, number[]>();
  for (const b of built) {
    const x0 = Math.round(b.wx - b.w / 2), x1 = x0 + b.w, z0 = Math.round(b.wz - b.h / 2), z1 = z0 + b.h, rim: number[] = [];
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const n = node(x, z), onZ = z === z0 || z === z1, onX = x === x0 || x === x1;
      if (n < 0) continue;
      if (onX || onZ) rim.push(n);
      if (x < x1) (onZ ? border : under)[0][n] = 1;
      if (z < z1) (onX ? border : under)[1][n] = 1;
    }
    sideOf.set(b.id, rim);
  }
  /** The step from a crossing: where it is kept. */
  const kept = (n: number, way: number) => (way < 2 ? n : n - (way === 2 ? 1 : SIDE));
  // One state for a crossing and the way it was come to; costs are small whole numbers, so they wait in rows by cost.
  const cost = new Float64Array(SIDE * SIDE * 4).fill(Infinity), back = new Int32Array(SIDE * SIDE * 4).fill(-1), long = new Int32Array(SIDE * SIDE * 4), rows: number[][] = [];
  const offer = (state: number, c: number, from: number) => {
    if (c >= cost[state]!) return;
    cost[state] = c;
    back[state] = from;
    long[state] = from < 0 ? 0 : long[from]! + 1;
    (rows[c] ??= []).push(state);
  };
  STEP.forEach(([ux, uz], way) => {
    const n = node(Math.round(core.wx) + (ux * core.w) / 2, Math.round(core.wz) + (uz * core.h) / 2);
    if (n >= 0) offer(n * 4 + way, 0, -1);
  });
  for (let c = 0; c < rows.length; c++) for (const state of rows[c] ?? []) {
    if (cost[state] !== c) continue;
    const n = state >> 2, was = state & 3, [x, z] = spot(n);
    STEP.forEach(([ux, uz], way) => {
      const next = node(x + ux, z + uz);
      if (next < 0 || way === (was + 2) % 4) return;
      offer(next * 4 + way, c + 1 + (way === was ? 0 : COST.turn) + COST.under * under[way % 2 as 0 | 1][kept(n, way)]!, state);
    });
  }
  const ways = new Map<string, readonly Run[]>();
  for (const b of built) {
    if (b === core) continue;
    const reached = (sideOf.get(b.id) ?? []).flatMap((n) => STEP.map((_, way) => n * 4 + way)).filter((s) => cost[s]! < Infinity).sort((p, q) => cost[p]! - cost[q]!);
    const start = reached.find((s) => long[s]! >= SHORTEST);
    if (start === undefined) continue;
    const runs: { from: number; points: [Spot, Spot]; raised: boolean }[] = [];
    for (let s = start, along = 0, last = -1; back[s]! >= 0; s = back[s]!, along++) {
      const way = s & 3, to = back[s]! >> 2, raised = border[way % 2 as 0 | 1][kept(to, way)] === 1, run = runs.at(-1);
      if (run && way === last && run.raised === raised) run.points = [run.points[0], spot(to)];
      else runs.push({ from: along, points: [spot(s >> 2), spot(to)], raised });
      last = way;
    }
    ways.set(b.id, runs);
  }
  return ways;
}

/** The lines that show: each machine that works or could (its `mode` on or off) has one. */
export function conduitsOf(items: readonly SceneItem[], live: ReadonlyMap<string, SpriteLive> | undefined, ways: ReturnType<typeof conduitWays>): Conduit[] {
  return items.flatMap((i): Conduit[] => {
    const mode = live?.get(i.id)?.mode, runs = ways.get(i.id);
    return runs && (mode === 'on' || mode === 'off') ? [{ id: i.id, type: i.type, level: i.level, works: mode === 'on', runs }] : [];
  });
}
