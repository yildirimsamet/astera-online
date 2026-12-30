import { useState, useSyncExternalStore } from 'react';

/**
 * HOW MANY PIXELS THIS DEVICE SPENDS ON THE GALAXY. Owner instruction, raised by
 * players reporting that the phone gets hot.
 *
 * WHAT IS ACTUALLY EXPENSIVE HERE, because the obvious answer is the wrong one.
 * `docs/visual-quality.md`'s D90 baseline is 35 draw calls and 29,576 triangles —
 * nothing, for any phone the game supports. The cost is PER PIXEL, and it is paid
 * several times over: `GalaxyCanvas` renders the scene into a multisampled
 * half-float target, `Bloom` runs a luminance pass and a mipmap chain over it, and
 * a final pass composites the result. Every one of those is a full-screen buffer,
 * and every one of them scales with the SQUARE of the device pixel ratio.
 *
 * So this file has exactly one real dial: the ceiling on that ratio. At 1.75 (1.5
 * until the owner found battles out of focus, 2026-12-22) the whole chain costs 23%
 * less than at 2, and 36% more than at 1.5. On a 400+ppi phone the difference is
 * hard to find without the two side by side.
 *
 * WHAT IS DELIBERATELY NOT A DIAL:
 *
 *   · BLOOM. Everything bright in this scene is drawn additively, on the
 *     assumption that bloom does the last step (`GalaxyCanvas`, near the
 *     composer). Without it, plumes and stars become flat white shapes with hard
 *     edges. It is also a blur over exactly the bright, high-contrast pixels that
 *     alias when the resolution drops — so it is what makes a lower ratio look
 *     acceptable. Turning it off to save power would spend the saving twice.
 *   · DRAW DISTANCE. It would remove the part that is already free, and hiding
 *     distant worlds hides the information the intel game is played with (D124).
 *
 * PER DEVICE, NOT PER COMMANDER, and it survives a reload — the same scope and the
 * same reasoning as the music switch in `lib/music.ts`, whose store shape this
 * follows. A player who turned the resolution down did it because of the phone in
 * their hand, and that fact does not travel with their account.
 */

export type RenderQuality = 'high' | 'balanced' | 'low';
/** What the player picks: a rung of their own, or `auto`, which finds the one this device keeps up with. */
export type QualityChoice = 'auto' | RenderQuality;

/** The order they are offered in: most expensive first. */
export const RENDER_QUALITIES = ['high', 'balanced', 'low'] as const;
export const QUALITY_CHOICES = ['auto', ...RENDER_QUALITIES] as const;

export interface QualityPreset {
  /**
   * The upper end of the `dpr` clamp handed to the Canvas.
   *
   * A CEILING, NOT A SETTING. It is passed as `[1, cap]`, so a device whose own
   * ratio is already below it is never asked to render ABOVE its screen — which
   * would be pure supersampling, and would make a low preset cost more than a
   * high one on a desktop.
   */
  readonly dprCap: number;
  /**
   * Samples in the composer's own render target.
   *
   * RAISED TO FOUR, NOT LOWERED, and it is the answer to the owner's report that
   * a rock's tail and the hairline on a world's limb came apart into steps once
   * the ratio dropped. Both of those are GEOMETRY — a ribbon of tapering quads and
   * a `ringGeometry` under two per cent of a world across — so both are thin
   * shapes whose coverage of a pixel falls below one. That is precisely and only
   * what multisampling fixes: four coverage samples draw a quarter-covered pixel
   * at a quarter strength instead of dropping it, which turns a dashed line back
   * into a continuous fainter one.
   *
   * IT IS THE CHEAP FIX RATHER THAN THE OBVIOUS ONE. Raising the ratio to 1.75
   * would cost 36% across the WHOLE chain — the scene, the luminance pass, the
   * mipmap chain and the composite — to half-fix it. Multisampling is paid only
   * at edges, and mobile tile-based GPUs resolve it inside tile memory. A
   * post-process pass (SMAA, FXAA) would cost two more full-screen passes and
   * soften the picture everywhere to fix the edges.
   */
  readonly multisampling: number;
}

export const QUALITY_PRESETS: Record<RenderQuality, QualityPreset> = {
  high: { dprCap: 2, multisampling: 4 },
  balanced: { dprCap: 1.75, multisampling: 4 },
  /**
   * The bottom rung still buys two samples. At a ratio of 1 EVERY thin feature is
   * sub-pixel, so this is the rung that needs coverage sampling most — dropping it
   * to save the resolve would be spending the picture on the one preset with the
   * least of it left.
   */
  low: { dprCap: 1, multisampling: 2 },
};

