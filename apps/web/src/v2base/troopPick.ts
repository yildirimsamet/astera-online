/**
 * "YOU CAN CHOOSE THESE" (owner 2026-12-07). Once the battle is on, a ship card whose type still has ships flying can be
 * pressed to choose them, and wears a small reticle: ready, or lit when that type is the chosen one. Lining up, a card
 * places ships and chooses nothing; a type with no ship left has nothing to choose. `live` is the battle being on.
 */
export type TroopPick = 'ready' | 'chosen' | null;

export const troopPick = (live: boolean, left: number, selected: boolean): TroopPick => {
  if (!live || left <= 0) return null;
  return selected ? 'chosen' : 'ready';
};
