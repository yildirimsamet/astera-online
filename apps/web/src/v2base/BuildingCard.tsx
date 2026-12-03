import { useTranslation } from 'react-i18next';
import { isBaseItemType, type BaseCommand, type StoredResource } from '@astera/rules/base2d';
import { ContextCard, CostLine, GameButton, Glyph, RoundButton, type GlyphId } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import type { Card } from './cardModel.js';
import { costOf } from './cost.js';
import { timeLeft } from './hudModel.js';
import { headlineOf } from './infoModel.js';
import { compact, full } from '../lib/format.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { itemKey, refusalKey } from './names.js';

/**
 * THE TAPPED THING'S CARD (notebook §10.7, step 4.4). Its name and level, the clock of a running
 * upgrade, and the one or two presses that matter now: collect, upgrade, finish with gems, clear.
 * A press the rules would refuse says why on its face (`disabledReason`).
 */
const GLYPH: Partial<Record<string, GlyphId>> = {
  COMMAND_CENTER: 'home', ENERGY_WALL: 'shield', BASTION: 'target', HARPOON: 'target', MORTAR: 'target', THORN: 'target', ARC_PYLON: 'target',
  PLASMA_MINE: 'mine', PULSE_SPRING: 'mine', EMP_TRAP: 'mine', SHIPYARD: 'rocket', FLEET_HANGAR: 'bay', GARRISON_BAY: 'bay', CLAN_HANGAR: 'bay',
  RESEARCH_LAB: 'flask', BUILDER_DOCK: 'repair', ASTEROID: 'asteroid',
};

const NAMES = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const;

interface Props {
  card: Card;
  now: number;
  held: Record<StoredResource, number>;
  gems: number;
  onCommand: (cmd: BaseCommand) => void;
  /** Pick it up to put it somewhere else (not debris: it stays where it fell). */
  onMove: () => void;
  /** What it does and what the next level changes; debris and a site not yet built have none. */
  onInfo?: (() => void) | undefined;
  /** The screen this building runs (the Shipyard's army shelf), when it has one. */
  open?: { label: string; onPress: () => void } | undefined;
  /** A wall: choose its whole row (again: the other row through it). */
  onRow?: (() => void) | undefined;
  onClose: () => void;
}

export function BuildingCard({ card, now, held, gems, onCommand, onMove, onInfo, open, onRow, onClose }: Props) {
  const { t } = useTranslation();
  const have = { alloy: held.ALLOY, crystal: held.CRYSTAL, deuterium: held.DEUTERIUM, gem: gems };
  const why = (code: string | null, km?: number) => (code === null ? null : t(`base2.refuse.${refusalKey(code)}`, { km: km ?? '' }));
  /** A price the stores cannot pay yet stays on the face (marked short); the press says why. */
  const lock = (code: string | null, km?: number) => (code === 'NOT_ENOUGH' ? null : why(code, km));
  const glyph = GLYPH[card.type] ?? (card.kind === 'OBSTACLE' ? 'debris' : 'hull');
  const clearing = card.kind === 'OBSTACLE' && card.clear === null;
  // Beside Collect there is no room for a locked upgrade's reason: it goes up into the title instead.
  const locked = card.next ? lock(card.next.refusal, card.next.km) : null;
  const upgradeInTitle = card.collect !== null && locked !== null;
  const actions = (
    <>
      {open && <GameButton tone="self" onPress={open.onPress}>{open.label}</GameButton>}
      {card.collect && (
        <GameButton tone="action" onPress={() => { onCommand({ kind: 'COLLECT', id: card.id }); }}
          cost={<CostLine cost={costOf(card.collect.resource, card.collect.amount)} />}>{t('base2.card.collect')}</GameButton>
      )}
      {card.upgrading && (
        <GameButton tone="self" heavy onPress={() => { onCommand({ kind: 'FINISH', id: card.id }); }}
          cost={<CostLine cost={costOf('GEMS', card.upgrading.finishGems)} held={have} />}
          disabledReason={gems < card.upgrading.finishGems ? why('NOT_ENOUGH_GEMS') : null}>{t('base2.card.finish')}</GameButton>
      )}
      {card.next && !upgradeInTitle && (
        <GameButton tone={card.collect ? 'steel' : 'action'} heavy onPress={() => { onCommand(card.row ? { kind: 'UPGRADE_ROW', ids: card.row } : { kind: 'UPGRADE', id: card.id }); }}
          cost={<CostLine cost={costOf(card.next.resource, card.next.cost)} held={have} {...(card.next.seconds > 0 ? { time: <span className="gk-num">{countdown(card.next.seconds * 1000)}</span> } : {})} />}
          disabledReason={lock(card.next.refusal, card.next.km)}>{t('base2.card.upgrade')}</GameButton>
      )}
      {card.clear && (
        <GameButton tone="action" heavy onPress={() => { onCommand({ kind: 'CLEAR', id: card.id }); }}
          cost={<CostLine cost={costOf(card.clear.resource, card.clear.cost)} held={have} time={<span className="gk-num">{countdown(card.clear.seconds * 1000)}</span>} />}
          disabledReason={lock(card.clear.refusal)}>{t('base2.card.clear')}</GameButton>
      )}
    </>
  );
  const gain = card.next && !card.upgrading && isBaseItemType(card.type) ? headlineOf(card.type, card.level) : null;
  const next = gain?.next ?? null;
  const line = gain && next !== null && (
    // Beside the press there is room for the numbers, not the stat's name: the picture names it.
    <p className="v2-card__gain" aria-label={`${t(`base2.info.stats.${gain.id}`)} ${full(gain.now)} → ${full(next)}`} title={t(`base2.info.stats.${gain.id}`)}>
      {gain.resource ? <img src={RESOURCE_ART[NAMES[gain.resource]]} alt="" /> : <Glyph id={gain.id === 'hp' ? 'shield' : gain.id === 'housing' ? 'bay' : 'attack'} />}
      <span className="gk-num">{compact(gain.now)}</span>
      <Glyph id="next" />
      <span className="gk-num v2-card__next">{compact(next)}</span>
    </p>
  );
  const title = card.kind === 'OBSTACLE' ? (clearing ? t('base2.card.clearing') : undefined)
    : card.next === null && card.upgrading === null ? `${t('base2.card.level', { level: card.level })} · ${t('base2.card.maxed')}`
      : t('base2.card.level', { level: card.level });
  const named = card.row ? t('base2.card.rowTitle', { count: card.row.length, title })
    : upgradeInTitle && title !== undefined ? `${title} · ${locked}` : title;
  return (
    <ContextCard
      tone={card.upgrading ? 'warn' : 'self'}
      glyph={glyph}
      eyebrow={t(`base2.items.${itemKey(card.type)}`)}
      {...(named === undefined ? {} : { title: named })}
      {...(card.upgrading ? { timer: { remaining: card.upgrading.endsAt - now, total: card.upgrading.totalMs, text: countdown(timeLeft(card.upgrading.endsAt - now)) } } : {})}
      {...(line ? { children: line } : {})}
      actions={actions}
      {...(card.kind === 'OBSTACLE' ? {} : { tools: (
        <>
          {onRow && <RoundButton small glyph="row" label={t('base2.card.row')} lit={card.row !== undefined} onPress={onRow} />}
          {onInfo && <RoundButton small glyph="help" label={t('base2.info.open')} onPress={onInfo} />}
          <RoundButton small glyph="move" label={t('base2.place.move')} onPress={onMove} />
        </>
      ) })}
      onDismiss={onClose}
      dismissLabel={t('base2.card.close')}
    />
  );
}
