import { canTurn, isBaseItemType } from '@astera/rules/base2d';
import type { Card } from './cardModel.js';

/** WHICH PRESSES A CHOSEN THING HAS, in order (owner 2026-12-03, item 10): only what can be done to it now. */
export type ActionId = 'info' | 'upgrade' | 'finish' | 'clear' | 'open' | 'row' | 'gate' | 'collect' | 'turn';

export function actionsOf(card: Card, can: { open: boolean; row: boolean }): ActionId[] {
  if (card.kind === 'OBSTACLE') return card.clear ? ['clear'] : [];
  const built = card.level > 0;
  const out: ActionId[] = built ? ['info'] : [];
  if (card.upgrading) out.push('finish');
  else if (card.next) out.push('upgrade');
  if (built && can.open) out.push('open');
  if (can.row) out.push('row');
  if (built && card.kind === 'WALL' && card.row === undefined) out.push('gate');
  // CoC's "Topla" (owner 2026-12-04, L7): a collector hands over even a little, without waiting for its bubble.
  if (built && card.collect !== null) out.push('collect');
  // A rectangle turns a quarter where it stands (owner 2026-12-11, "Dikdörtgen yerleşim … istiyorum").
  if (card.kind === 'BUILDING' && !can.row && isBaseItemType(card.type) && canTurn(card.type)) out.push('turn');
  return out;
}
