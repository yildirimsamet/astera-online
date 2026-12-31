import { isBaseItemType, isTrap } from '@astera/rules/base2d';
import { itemAt, worldToTile, type SceneItem } from './baseView.js';
import { modelOf, modelShown, siteScaleOf } from './buildingModels.js';
import { ISO, backOf } from './cameraView.js';
import { SPRITES, type SpriteSheet } from './spriteArt.generated.js';

/**
 * THE PAINTED BASE (notebook §10.9; owner 2026-12-03: every building known at a glance). Each thing is
 * one picture facing the camera, squared up on its footprint by `tools/v2-base-sprites.py`. This reads
 * which frame it shows; `SpriteLayer` draws it.
 */
const SHEETS: Readonly<Record<string, SpriteSheet>> = SPRITES;
export const sheetOf = (name: string): SpriteSheet | null => (Object.hasOwn(SHEETS, name) ? SHEETS[name] ?? null : null);

/** Half a tile's diagonal in the paintings' pixels; on the ground it is 1/√2 of a unit. */
export const PX_PER_HALF_TILE = 50;
export const UNIT = Math.SQRT1_2 / PX_PER_HALF_TILE;

export type Tier = 1 | 2 | 3;
/** The levels from which a thing wears its second and third painting. */
const TIER_FROM: Readonly<Record<string, readonly [number, number]>> = { COMMAND_CENTER: [3, 6], SHIPYARD: [3, 6] };
export function tierOf(type: string, level: number): Tier {
  const [second, third] = TIER_FROM[type] ?? [4, 8];
  return level >= third ? 3 : level >= second ? 2 : 1;
}

/** The painted directions round the left half, each an eighth of a turn from the last; the right half is them mirrored. */
const ROUND: readonly (readonly [string, boolean])[] = [['DL', false], ['D', false], ['DL', true], ['L', true], ['UL', true], ['U', false], ['UL', false], ['L', false]];

/** Which painted direction a gun at `yaw` (0 = down +z, +x a quarter turn on) shows, of those its sheet has. */
export function gunView(yaw: number, dirs: readonly string[]): { dir: string; flip: boolean } {
  const turn = (((yaw / (Math.PI / 4)) % 8) + 8) % 8;
  let best: { dir: string; flip: boolean; off: number } | null = null;
  for (const [k, [dir, flip]] of ROUND.entries()) {
    if (!dirs.includes(dir)) continue;
    const gap = Math.abs(turn - k);
    const off = Math.min(gap, 8 - gap);
    if (!best || off < best.off - 1e-9) best = { dir, flip, off };
  }
  return { dir: best?.dir ?? 'DL', flip: best?.flip ?? false };
}

/** What a thing is doing that its picture shows; `site`: a new building still being built, shown as its site. */
export interface Live { fill?: number; heading?: number; away?: boolean; /** Struck until its power went: its lights are out. */ dark?: boolean; site?: 'START' | 'FRAME' }
/** The painted site is squared to a footprint this wide (`tools/v2-base-sprites.py`, `SITE`). */
const SITE_SIZE = 3;
export interface Look { sheet: string; frame: string; flip: boolean; scale: number }

const DIRS = ['D', 'DL', 'L', 'UL', 'U'] as const;
const SPRITE_ALIAS: Partial<Record<string, string>> = { CAPSULE_LAB: 'WEAPONS_WORKSHOP', MODULE_WORKSHOP: 'WEAPONS_WORKSHOP' };
const fillName = (fill: number): string => (fill >= 0.85 ? 'FULL' : fill >= 0.2 ? 'HALF' : 'EMPTY');

/** The painting a thing shows; null while it has none. */
export function lookOf(item: SceneItem, live: Live = {}): Look | null {
  if (item.kind === 'OBSTACLE') {
    const sheet = sheetOf('OBSTACLES');
    return sheet && { sheet: 'OBSTACLES', frame: Object.hasOwn(sheet.frames, item.type) ? item.type : 'DEBRIS', flip: false, scale: 1 };
  }
  if (isBaseItemType(item.type) && isTrap(item.type)) {
    return sheetOf('TRAPS') && { sheet: 'TRAPS', frame: item.ruin ? 'SPENT' : item.type, flip: false, scale: item.span };
  }
  if (live.site && sheetOf('SITE')) return { sheet: 'SITE', frame: live.site, flip: false, scale: item.span / SITE_SIZE };
  const sheetName = SPRITE_ALIAS[item.type] ?? item.type;
  const sheet = sheetOf(sheetName);
  if (!sheet) return null;
  const look = (frame: string, flip = false): Look => ({ sheet: sheetName, frame, flip, scale: 1 });
  if (item.ruin) return look('RUIN');
  const tier = `T${String(tierOf(sheetName, item.level))}`;
  if (item.type === 'BUILDER_DOCK') return look(live.away ? 'AWAY' : 'HOME');
  if (Object.hasOwn(sheet.frames, `${tier}_EMPTY`)) return look(`${tier}_${fillName(live.fill ?? 0)}`);
  const dirs = DIRS.filter((d) => Object.hasOwn(sheet.frames, `${tier}_${d}`));
  if (dirs.length > 0) {
    const { dir, flip } = gunView(live.heading ?? outward(item), dirs);
    return look(`${tier}_${dir}`, flip);
  }
  return look(tier);
}

