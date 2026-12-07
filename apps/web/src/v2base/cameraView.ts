/**
 * THE BASE'S CAMERA AS NUMBERS. Isometric and never turning (45° round, true-isometric down), so a finger's place
 * on the screen and the ground under it are two sums apart.
 */
export interface View { x: number; z: number; zoom: number }
interface Size { width: number; height: number }

const DIAGONAL = Math.SQRT1_2;
/** A step down the screen covers this much more ground than one across it. */
const DEEP = Math.sqrt(3);

/** Where on the ground a screen step of (dx, dy) pixels leads, at `zoom` pixels a tile. */
function step(dx: number, dy: number, zoom: number): { wx: number; wz: number } {
  const across = dx / zoom;
  const deep = (dy * DEEP) / zoom;
  return { wx: (across + deep) * DIAGONAL, wz: (deep - across) * DIAGONAL };
}

/** The ground under a point of the screen (pixels from its top left). */
export function groundAt(view: View, size: Size, x: number, y: number): { wx: number; wz: number } {
  const s = step(x - size.width / 2, y - size.height / 2, view.zoom);
  return { wx: view.x + s.wx, wz: view.z + s.wz };
}

/**
 * The point of the plane `height` tiles up under the same finger: where a flying hull is when its picture is under it.
 * The ground reading of that finger is the hull's shadow, `height` short on both axes (45° round, true-isometric down).
 */
export const atHeight = (ground: { wx: number; wz: number }, height: number): { wx: number; wz: number } =>
  ({ wx: ground.wx + height, wz: ground.wz + height });

/** The ground carried (dx, dy) pixels with the finger. */
export function panned(view: View, dx: number, dy: number): View {
  const s = step(dx, dy, view.zoom);
  return { ...view, x: view.x - s.wx, z: view.z - s.wz };
}

/** Pulled out this far past the furthest view, the base is left for the galaxy. */
export const AWAY_AT = 0.7;
/** How far two fingers have pulled out since the zoom stopped answering (1: not at all). */
export const pullAway = (pull: number, stuck: boolean, factor: number): number => (factor >= 1 ? 1 : stuck ? pull * factor : pull);

/** Two fingers: what was between them stays between them. */
export function pinched(view: View, size: Size, range: { min: number; max: number }, by: { factor: number; x: number; y: number; dx: number; dy: number }): View {
  const zoom = Math.min(range.max, Math.max(range.min, view.zoom * by.factor));
  const held = groundAt(view, size, by.x, by.y);
  const now = groundAt({ ...view, zoom }, size, by.x + by.dx, by.y + by.dy);
  return { x: view.x + held.wx - now.wx, z: view.z + held.wz - now.wz, zoom };
}
