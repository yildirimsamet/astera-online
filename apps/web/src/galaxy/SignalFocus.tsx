import { useTranslation } from 'react-i18next';
import { SHIPS, SIGNAL, type StoredResource } from '@astera/rules/base2d';
import type { BaseSignal } from '../api/v2Schemas.js';
import { CostLine, GameButton, GameHold, Glyph } from '../game-ui/index.js';
import { SIGNAL_ART, SIGNAL_GLYPH, radarShowsMore, signalLook, signalName } from '../lib/baseSignal.js';
import { haulAtBase } from '../lib/collect.js';
import { compact } from '../lib/format.js';
import { countdown, duration } from '../lib/time.js';
import { useShipArt } from '../v2base/shipSkin.js';
import { Figure, Shell } from './FocusPanel.js';
import './baseSignal.css';

const KEYS = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const satisfies Record<StoredResource, string>;

export interface SignalFocusProps {
  signal: BaseSignal;
  now: number;
  /** The first signal this commander ever found: its card says what to do with it. */
  first?: boolean;
  /** Where the one Prospector is; `NONE`: there is no Mining Dock yet. */
  miner: 'HOME' | 'OUT' | 'NONE';
  /** When it is home again, while it is out. */
  backAt: Date | null;
  /** Why nothing leaves this base at all, in words. */
  launchBlock?: string | null;
  bayFree: boolean;
  /** What each store still has room for, and the hangars; null until the base is read. */
  room: Record<StoredResource, number> | null;
  hangar: number | null;
  busy: boolean;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSend: () => void;
  onRecall: () => void;
}

/**
 * A SIGNAL'S CARD (owner 2026-12-26): what the radar has read of it, how long it stands, how long the flight is, and what
 * there is room for at home. Facts only; whether to send the one Prospector here or to a rock is the commander's to judge.
 */
