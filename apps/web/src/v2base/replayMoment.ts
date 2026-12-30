import { fieldToWorld } from '@astera/rules/siege2d';
import type { Focus } from './CameraRig.js';
import { framed, type Clear } from './cameraView.js';
import { raidPose, SHIP_PX } from './battleView.js';
import { WINDOW, fallenIn, storyTold, type Down, type FieldStory } from './fieldStory.js';
import type { LiveRaid } from './liveRaid.js';
import { SHIP_H } from './siegeFx.js';
import { FIELD } from './terrain.js';
import { windInSlices } from './wind.js';

/**
 * THE BREAKING MOMENT IN A REPLAY (v2 growth phase 5; DI-01: a loss shows what happened, never what should have been done).
 * The battle is played to its end unseen to find it; a second one is wound to four seconds before it and drawn from there.
 */
export type Team = 'ATTACK' | 'DEFENSE';
/** How long before the moment the picture opens: 4 s. */
export const LEAD_TICKS = 120;
/** The marks come on this long before the first of them falls, so the eye is already on it. */
const MARK_LEAD = 30;

export interface Moment {
  story: FieldStory;
  moment: NonNullable<FieldStory['moment']>;
  /** The ships it is made of and where each fell, in base tiles. */
  fallen: (Down & { x: number; y: number })[];
}

/** Who watches it and whether the raider won it (`storyTold`), and `end`, the tick the battle was really over at: given up, it is not played past that. */
export interface MomentAsk { team: Team; won: boolean; end: number | null }

/** Null: the battle has no such moment, or `stop` ended the search. */
export async function findMoment(make: () => LiveRaid, { team, won, end }: MomentAsk, stop: AbortSignal): Promise<Moment | null> {
  const live = make();
  if (!await windInSlices(live, end ?? Infinity, stop)) return null;
  const story = storyTold(live, team, won), b = live.battle;
  if (!story.moment || !b) return null;
  const fallen = fallenIn(live.tally.downs, story.moment).map((d) => {
    const u = (d.siege ? b.siege.units : b.field.ships)[d.idx] ?? { x: 0, y: 0 };
    return { ...d, ...(d.siege ? { x: u.x, y: u.y } : fieldToWorld(b.side, u.x, u.y)) };
  });
  return { story, moment: story.moment, fallen };
}

/** The battle four seconds before the moment, or at its start when it came sooner; null when `stop` ended it. */
export async function openMoment(make: () => LiveRaid, { moment }: Moment, stop: AbortSignal): Promise<LiveRaid | null> {
  const live = make();
  return await windInSlices(live, Math.max(0, moment.tick - LEAD_TICKS), stop) ? live : null;
}

export const slowAt = ({ moment }: Moment, tick: number): boolean => tick >= moment.tick && tick < moment.tick + WINDOW;
export const underMark = ({ moment }: Moment, tick: number): boolean => tick >= moment.tick - MARK_LEAD && tick < moment.tick + WINDOW;

/** A ship that falls in the moment; `flying`, it is still up and drawn as number `idx`. */
export interface FallenMark { idx: number; flying: boolean; team: Team; x: number; y: number }
/** What felled one: a ship, drawn as number `idx`, or a building or trap where it stands, with the room it takes. */
export interface StrikerMark { idx: number | null; team: Team; x: number; y: number; radius: number }