/** The painted things by the sheet each is drawn from (a site from the site sheet); unpainted ones are left out. */
export function bySheet(items: readonly SceneItem[], live: ReadonlyMap<string, Live>): Map<string, SceneItem[]> {
  const out = new Map<string, SceneItem[]>();
  for (const item of items) {
    const look = lookOf(item, live.get(item.id));
    if (!look) continue;
    const list = out.get(look.sheet);
    if (list) list.push(item); else out.set(look.sheet, [item]);
  }
  return out;
}

/** A gun at rest looks out from the base. */
export const outward = (item: Pick<SceneItem, 'wx' | 'wz'>): number => (item.wx === 0 && item.wz === 0 ? 0 : Math.atan2(item.wx, item.wz));

/** A ground point's place on the screen, in tiles: across, and up. */
export const onScreen = (wx: number, wz: number): { u: number; v: number } => ({ u: (wx - wz) / Math.SQRT2, v: -(wx + wz) / Math.sqrt(6) });

/** The picture's box on the screen. */
export function rectOf(item: SceneItem, live: Live = {}): { left: number; right: number; top: number; bottom: number; look: Look } | null {
  const look = lookOf(item, live);
  const sheet = look && sheetOf(look.sheet);
  if (!sheet) return null;
  const { u, v } = onScreen(item.wx, item.wz);
  const k = UNIT * look.scale;
  const left = u - sheet.foot[0] * k;
  const top = v + sheet.foot[1] * k;
  return { left, right: left + sheet.cell[0] * k, top, bottom: top - sheet.cell[1] * k, look };
}

/** How high over the ground a thing's picture reaches, in world units (its marks stand there). */
export function roofOf(item: SceneItem, live: Live = {}): number {
  const model = modelShown(item, live) ? modelOf(item.type, item.level, live.site) : null;
  if (model) return (live.site ? model.top * siteScaleOf(item).sy : model.top) + 0.3;
  const look = lookOf(item, live);
  const top = look && sheetOf(look.sheet)?.frames[look.frame]?.[2];
  // A unit of height is √(2/3) of a unit on the screen.
  return look && top !== undefined && top !== null ? (top * UNIT * look.scale) / Math.sqrt(2 / 3) : item.span * 0.9 + 0.4;
}

/** Where each chimney ends in the paintings, pixels right of and above the ground centre (read off the sheets). */
const CHIMNEYS: Readonly<Record<string, Readonly<Record<string, readonly (readonly [number, number])[]>>>> = {
  ALLOY_REFINERY: { T1: [[44, 123]], T2: [[15, 141], [53, 121]], T3: [[6, 135], [38, 120], [70, 105]] },
};

/** The mouths of a thing's chimneys, in the world. */
export function chimneysOf(item: SceneItem): [number, number, number][] {
  if (modelShown(item)) return [];
  const look = lookOf(item);
  const mouths = look && CHIMNEYS[look.sheet]?.[look.frame];
  if (!look || !mouths) return [];
  const k = UNIT * look.scale;
  return mouths.map(([right, up]) => {
    const side = right * k * Math.SQRT1_2;
    return [item.wx + side, (up * k) / Math.sqrt(2 / 3), item.wz - side];
  });
}

/** How solid a sheet's frame is (0–1) at a fraction of its cell, from its top left. */
export type MaskOf = (sheet: string, frame: string, x: number, y: number) => number;

/**
 * Whether the line of sight up from a ground point (towards the eye, along `back`: `sightOf`) passes through a model's
 * box: its footprint, as high as it stands.
 */
function sightHits(item: SceneItem, top: number, wx: number, wz: number, back: Back): boolean {
  let from = 0;
  let to = top / Math.max(1e-6, back.y);
  for (const [p, d, c, half] of [[wx, back.x, item.wx, item.w / 2 - 0.1], [wz, back.z, item.wz, item.h / 2 - 0.1]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p - c) > half) return false;
      continue;
    }
    const a = (c - half - p) / d, b = (c + half - p) / d;
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
  }
  return from <= to;
}
interface Back { x: number; y: number; z: number }
const ISO_BACK = backOf(ISO);

/**
 * The thing seen under a ground point: the nearest model or solid picture there, else whatever holds the tile. A model
 * is hit along the line of sight (`back`, towards the eye: the camera may be turned), a painting by its solid pixels.
 */
export function pickItem(items: readonly SceneItem[], wx: number, wz: number, mask: MaskOf, back: Back = ISO_BACK): SceneItem | null {
  const { u, v } = onScreen(wx, wz);
  const nearFirst = [...items].sort((a, b) => b.wx * back.x + b.wz * back.z - (a.wx * back.x + a.wz * back.z));
  for (const item of nearFirst) {
    const model = modelShown(item) ? modelOf(item.type) : null;
    if (model) {
      if (sightHits(item, model.top, wx, wz, back)) return item;
      continue;
    }
    const r = rectOf(item);
    if (!r || u < r.left || u > r.right || v > r.top || v < r.bottom) continue;
    const x = (u - r.left) / (r.right - r.left);
    if (mask(r.look.sheet, r.look.frame, r.look.flip ? 1 - x : x, (r.top - v) / (r.top - r.bottom)) > 0.5) return item;
  }
  const tile = worldToTile(wx, wz);
  return tile && itemAt(items, tile.tx, tile.ty);
}
