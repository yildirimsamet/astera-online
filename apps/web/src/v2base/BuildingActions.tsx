import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { OBSTACLE_GEMS, type StoredResource } from '@astera/rules/base2d';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { ActionRow, ActionTile, CostLine } from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { SpeedupAd } from '../ui/AdButton.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { countdown, duration } from '../lib/time.js';
import { actionsOf, type ActionId } from './actionModel.js';
import type { Card } from './cardModel.js';
import { costOf } from './cost.js';
import { timeLeft } from './hudModel.js';
import { itemKey, refusalKey } from './names.js';
import { useRunDown } from './useRunDown.js';

/**
 * THE CHOSEN THING'S ROW (owner 2026-12-03, item 10; measured on CoC). Its name and level over the world and the
 * presses it has now (`actionsOf`); the numbers are in the sheets behind Information and Upgrade, so the base
 * stays in sight and the thing can be dragged at once.
 */
interface Props {
  card: Card;
  now: number;
  held: Record<StoredResource, number>;
  gems: number;
  /** The screen this building runs (the Shipyard's army shelf), when it has one. */
  open?: { label: string; art: string } | undefined;
  /** It is a wall with a line through it; `lit` once the line is chosen. */
  row: boolean;
  /** Who of the clan helped which running upgrade, and by how much (v2 growth phase 12). */
  helps?: BaseViewWire['helps'];
  /** When onboarding guides one specific action (e.g. 'finish' or 'collect'), dim/lock all other actions. */
  guideAction?: ActionId | null;
  onAction: (action: ActionId) => void;
}

const RESOURCE_KEY = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const;

export function BuildingActions({ card, now, held, gems, open, row, helps, guideAction = null, onAction }: Props) {
  const { t, i18n } = useTranslation();
  const endsAt = useRunDown(card.id, card.upgrading?.endsAt ?? null);
  const have = { alloy: held.ALLOY, crystal: held.CRYSTAL, deuterium: held.DEUTERIUM, gem: gems };
  const name = t(`base2.items.${itemKey(card.type)}`);
  const built = card.level > 0;
  const named = built ? t('base2.card.named', { name, level: card.level }) : name;
  const title = card.row ? t('base2.card.rowTitle', { count: card.row.length, title: named }) : named;
  const refusal = card.next?.refusal;
  const shut = refusal === 'KM_TOO_LOW' || refusal === 'NO_BUILDER' ? refusal : null;
  const helped = card.kind === 'OBSTACLE' || card.upgrading === null ? undefined : helps?.find((h) => h.building === card.id && h.level === card.level + 1);
  // What the Command Center, the drones or the last level say is worth a line; a price short is on the tile, marked.
  const note = card.kind === 'OBSTACLE' ? (card.clear === null ? t('base2.card.clearing') : t('base2.card.clearPays', { most: Math.max(...OBSTACLE_GEMS) }))
    : shut !== null ? t(`base2.refuse.${refusalKey(shut)}`, { km: card.next?.km ?? '' })
      : built && card.next === null && card.upgrading === null ? t('base2.card.maxed')
        : card.kind === 'WALL' && card.row === undefined && card.gate ? t('base2.card.gateNote', { used: card.gate.used, limit: card.gate.limit })
            : helped ? t('base2.card.helped', { count: helped.names.length, names: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(helped.names), time: duration(helped.ms / 60_000) }) : undefined;
  return (
    // One building's name and level stand over it (NameTagMark, owner 2026-12-09 S1); a wall line's count heads the row.
    <ActionRow title={title} quiet={!card.row} {...(note === undefined ? {} : { note })}
      {...(card.upgrading && endsAt !== null ? { timer: { remaining: endsAt - now, total: card.upgrading.totalMs, text: countdown(timeLeft(endsAt - now)) } } : {})}>
      {actionsOf(card, { open: open !== undefined, row }).map((id) => {
        const isTarget = guideAction !== null && id === guideAction;
        const dimmed = guideAction !== null && !isTarget;
        const press = () => { if (!dimmed) onAction(id); };
        const wrap = (node: ReactNode) => (
          <span key={id} className={dimmed ? 'v2-tutorial-dim inline-flex' : 'inline-flex'} {...(isTarget ? { 'data-tutorial-target': 'active' } : {})}>{node}</span>
        );
        switch (id) {
          case 'info': return wrap(<ActionTile art={V2_ART.info} label={t('base2.info.open')} onPress={press} />);
          case 'upgrade': return card.next && wrap(
            <ActionTile art={V2_ART.upgrade} label={t('base2.card.upgrade')} dim={shut !== null} onPress={press}
              cost={<CostLine cost={costOf(card.next.pay ?? card.next.resource, card.next.cost)} held={have} />} />,
          );
          case 'finish': return card.upgrading && [
            wrap(<ActionTile art={V2_ART.finish} tone="good" label={t('base2.card.finish')} onPress={press} cost={<CostLine cost={costOf('GEMS', card.upgrading.finishGems)} held={have} />} />),
            !guideAction && card.kind !== 'OBSTACLE' && <SpeedupAd key="ad" tile target={{ targetKind: 'building', buildingId: card.id }} endsAt={card.upgrading.endsAt} now={now} />,
          ];
          case 'clear': return card.clear && wrap(
            <ActionTile art={V2_ART.clear} label={t('base2.card.clear')} onPress={press} cost={<CostLine cost={costOf(card.clear.resource, card.clear.cost)} held={have} />} />,
          );
          case 'open': return open && wrap(<ActionTile art={open.art} label={open.label} onPress={press} />);
          case 'row': return wrap(<ActionTile art={V2_ART.row} label={t('base2.card.row')} lit={card.row !== undefined} onPress={press} />);
          case 'collect': return card.collect && wrap(
            <ActionTile art={RESOURCE_ART[RESOURCE_KEY[card.collect.resource]]} label={t('base2.card.collect')} onPress={press}
              cost={<span className="gk-cost gk-num">{`+${compact(card.collect.amount)}`}</span>} />,
          );
          case 'turn': return wrap(<ActionTile glyph="refresh" label={t('base2.place.turn')} onPress={press} />);
          case 'gate': return card.gate && wrap(
            <ActionTile art={V2_ART.row} label={t(card.gate.on ? 'base2.card.gateOff' : 'base2.card.gateOn')} lit={card.gate.on}
              cost={<span className="gk-cost gk-num">{`${String(card.gate.used)}/${String(card.gate.limit)}`}</span>} onPress={press} />,
          );
        }
      })}
    </ActionRow>
  );
}