/** The marks over the battle as it stands: none outside the moment. */
export function marksAt(m: Moment, live: LiveRaid): { fallen: FallenMark[]; strikers: StrikerMark[] } {
  const b = live.battle;
  if (!b || !underMark(m, b.tick)) return { fallen: [], strikers: [] };
  const { team } = m.moment, inBase = b.phase === 'SIEGE';
  const ships = inBase ? b.siege.units : b.field.ships;
  const at = (u: { x: number; y: number }) => (inBase ? { x: u.x, y: u.y } : fieldToWorld(b.side, u.x, u.y));
  const fallen = m.fallen.flatMap((d): FallenMark[] => {
    if (b.tick >= d.tick) return [{ idx: d.idx, flying: false, team, x: d.x, y: d.y }];
    // Still on the field, one that falls in the base has another number there.
    const u = d.siege === inBase ? ships[d.idx] : undefined;
    return u?.alive ? [{ idx: d.idx, flying: true, team, ...at(u) }] : [];
  });
  const seen = new Set<number | string>();
  const strikers = m.fallen.flatMap(({ by, siege }): StrikerMark[] => {
    if (!by || seen.has(by.id)) return [];
    seen.add(by.id);
    const other = team === 'ATTACK' ? 'DEFENSE' : 'ATTACK';
    if (typeof by.id === 'number') {
      const u = siege === inBase ? ships[by.id] : undefined;
      return u?.alive ? [{ idx: u.idx, team: other, ...at(u), radius: 0 }] : [];
    }
    const g = b.siege.buildings.find((x) => x.id === by.id), p = b.siege.traps.find((x) => x.id === by.id);
    if (g) return g.alive ? [{ idx: null, team: other, x: g.cx, y: g.cy, radius: Math.hypot(g.w, g.h) / 2 }] : [];
    return p ? [{ idx: null, team: other, x: p.cx, y: p.cy, radius: TRAP_ROOM }] : [];
  });
  return { fallen, strikers };
}
/** The marks where the picture has their ships: `drawn`, one still flying as it is drawn now. */
export function drawnMarks({ fallen, strikers }: ReturnType<typeof marksAt>, drawn: (idx: number) => { x: number; y: number; h: number } | undefined): DrawnMarks {
  return {
    fallen: fallen.map((m) => ({ team: m.team, down: !m.flying, x: m.x, y: m.y, h: m.flying ? SHIP_H : 0.3, ...(m.flying ? drawn(m.idx) : {}) })),
    strikers: strikers.map((m) => { const at = m.idx === null ? undefined : drawn(m.idx); return { team: m.team, x: at?.x ?? m.x, y: at?.y ?? m.y, radius: m.idx === null ? m.radius : SHIP_ROOM }; }),
  };
}
export interface DrawnMarks { fallen: { team: Team; down: boolean; x: number; y: number; h: number }[]; strikers: { team: Team; x: number; y: number; radius: number }[] }
/** The ring under a ship that felled one (tiles). */
const SHIP_ROOM = 1.3;
/** The ring round a trap that went off (tiles). */
const TRAP_ROOM = 1.2;

/** Room round the outermost of them (tiles), and the nearest the camera comes: tiles across, and from top to bottom (a wide screen). */
const ROOM = 2;
const NEAREST = { across: 16, down: 28 };
/** Where the replay opens: the ships that will fall in the middle of what the HUD leaves clear, and what fells them if it fits. */
export function momentFrame(m: Moment, live: LiveRaid, size: { width: number; height: number }, clear: Clear): Focus {
  const pose = raidPose(live), near = Math.min(size.width / NEAREST.across, size.height / NEAREST.down);
  const round = (list: readonly { x: number; y: number }[]) => list.flatMap(({ x, y }) => [[-ROOM, -ROOM], [ROOM, -ROOM], [ROOM, ROOM], [-ROOM, ROOM]]
    .map(([dx, dy]) => ({ x: x + dx! - FIELD, y: SHIP_H, z: y + dy! - FIELD })));
  const b = live.battle;
  const strikers = m.fallen.flatMap(({ by }) => {
    const ship = typeof by?.id === 'number' && b?.phase === 'FIELD' ? b.field.ships[by.id] : undefined;
    const g = live.siege?.buildings.find((x) => x.id === by?.id);
    return b && ship ? [fieldToWorld(b.side, ship.x, ship.y)] : g ? [{ x: g.cx, y: g.cy }] : [];
  });
  const view = framed([...round(m.fallen), ...round(strikers)], pose, size, clear, SHIP_PX, near);
  const kept = view.zoom > SHIP_PX * 1.001 ? view : framed(round(m.fallen), pose, size, clear, SHIP_PX, near);
  return { x: kept.x, z: kept.z, zoom: kept.zoom };
}
