import type { SceneItem } from './baseView.js';
import type { SpriteLive } from './SpriteLayer.js';

/** A line let into the deck from a machine to the Command Center: its corners, how long it is, whether its machine works. */
export interface Conduit { id: string; type: string; level: number; works: boolean; points: readonly (readonly [x: number, z: number])[]; length: number }

/**
 * THE DECK'S POWER LINES (owner 2026-12-25): each machine that works or could (its `mode` on or off) has one. It crosses
 * to the nearer of the Command Center's two axes first and follows that in, so the lines of a full base gather in two
 * trunks and the floor between the buildings stays calm (owner 2026-12-17).
 */
export function conduitsOf(items: readonly SceneItem[], live: ReadonlyMap<string, SpriteLive> | undefined): Conduit[] {
  const core = items.find((i) => i.type === 'COMMAND_CENTER' && !i.ruin);
  if (!core || !live) return [];
  return items.flatMap((i): Conduit[] => {
    const mode = live.get(i.id)?.mode;
    if (i === core || i.ruin || (mode !== 'on' && mode !== 'off')) return [];
    const dx = Math.abs(i.wx - core.wx), dz = Math.abs(i.wz - core.wz);
    const bend: [number, number] = dx <= dz ? [core.wx, i.wz] : [i.wx, core.wz];
    const points: [number, number][] = [[i.wx, i.wz], ...(dx > 0 && dz > 0 ? [bend] : []), [core.wx, core.wz]];
    return [{ id: i.id, type: i.type, level: i.level, works: mode === 'on', points, length: dx + dz }];
  });
}
