import type { StoredResource } from '@astera/rules/base2d';
import { compact } from '../lib/format.js';

/**
 * THE "+1,2K" OVER THE ROCKET (owner 2026-12-07). What lands within 0.4 s of the first landing of an ore is one number in that
 * ore's colour (the sum, in the kit's short form); it rises a tile and fades over 0.9 s. Pure: `LootNumbers.tsx` draws them.
 */
export const TALLY_S = 0.4;
export const NUMBER_S = 0.9;
export const NUMBER_RISE = 1;

export interface LootNumber { kind: StoredResource; amount: number; x: number; z: number; born: number }

interface Window { open: number; amount: number; x: number; z: number }

/** The landings of the last 0.4 s, summed per ore. */
export class Tally {
  private windows = new Map<StoredResource, Window>();

  /** A landing of `amount` at `at` (the hatch, in world tiles) at `now`. Nothing, or not a number, is nothing. */
  add(kind: StoredResource, amount: number, at: { x: number; z: number }, now: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const w = this.windows.get(kind);
    if (w) w.amount += amount;
    else this.windows.set(kind, { open: now, amount, x: at.x, z: at.z });
  }

  /** The sums whose window has closed by `now`, born at that moment; each is then forgotten. */
  drain(now: number): LootNumber[] {
    const out: LootNumber[] = [];
    for (const [kind, w] of this.windows) {
      if (now - w.open < TALLY_S) continue;
      out.push({ kind, amount: w.amount, x: w.x, z: w.z, born: w.open + TALLY_S });
      this.windows.delete(kind);
    }
    return out;
  }

  clear(): void { this.windows.clear(); }
}

/** How far up it is and how clear, `now` on the clock it was born on; null when gone or not yet born. Clear for the first half, then fading. */
export function numberAt(n: Pick<LootNumber, 'born'>, now: number): { rise: number; alpha: number } | null {
  const age = now - n.born;
  if (age < 0 || age >= NUMBER_S) return null;
  const k = age / NUMBER_S;
  return { rise: NUMBER_RISE * k, alpha: k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5 };
}

export const numberText = (amount: number): string => `+${compact(amount)}`;