export function SignalFocus({ signal, now, first = false, miner, backAt, launchBlock = null, bayFree, room, hangar, busy, open, onToggle, onClose, onSend, onRecall }: SignalFocusProps) {
  const { t, i18n } = useTranslation();
  const shipArt = useShipArt();
  const { kind, amount } = signal;
  const look = signalLook(signal);
  const flying = signal.status === 'outbound';
  const left = signal.expiresAt.getTime() - now;
  const arrives = signal.arriveAt ? t('base2.signal.arrives', { time: countdown(signal.arriveAt.getTime() - now) }) : '';
  const list = (parts: string[]) => new Intl.ListFormat(i18n.language).format(parts);
  const piles = (of: Partial<Record<'alloy' | 'crystal' | 'deuterium', number>>) => list(Object.values(KEYS).flatMap((key) => {
    const value = of[key];
    return value === undefined ? [] : [t(`focus.haul.amount.${key}`, { value: compact(value) })];
  }));
  const holds = !amount ? null : 'ship' in amount ? t(`base2.ships.${amount.ship}`) : piles(amount);
  const more = radarShowsMore(signal);
  const refusal = left <= 0 ? t('unknownSignal.expired')
    : launchBlock ?? (miner === 'NONE' ? t('base2.signal.noMiner', { dock: t('base2.items.MINING_DOCK') })
    : miner === 'OUT' ? (backAt ? t('base2.signal.back', { time: countdown(backAt.getTime() - now) }) : t('focus.asteroid.noCraft'))
    : bayFree ? null : t('unknownSignal.noBay'));

  const stores = (): string | null => {
    if (!room || kind === 'EMPTY') return null;
    if (kind === 'WRECK') {
      if (hangar === null) return null;
      const scrap = { count: hangar, percent: SIGNAL.scrapPercent };
      if (!amount || !('ship' in amount)) return t('base2.signal.hangar', scrap);
      return hangar >= SHIPS[amount.ship].housing ? t('base2.signal.hangarFits') : t('base2.signal.hangarFull', scrap);
    }
    const free = t('base2.signal.room', { list: piles({
      ...(kind === 'FUEL' ? {} : { alloy: room.ALLOY, crystal: room.CRYSTAL }), ...(kind === 'CARGO' ? {} : { deuterium: room.DEUTERIUM }),
    }) });
    const lost = spill && Object.fromEntries(Object.entries(spill).filter(([, value]) => value > 0));
    return `${free} ${!lost ? t('base2.signal.spills') : Object.keys(lost).length === 0 ? t('base2.signal.fits') : t('base2.signal.spill', { what: piles(lost) })}`;
  };
  const cargo = amount && !('ship' in amount) ? { alloy: 0, crystal: 0, deuterium: 0, ...amount } : null;
  const spill = cargo && room ? haulAtBase({ resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, caps: room }, cargo).lost : null;
  const line = stores();
  const told = first && signal.status === 'open' && kind !== 'EMPTY' ? t(amount ? 'base2.signal.firstKnown' : 'base2.signal.first') : null;
  const key = flying ? (
    <GameHold weight="reversible" size="md" tone="steel" glyph="recall" label={t('base2.signal.recall')}
      disabledReason={busy ? t('pendingStrip.recallingProspectors') : null} onCommit={onRecall} />
  ) : (
    <GameButton tone="action" wide glyph="mine" className="gk-focus__wide" marks={{ 'data-primary': '' }} pending={busy} disabledReason={refusal} onPress={onSend}>
      {t('base2.signal.send')}
    </GameButton>
  );

  return (
    <Shell {...(look ? { art: <img src={SIGNAL_ART[look]} alt="" draggable={false} className="base-signal-art" /> } : {})} glyph={kind ? SIGNAL_GLYPH[kind] : 'help'} tone="self" eyebrow={t('base2.signal.eyebrow')} title={signalName(t, signal)}
      open={open} onToggle={onToggle} onClose={onClose}
      // Open, the same facts stand below with their names.
      summary={!open && (told !== null ? <span>{told}</span> : <span>{holds !== null && <><span className="gk-tone-self">{holds}</span>{' · '}</>}
        {flying ? arrives : <>{t('base2.signal.fades', { time: countdown(left) })}{' · '}{t('base2.signal.flightShort', { time: duration(signal.minutes) })}</>}</span>)}
      peek={key} actions={key}>
      <div className="gk-mine">
        {told !== null && <p className="gk-inote" data-tone="self"><Glyph id="mine" />{told}</p>}
        {(!flying || holds !== null) && <div className="gk-well gk-figures gk-figures--well gk-figures--two">
          {cargo ? <div className="gk-figure base-signal-holds"><span className="gk-label">{t('base2.signal.holds')}</span><CostLine cost={cargo} /></div>
            : amount && 'ship' in amount && <div className="gk-figure base-signal-holds"><span className="gk-label">{t('base2.signal.holds')}</span>
              <span className="gk-num gk-figure__value"><img src={shipArt(amount.ship)} alt="" draggable={false} />{holds}</span></div>}
          {!flying && <Figure label={t('base2.signal.left')} value={countdown(left)} />}
          {!flying && <Figure label={t('base2.signal.flight')} value={duration(signal.minutes)} />}
        </div>}
        {kind === 'EMPTY' && <p className="gk-inote">{t('base2.signal.empty')}</p>}
        {more && <p className="gk-inote" data-tone="self"><Glyph id="eye" />{t(`base2.signal.${more.key}`, { level: more.level })}</p>}
        {!flying && line !== null && <p className="gk-inote" data-signal-room="" {...(spill && Object.values(spill).some((value) => value > 0) ? { 'data-tone': 'warn' } : {})}>{line}</p>}
        {flying && <p className="gk-inote"><Glyph id="rocket" />{arrives}. {t('base2.signal.recallNote')}</p>}
      </div>
    </Shell>
  );
}
