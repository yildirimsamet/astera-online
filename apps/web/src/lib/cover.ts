interface Span { left: number; right: number }
interface VerticalSpan { top: number; bottom: number }

/** Trial controls reserve the bottom of the canvas, including the dock below them. */
export function bottomCover(canvas: VerticalSpan, panels: readonly VerticalSpan[]): number {
  let cover = 0;
  for (const panel of panels) {
    if (panel.top < canvas.bottom && panel.bottom > canvas.top) cover = Math.max(cover, canvas.bottom - panel.top);
  }
  return Math.min(cover, (canvas.bottom - canvas.top) * .8);
}

/** The galaxy runs under the shell's top bar as under the dock: how much of the canvas's top the bar stands over. */
export function topCover(canvas: { top: number }, bar: { bottom: number } | null): number {
  return bar ? Math.max(0, bar.bottom - canvas.top) : 0;
}

/** Never more than this share of the canvas: a sliver of galaxy still has a middle. */
const MOST = 0.8;
/** Sub-pixel rounding between a panel's edge and the canvas's. */
const EDGE = 2;

/**
 * HOW MUCH OF THE GALAXY A PAGE COVERS FROM THE RIGHT. E11 · K10.
 *
 * On a wide screen a page docks as a column over the right of the canvas. Only a panel
 * that reaches the canvas's right edge and starts inside it counts: a dialog in the
 * middle stops short of the edge, and a phone's bottom sheet starts where the canvas
 * does — neither covers anything to the side.
 */
export function rightCover(canvas: Span, panels: readonly Span[]): number {
  let cover = 0;
  for (const panel of panels) {
    const docked = panel.right >= canvas.right - EDGE && panel.left > canvas.left + EDGE;
    if (docked) cover = Math.max(cover, canvas.right - panel.left);
  }
  return Math.min(cover, (canvas.right - canvas.left) * MOST);
}
