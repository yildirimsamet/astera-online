import type { BaseDoc } from '@astera/rules/base2d';
import { armyView } from './armyModel.js';

/** What the tag over a chosen building says besides its name: its level, and what it holds against its room. */
export interface NameTag {
  /** Null on a rock and on a building still going up for the first time. */
  level: number | null;
  count: { used: number; cap: number } | null;
}

/**
 * The tag over a chosen building, as Clash of Clans draws it (owner 2026-12-09 S1: "adı seviyesi yazmalı. Hangarda da ve
 * büyü üretim binamızda adının yanında durumu da yazmalı, (55/90) gibi"): the Fleet Hangar counts the hangar room and
 * the Capsule Lab its capsule slots, the numbers the Army sheet shows.
 */
export function nameTagOf(item: { kind: string; type: string; level: number }, doc: BaseDoc, now: number): NameTag {
  const level = item.kind === 'OBSTACLE' || item.level <= 0 ? null : item.level;
  if (level === null || (item.type !== 'FLEET_HANGAR' && item.type !== 'CAPSULE_LAB')) return { level, count: null };
  const army = armyView(doc, now);
  return { level, count: item.type === 'FLEET_HANGAR' ? army.room : army.capsules.slots };
}

/** Keeps a horizontally centred roof tag inside the viewport edges so edge buildings never clip their name. */
export function clampTagX(x: number, tagWidth: number, screenWidth: number, pad = 8): number {
  const half = tagWidth / 2 + pad;
  if (half * 2 >= screenWidth) return screenWidth / 2;
  return Math.min(screenWidth - half, Math.max(half, x));
}