/**
 * THE STEPS OF `auto` (owner 2026-12-26, v2 growth phase 3): from the middle rung down to the bottom one, resolution
 * only, because the cost is per pixel. `frameGovernor.ts` decides when; the player opens no menu for it.
 */
export const AUTO_PRESETS = [
  QUALITY_PRESETS.balanced, { dprCap: 1.5, multisampling: 4 }, { dprCap: 1.25, multisampling: 4 }, QUALITY_PRESETS.low,
] as const satisfies readonly QualityPreset[];

/**
 * THE DEFAULT IS AUTOMATIC, WHICH BEGINS AT THE MIDDLE RUNG.
 *
 * The middle rung costs 23% less than the top one and is hard to tell from it; a player who wants the last of the
 * sharpness is one tap from it, and that tap is a cheaper thing to ask for than a hot phone. A device with a stored
 * choice keeps it.
 */
const DEFAULT_CHOICE: QualityChoice = 'auto';

const KEY = 'astera.quality';
/** The step `auto` found on this device and when: "2:1798300000000". */
const STEP_KEY = 'astera.quality.auto';
/** A found step is tried one higher after this long: the game and the phone both change. */
const STEP_HOLDS_MS = 7 * 86_400_000;

const store = (): Storage | null => {
  try {
    // Safari in private browsing throws on ACCESS rather than on write, so even
    // the read is guarded. See `lib/music.ts`, which learned this first.
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

const read = (key: string): string | null => {
  try {
    return store()?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

const write = (key: string, value: string): void => {
  try {
    store()?.setItem(key, value);
  } catch {
    // A read-only store still leaves the control working for this session.
  }
};

let current: QualityChoice = QUALITY_CHOICES.find((id) => id === read(KEY)) ?? DEFAULT_CHOICE;

let proven = 0;
const keepStep = (step: number): void => {
  proven = step;
  write(STEP_KEY, `${String(step)}:${String(Date.now())}`);
};

let step = ((): number => {
  const [, found, at] = /^([1-3]):(\d{13})$/.exec(read(STEP_KEY) ?? '') ?? [];
  proven = Number(found ?? 0);
  // Either way round: a clock that was set back must not hold a step for years.
  if (proven > 0 && Math.abs(Date.now() - Number(at)) > STEP_HOLDS_MS) keepStep(proven - 1);
  return proven;
})();

const listeners = new Set<() => void>();
const tell = (): void => { for (const notify of listeners) notify(); };

export const qualityChoice = (): QualityChoice => current;
export const autoStep = (): number => step;

export const renderPreset = (): QualityPreset =>
  (current === 'auto' ? AUTO_PRESETS[step] ?? QUALITY_PRESETS.low : QUALITY_PRESETS[current]);

/** The rung in force. Under `auto` everything above its bottom step counts as the middle one. */
export const renderQuality = (): RenderQuality =>
  (current !== 'auto' ? current : renderPreset() === QUALITY_PRESETS.low ? 'low' : 'balanced');

export function setRenderQuality(next: QualityChoice): void {
  if (next === current) return;
  current = next;
  write(KEY, next);
  tell();
}

/** The governor's word: the step to draw at, and the last one that proved itself, which this device keeps. */
export function moveAutoStep(next: number, provenStep: number): void {
  if (provenStep !== proven) keepStep(provenStep);
  if (next === step) return;
  step = next;
  tell();
}

/** Told after every change of the choice or the step. */
export const watchQuality = (notify: () => void): (() => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

/** Subscribe a component to the rung in force. Safe to call from anywhere in the tree. */
export const useRenderQuality = (): RenderQuality => useSyncExternalStore(watchQuality, renderQuality, renderQuality);
/**
 * The rung for a picture that is baked once and then costs nothing. A step of `auto` leaves it alone: baking the sky
 * again took the nebulae off the screen, on the very phone that could not keep up. A player's own choice bakes it again.
 */
export function useBakedQuality(): RenderQuality {
  const rung = useRenderQuality();
  const automatic = useQualityChoice() === 'auto';
  const [opened] = useState(rung);
  return automatic ? opened : rung;
}
/** What a canvas may spend now: every scene that reads a resolution reads this. */
export const useRenderPreset = (): QualityPreset => useSyncExternalStore(watchQuality, renderPreset, renderPreset);
/** What the player picked, for the menu. */
export const useQualityChoice = (): QualityChoice => useSyncExternalStore(watchQuality, qualityChoice, qualityChoice);
