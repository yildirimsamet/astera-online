/**
 * FLOATING SCENE BADGES TAKE A CLEAN TAP AND PASS EVERY DRAG TO THE CAMERA.
 *
 * Interactive badges over the base or galaxy (`[data-scene-tap]` and `[data-world-commander]`) sit
 * with `pointer-events: none` inside their scene so every pointerdown lands directly on the scene
 * canvas and pans/zooms without interruption. When a gesture ends as a clean tap within slop, the
 * scene asks here whether the tap landed on a visible badge and dispatches its click.
 */
const TAP_SLOP_PX = 4;
const SCENE_TAP_SELECTOR = '[data-scene-tap], [data-world-commander]';

export function findSceneTap(root: ParentNode, x: number, y: number): HTMLElement | null {
  const candidates = root.querySelectorAll<HTMLElement>(SCENE_TAP_SELECTOR);
  // Reverse DOM order so later-painted (topmost) badges win if two overlap.
  for (let i = candidates.length - 1; i >= 0; i--) {
    const el = candidates[i];
    if (!el) continue;
    if (getComputedStyle(el).visibility === 'hidden') continue;
    const box = el.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) continue;
    if (x < box.left - TAP_SLOP_PX || x > box.right + TAP_SLOP_PX
      || y < box.top - TAP_SLOP_PX || y > box.bottom + TAP_SLOP_PX) continue;
    return el.matches('button, a, [role="button"]') ? el : el.querySelector<HTMLElement>('button, a, [role="button"]') ?? el;
  }
  return null;
}
