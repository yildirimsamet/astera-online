import type { Vector3 } from 'three';

/** Something as drawn: its disc on the screen, and how far in front of the camera it stands. */
export interface ScreenDisc { x: number; y: number; radius: number; depth: number }

/**
 * WHAT IS IN FRONT IS OPAQUE, for things that are no world: a signal's find and a pirate fleet say here where they are drawn, and
 * `planetLabels.ts` drops the names that fall behind them (a name is DOM over the canvas: no depth buffer hides it).
 * A module, as `tap.ts` is one: there is one galaxy on the screen.
 */
const standing = new Map<string, readonly ScreenDisc[]>();
export function standInFront(id: string, discs: readonly ScreenDisc[]): void { standing.set(id, discs); }
export function stepAside(id: string): void { standing.delete(id); }
export const inFront = (): ScreenDisc[] => [...standing.values()].flat();

/** A ball at `at` in the camera's own space. `lens`: pixels a unit takes one unit away. */
export function screenDisc(at: Vector3, radius: number, lens: number, size: { width: number; height: number }): ScreenDisc {
  const depth = -at.z, k = lens / Math.max(0.1, depth);
  return { x: size.width / 2 + at.x * k, y: size.height / 2 - at.y * k, radius: radius * k, depth };
}
