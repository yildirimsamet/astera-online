import { PIRATE_HULL } from './pirateFormation.js';

/** The parts of a tag (`SceneTag.tsx`), in screen pixels at its largest: the emblem's plate, the air under it, the plate of words. */
export const TAG = { mark: 26, gap: 4, plate: 22 } as const;
/** As tall as it gets on the screen, with its emblem and without. */
export const tagTall = (emblem: boolean): number => (emblem ? TAG.mark + TAG.gap : 0) + TAG.plate;
/** One of its pixels in the scene: every tag is written in one size, whatever hangs over it. */
const UNIT = (PIRATE_HULL * 1.5) / tagTall(true);
export const tagHeight = (emblem: boolean): number => tagTall(emblem) * UNIT;

/** The share of its largest where its words still read, and where it is gone. */
const READS = 0.5, GONE = 14 / 52;
/**
 * The tag belongs to its thing and goes with it as the numbers on ships do (owner 2026-12-31): it shrinks as the camera goes
 * away, and is gone before it is a speck. `projected`: its height on the screen at its size in the scene; `tall`: `tagTall`.
 */
export function tagLook(projected: number, tall: number): { px: number; alpha: number } {
  const k = Math.min(1, Math.max(0, (projected / tall - GONE) / (READS - GONE)));
  return { px: Math.min(tall, projected), alpha: k * k * (3 - 2 * k) };
}
