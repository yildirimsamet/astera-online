import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queueRefund, type ShipPrice, type StoredResource } from '@astera/rules/base2d';
import { Dialog, GameButton, Glyph, RoundButton } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { queueCards } from './armyModel.js';

const RESOURCES: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];
const RESOURCE_WORD = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const satisfies Record<StoredResource, string>;

/**
 * THE QUEUE ROW, AS CLASH OF CLANS DRAWS IT (owner 2026-12-05, U5): one card per run of the same order (×N),
 * the first one's clock running, the rest waiting under an hourglass. Its red key asks first and says that
 * half of the price comes back, so a cancel is never a free undo. The row stands with nothing in it too, a dashed
 * slot one card high, so the first order fills it instead of pushing what is under it down (owner 2026-12-09 S2).
 */
export function TrainQueue<T extends { paid: ShipPrice; seconds: number; readyAt: number }>({
  label, items, same, now, art, name, ask, onCancel, empty,
}: {
  label: string;
  items: readonly T[];
  same: (a: T, b: T) => boolean;
  now: number;
  art: (item: T) => string;
  name: (item: T) => string;
  /** The question's title and sentence: training a ship, or making a capsule. */
  ask: { title: string; body: (words: { ship: string; paid: string; refund: string }) => string };
  onCancel: (index: number) => void;
  /** A line said in the empty row (what to tap), or nothing. */
  empty?: string;
}) {
  const { t, i18n } = useTranslation();
  /** The order asked about: a card's last, which may have been paid otherwise than its first. */
  const [asking, setAsking] = useState<{ item: T; index: number } | null>(null);
  const price = (of: (r: StoredResource) => number) => new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(
    RESOURCES.filter((r) => of(r) > 0).map((r) => t('base2.army.price', { amount: full(of(r)), resource: t(`vocabulary.resource.${RESOURCE_WORD[r]}`) })),
  );
  return (
    <>
      <ul className="gk-train" aria-label={label} data-empty={items.length === 0}>
        {items.length === 0 && empty !== undefined && <p className="gk-train__empty gk-label">{empty}</p>}
        {queueCards(items, same, now).map((card) => {
          const what = name(card.item);
          return (
            <li key={card.last} className="gk-train__card" data-state={card.left === null ? 'waiting' : 'running'}>
              <img className="gk-train__art" src={art(card.item)} alt={what} draggable={false} />
              {card.count > 1 && <span className="gk-train__count gk-num gk-outlined">×{card.count}</span>}
              {card.left === null ? (
                <span className="gk-train__wait"><Glyph id="timed" /><span className="sr-only">{t('base2.army.waiting')}</span></span>
              ) : (
                <>
                  <span className="gk-train__time gk-num gk-outlined">{countdown(card.left)}</span>
                  <span className="gk-train__bar" aria-hidden="true"><span style={{ width: `${String(Math.round(card.progress * 1000) / 10)}%` }} /></span>
                </>
              )}
              <span className="gk-train__cancel">
                <RoundButton small tone="danger" glyph="minus" label={t('base2.army.cancel', { ship: what })} onPress={() => { setAsking({ item: items[card.last] ?? card.item, index: card.last }); }} />
              </span>
            </li>
          );
        })}
      </ul>
      {asking && (
        <Dialog ribbon={ask.title} tone="hostile" onBack={() => { setAsking(null); }}
          actions={(
            <>
              <GameButton tone="danger" wide onPress={() => { onCancel(asking.index); setAsking(null); }}>{t('base2.army.confirmCancel')}</GameButton>
              <GameButton tone="ghost" wide onPress={() => { setAsking(null); }}>{t('base2.army.keep')}</GameButton>
            </>
          )}>
          <p className="m-0 text-center">
            {ask.body({
              ship: name(asking.item),
              paid: price((r) => asking.item.paid[r]),
              refund: price((r) => queueRefund(asking.item.paid[r])),
            })}
          </p>
        </Dialog>
      )}
    </>
  );
}
