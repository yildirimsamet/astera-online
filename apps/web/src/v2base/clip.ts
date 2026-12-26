import { MEYDAN, fieldToWorld, type FieldEvent } from '@astera/rules/siege2d';
import type { Focus } from './CameraRig.js';
import { framed, tacticalPose } from './cameraView.js';
import { advanceLive, takeFieldEvents, type LiveRaid } from './liveRaid.js';
import { SHIP_H } from './siegeFx.js';
import { FIELD, FIELD_REACH, zoomRange } from './terrain.js';

/**
 * THE BATTLE CLIP (owner 2026-12-25): a short portrait film of a fought field, to share. It opens a second before the
 * first shot and holds both fleets in the middle. The battle is worked out ahead without drawing it, so where the clip
 * starts, ends and looks is known before its first frame (EN-16: a frame is a step of time, never of the phone's pace).
 */
export const CLIP = {
  width: 720, height: 1280, fps: 30,
  /** The canvas on the page: half the film's size each way, drawn at twice its pixels. */
  view: { width: 360, height: 640 }, dpr: 2,
  seconds: 12,
  /** Seconds before the first shot. */
  lead: 1,
  /** Frames drawn and thrown away before the first one kept: the ships come down from the sky, the ground takes its battle colours. */
  settle: 24,
  /** Seconds kept after a field won early: the last kill plays slowly in them. */
  tail: 1,
  /** What the painted frame covers at each edge (page pixels; `clip-frame-v1.webp`). */
  frame: { top: 71, bottom: 54, side: 21 },
} as const;

/** The frames before the fight, over its line-up, and those after it: the victory, then where to play. */
export const FILM = { intro: 45, outro: 120 } as const;

/**
 * `from`, the battle's tick the drawing opens on, `CLIP.settle` frames before the first one kept; `hold`, the frames the
 * line-up stands still first, when the battle has not that many before its first shot; `frames`, those kept.
 */
export interface ClipPlan { from: number; hold: number; frames: number; focus: Required<Focus> }

const STEP_MS = 1000 / MEYDAN.tickRate;
const FIRE: ReadonlySet<FieldEvent['kind']> = new Set(['SHOT', 'LANCE', 'SHELL', 'HIT']);
/** Room kept round the outermost ships (tiles): a hull's half, its bar and its engines' fire. */
const ROOM = 3;

/** Plays `live` ahead (it is used up); null when no shot was fired on the field: no fleet met the raid. */
export function planClip(live: LiveRaid): ClipPlan | null {
  const lead = CLIP.lead * MEYDAN.tickRate, most = CLIP.seconds * MEYDAN.tickRate;
  /** The box round the ships at each tick, from the line-up on. */
  const boxes: Box[] = [boxOf(live)];
  let first = -1;
  while (live.battle?.phase === 'FIELD' && !live.battle.finished && (first < 0 || boxes.length <= first - lead + most)) {
    const was = live.battle.tick;
    step(live);
    if (live.battle.tick === was) break;
    if (first < 0 && takeFieldEvents(live).some((e) => FIRE.has(e.kind))) first = live.battle.tick;
    boxes.push(boxOf(live));
  }
  if (first < 0) return null;
  const start = first - lead, opens = start - CLIP.settle;
  const left = boxes.length - 1 - start + (live.battle?.field.finished ? CLIP.tail * MEYDAN.tickRate : 0);
  const pose = tacticalPose(live.side);
  const seen = boxes.slice(Math.max(0, start)).reduce(around);
  const range = zoomRange(CLIP.view.width, CLIP.view.height, FIELD_REACH, pose);
  const corners = [[seen.x0 - ROOM, seen.y0 - ROOM], [seen.x1 + ROOM, seen.y0 - ROOM], [seen.x1 + ROOM, seen.y1 + ROOM], [seen.x0 - ROOM, seen.y1 + ROOM]].map(([x, y]) => {
    const at = fieldToWorld(live.side, x!, y!);
    return { x: at.x - FIELD, y: SHIP_H, z: at.y - FIELD };
  });
  const { top, bottom, side } = CLIP.frame;
  const view = framed(corners, pose, { width: CLIP.view.width - 2 * side, height: CLIP.view.height }, { top, bottom }, range.min, range.max);
  return { from: Math.max(0, opens), hold: Math.max(0, -opens), frames: Math.min(most, left), focus: { x: view.x, z: view.z, zoom: view.zoom } };
}

/** Brings a fresh `live` to where the clip opens, its past unseen and unheard. */
export function seekClip(live: LiveRaid, plan: ClipPlan): void {
  while (live.battle && live.battle.tick < plan.from) step(live);
  takeFieldEvents(live);
  live.carry = -plan.hold * 1000;
}

interface Fleet { ships: number; hp: number }
export interface FieldCount { ours: Fleet; theirs: Fleet }
/** What still flies on each side of the field. */
export function fieldCount(live: LiveRaid): FieldCount {
  const of = (team: 'ATTACK' | 'DEFENSE'): Fleet => (live.battle?.field.ships ?? [])
    .reduce((sum, u) => (u.alive && u.team === team ? { ships: sum.ships + 1, hp: sum.hp + u.hp } : sum), { ships: 0, hp: 0 });
  return { ours: of('ATTACK'), theirs: of('DEFENSE') };
}

/** The raid beat a fleet on the field: the battle a commander is offered to share. */
export const wonField = (live: LiveRaid | null): boolean =>
  (live?.battle?.siegeAt ?? -1) >= 0 && live!.battle!.field.ships.some((u) => u.team === 'DEFENSE');

function step(live: LiveRaid): void {
  live.carry = 0;
  // A hair over a step, so rounding never leaves one out.
  advanceLive(live, STEP_MS + 1e-6);
}

interface Box { x0: number; x1: number; y0: number; y1: number }
const around = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) });
const NONE: Box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
const boxOf = (live: LiveRaid): Box =>
  (live.battle?.field.ships ?? []).reduce((box, u) => (u.alive ? around(box, { x0: u.x, x1: u.x, y0: u.y, y1: u.y }) : box), NONE);
