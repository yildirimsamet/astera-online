import type { Card } from './cardModel.js';

/** WHICH PRESSES A CHOSEN THING HAS, in order (owner 2026-12-03, item 10): only what can be done to it now. */
export type ActionId = 'info' | 'upgrade' | 'finish' | 'clear' | 'open' | 'row' | 'gate';

export function actionsOf(card: Card, can: { open: boolean; row: boolean }): ActionId[] {
  if (card.kind === 'OBSTACLE') return card.clear ? ['clear'] : [];
  const built = card.level > 0;
  const out: ActionId[] = built ? ['info'] : [];
  if (card.upgrading) out.push('finish');
  else if (card.next) out.push('upgrade');
  if (built && can.open) out.push('open');
  if (can.row) out.push('row');
  if (built && card.kind === 'WALL' && card.row === undefined) out.push('gate');
  return out;
}
