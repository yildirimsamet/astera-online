import type { HullClass } from '@astera/rules';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { combatClassLabel } from '../i18n/names.js';
import { compact, factor } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph, type GlyphId } from './icons.js';
import { cargoFit, rangeGeometry, ringFraction, type Span } from './logic.js';
import type { CssVars } from './style.js';

const pct = (value: number): string => `${String(value)}%`;

/** A chosen count: teal, outlined, and it bumps when it changes. Zero shows a quiet plus. */
export function CountBadge({ value }: { value: number }) {
  if (value <= 0) return <span className="gk-count gk-count--idle" aria-hidden="true"><Glyph id="plus" /></span>;
  return <span key={value} className="gk-count gk-num">{value}</span>;
}

/** How a ship meets the target's main class: ×1,6 green, ×0,625 red, ×1 steel — every digit the rules have. */
export function MultiplierBadge({ value }: { value: number }) {
  useTranslation(); // draws again in a new language: `factor` writes the locale's decimal mark
  const look = value > 1 ? ' gk-mult--good' : value < 1 ? ' gk-mult--hostile' : '';
  return (
    <span className={`gk-mult${look}`}>
      {value !== 1 && <Glyph id={value > 1 ? 'up' : 'down'} />}
      <span>{factor(value)}</span>
    </span>
  );
}

export function LevelBadge({ level }: { level: number }) {
  return <span className="gk-level gk-num gk-outlined">{level}</span>;
}

export function LockBadge({ reason }: { reason: string }) {
  return <span className="gk-lock"><Glyph id="lock" />{reason}</span>;
}

export function Dot({ count }: { count: number }) {
  return <span className="gk-dot gk-num">{count > 99 ? '99+' : count}</span>;
}

const CLASS_MARK: Record<HullClass, { glyph: GlyphId; plate: string }> = {
  SKIRMISHER: { glyph: 'class_skirmisher', plate: ' gk-emblem--skirmisher' },
  LANCE: { glyph: 'class_lance', plate: ' gk-emblem--lance' },
  BULWARK: { glyph: 'class_bulwark', plate: ' gk-emblem--bulwark' },
  SUPPORT: { glyph: 'class_support', plate: '' },
  PHYSICAL: { glyph: 'class_physical', plate: '' },
};

/**
 * A combat class as its mark on a plate of its own colour (owner 2026-11-12, "A · Evrim" on
 * "R1b"): Akıncı pink, Mızrak violet, Sur blue; Destek, which does not fight, steel. An
 * enemy's class keeps its colour inside a red frame. The live game still draws v2's
 * colourless ClassEmblem until its screens move to the kit (stage 4).
 */
export function Emblem({ cls, hostile = false }: { cls: HullClass; hostile?: boolean }) {
  const mark = CLASS_MARK[cls];
  return (
    <span role="img" aria-label={combatClassLabel(cls)} className={`gk-emblem${mark.plate}${hostile ? ' gk-emblem--hostile' : ''}`}>
      <Glyph id={mark.glyph} />
    </span>
  );
}

export type BarTone = 'self' | 'good' | 'hostile' | 'warn' | 'deut' | 'alloy' | 'crystal';

/** A filled bar in a glass groove. `segments` cuts it into steps; words make it thick enough to hold them. */
export function ProgressBar({
  value, max, tone = 'self', segments, text, label,
}: {
  value: number;
  max: number;
  tone?: BarTone;
  segments?: number;
  text?: ReactNode;
  label?: string;
}) {
  const share = max <= 0 ? 0 : Math.min(1, Math.max(0, value / max));
  const style: CssVars | undefined = segments ? { '--seg': `calc(100% / ${String(segments)})` } : undefined;
  return (
    <div
      className={`gk-bar${tone === 'self' ? '' : ` gk-fill-${tone}`}${segments ? ' gk-bar--segments' : ''}${text === undefined ? '' : ' gk-bar--thick'}`}
      style={style}
      {...(label === undefined ? { 'aria-hidden': true } : {
        role: 'progressbar', 'aria-label': label, 'aria-valuenow': value, 'aria-valuemin': 0, 'aria-valuemax': max,
      })}
    >
      <span className="gk-bar__fill" style={{ width: pct(share * 100) }} />
      {text !== undefined && <span className="gk-bar__text gk-outlined">{text}</span>}
    </div>
  );
}

/**
 * MY POWER AND THEIRS ON ONE AXIS. Each side is a range: solid to what is certain,
 * striped to how far it may reach. A side not fully scouted hatches to the end with
 * a "?" — never a verdict.
 */
export function RangeBars({
  mine, theirs, mineLabel, theirsLabel, mineText, theirsText,
}: {
  mine: Span;
  theirs: { low: number; high: number | null };
  mineLabel: string;
  theirsLabel: string;
  mineText: string;
  theirsText: string;
}) {
  const g = rangeGeometry(mine, theirs);
  return (
    <div className="gk-range">
      <span className="gk-range__side gk-tone-self">{mineLabel}</span>
      <div className="gk-bar" aria-hidden="true">
        <span className="gk-bar__reach" style={{ width: pct(g.mine.reach) }} />
        <span className="gk-bar__fill" style={{ width: pct(g.mine.solid) }} />
      </div>
      <span className="gk-range__value gk-display gk-num gk-outlined gk-tone-self">{mineText}</span>
      <span className="gk-range__side gk-tone-hostile">{theirsLabel}</span>
      <div className="gk-bar gk-fill-hostile" aria-hidden="true">
        {g.theirs.unknown
          ? <span className="gk-bar__unknown" style={{ width: pct(100 - g.theirs.solid) }} />
          : <span className="gk-bar__reach" style={{ width: pct(g.theirs.reach) }} />}
        <span className="gk-bar__fill" style={{ width: pct(g.theirs.solid) }} />
        {g.theirs.unknown && <span className="gk-bar__text gk-outlined" style={{ left: pct(g.theirs.solid) }}>?</span>}
      </div>
      <span className="gk-range__value gk-display gk-num gk-outlined gk-tone-hostile">{theirsText}</span>
    </div>
  );
}

/** What a trip burns out of a stock: the bar is the stock, the striped end is the spend. */
export function SpendBar({ spend, stock, label, art, text }: { spend: number; stock: number; label: string; art: string; text: string }) {
  const short = spend > stock;
  const left = stock <= 0 ? 0 : Math.max(0, (stock - spend) / stock) * 100;
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2" role="group" aria-label={`${label} ${text}`}>
      <img src={art} alt="" className="size-6 object-contain" />
      <div className="grid gap-1">
        <span className="gk-label">{label}</span>
        <div className={`gk-bar ${short ? 'gk-fill-hostile' : 'gk-fill-deut'}`} aria-hidden="true">
          <span className="gk-bar__reach" style={{ width: '100%' }} />
          <span className="gk-bar__fill" style={{ width: pct(left) }} />
        </div>
      </div>
      <span className={`gk-spend__value gk-display gk-num gk-outlined${short ? ' gk-tone-hostile' : ''}`}>{text}</span>
    </div>
  );
}

/** Whether the hold carries the loot: the hold fills, the loot band is bracketed. */
export function CargoBar({ capacity, loot }: { capacity: number; loot: Span }) {
  const g = cargoFit(capacity, loot);
  const fill = g.fit === 'covers' ? 'gk-fill-good' : g.fit === 'partial' ? 'gk-fill-warn' : 'gk-fill-hostile';
  return (
    <div className={`gk-bar ${fill}`} aria-hidden="true">
      <span className="gk-bar__fill" style={{ width: pct(g.capacity) }} />
      <span className="gk-bar__band" style={{ left: pct(g.low), width: pct(g.high - g.low) }} />
    </div>
  );
}

export type StatTone = 'neutral' | 'warn' | 'hostile' | 'good';

/** A figure in a glass well: what it is, the value, and one line under it. */
export function StatPlaque({
  glyph, art, label, value, sub, tone = 'neutral', children,
}: {
  glyph?: GlyphId;
  art?: string;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: StatTone;
  children?: ReactNode;
}) {
  return (
    <div className={`gk-stat gk-well${tone === 'neutral' ? '' : ` gk-stat--${tone}`}`}>
      <span className="gk-stat__icon" aria-hidden="true">
        {art ? <img src={art} alt="" /> : glyph ? <Glyph id={glyph} /> : null}
      </span>
      <span className="gk-stat__body">
        <span className="gk-label">{label}</span>
        <span className="gk-stat__value gk-display gk-num gk-outlined">{value}</span>
        {sub !== undefined && <span className="gk-stat__sub">{sub}</span>}
        {children}
      </span>
    </div>
  );
}

export interface HudResource {
  id: string;
  art: string;
  amount: string;
  /** Production per hour, already formatted ("+2,2K"); a pool, when given, takes its line. */
  rate?: string;
  /** How full the store is, 0…1; full turns the amount yellow. */
  store?: number;
  /** The share of the store a raid cannot take, 0…1: a tick on the store bar. */
  safe?: number;
  /**
   * What waits in the works for this store, already formatted, in the colour of what a
   * press does: green worth collecting, yellow a gap to close (the vessel is full and has
   * stopped, or the store has no room for it), quiet while there is little.
   */
  pool?: { text: string; tone: 'good' | 'warn' | 'quiet' };
  /** A press is worth it now: the pill breathes until it is pressed. */
  ripe?: boolean;
  /** Not in use yet (a colony ship): the place stays and holds nothing, so the others never move. */
  hidden?: boolean;
  /** A new value for each collection that lands: the art flies in and the figure bumps. */
  flight?: number;
  tone: 'alloy' | 'crystal' | 'deut' | 'gem';
  /** The whole name: what it holds — and, on a press, what the press does. */
  label: string;
  /** Makes the pill one press. */
  onPress?: () => void;
}

const FLIGHT = [0, 1, 2] as const;

/** From this share of its store a resource pill warns that it will soon stop filling. */
const NEAR_FULL = 0.9;

function HudPill({ item }: { item: HudResource }) {
  const own = useOwnPress(() => {
    playSound('tap');
    haptic('tap');
    item.onPress?.();
  });
  const safe = item.safe ?? 0;
  // the figure's length, so the style can fit a long one to a narrow pill (`.gk-res__amount`)
  const length: CssVars = { '--gk-len': item.amount.length };
  const body = (
    <>
      <img className="gk-res__art" src={item.art} alt="" draggable={false} />
      <span
        key={item.flight}
        className="gk-res__amount gk-display gk-num gk-outlined"
        style={length}
        {...(item.flight === undefined ? {} : { 'data-bump': '' })}
      >
        {item.amount}
      </span>
      {item.pool !== undefined
        ? <span data-pool="" data-tone={item.pool.tone} className="gk-res__pool gk-num">{item.pool.text}</span>
        : item.rate !== undefined && <span className="gk-res__rate">{item.rate}</span>}
      {item.store !== undefined && (
        <span className="gk-res__store" aria-hidden="true">
          <span className="gk-res__fill" style={{ width: pct(Math.round(Math.min(1, item.store) * 1000) / 10) }} />
          {safe > 0 && <span data-safe="" className="gk-res__safe" style={{ left: pct(Math.round(Math.min(1, safe) * 1000) / 10) }} />}
        </span>
      )}
      {item.flight !== undefined && FLIGHT.map((index) => {
        const place: CssVars = { '--i': index };
        return <img key={`${String(item.flight)}:${String(index)}`} data-collect-particle="" className="gk-res__fly" src={item.art} alt="" aria-hidden="true" style={place} />;
      })}
    </>
  );
  // A store about to fill is a warning before it is a loss (comparison row 4): from 90 % the bar turns amber.
  const store = item.store ?? 0;
  const look = `gk-res${store >= 1 ? ' gk-res--full' : store >= NEAR_FULL ? ' gk-res--near' : ''}`;
  const colour = { color: `var(--gk-${item.tone})` };
  return item.onPress === undefined
    ? <div className={look} style={colour} data-pill={item.id} aria-label={item.label} role="group">{body}</div>
    : (
      <button
        type="button"
        {...OWN_SOUND}
        className={`${look} gk-res--press`}
        style={colour}
        data-pill={item.id}
        aria-label={item.label}
        {...(item.ripe ? { 'data-ripe': '' } : {})}
        onPointerDown={own.onPointerDown}
        onClick={own.onClick}
      >
        {body}
      </button>
    );
}

/**
 * The resource bar across the top: art overlapping a dark pill, as games draw it. A pill
 * given a press is the one press that deals with its resource; one left out keeps its place.
 */
export function ResourceHud({ items, end }: { items: readonly HudResource[]; end?: ReactNode }) {
  return (
    <div className="gk-hud" data-guide-span="">
      {items.map((item) => (item.hidden
        ? <span key={item.id} className="gk-res" data-pill={item.id} data-hidden="" aria-hidden="true" />
        : <HudPill key={item.id} item={item} />))}
      {end}
    </div>
  );
}

/**
 * A STORE ON A WORLD: what it holds against what it can hold, the share a raid cannot
 * take boxed in at the start (with its shield), and what flows in each hour. A full
 * store is a gap you can close (H2, K2): the figure turns to the warning colour and the
 * bar ends in a warning cap — never the red of something done to you. Zero is a reading.
 */
export function StoreGauge({ resource, held, cap, safe, rate, label }: {
  resource: 'alloy' | 'crystal' | 'deuterium';
  held: number;
  cap: number;
  safe: number;
  rate: number;
  label: string;
}) {
  const { t } = useTranslation();
  const share = (value: number): string => pct(cap <= 0 ? 0 : Math.round(Math.min(1, Math.max(0, value / cap)) * 100));
  const full = cap > 0 && held >= cap;
  const tone = resource === 'deuterium' ? 'deut' : resource;
  const cells: CssVars = { '--seg': 'calc(100% / 12)' };
  return (
    <div role="group" aria-label={label} className="gk-store" style={{ color: `var(--gk-${tone})` }} {...(full ? { 'data-full': '' } : {})}>
      <img className="gk-store__art" src={RESOURCE_ART[resource]} alt="" />
      <span className="gk-store__held gk-num">
        {compact(Math.floor(held))}<span className="gk-store__cap">/{compact(cap)}</span>
      </span>
      <span className="gk-store__track" aria-hidden="true">
        <span className={`gk-bar gk-bar--segments gk-fill-${tone}`} style={cells}>
          <span className="gk-bar__fill" style={{ width: share(held) }} />
        </span>
        {safe > 0 && <span className="gk-store__safe" style={{ width: share(safe) }}><Glyph id="shield" /></span>}
      </span>
      <span className="gk-store__rate gk-num">
        {rate > 0 ? `+${compact(rate)}` : compact(rate)}<span className="gk-store__unit">{t('planetHero.perHourSuffix')}</span>
      </span>
    </div>
  );
}

type RoomPart = 'home' | 'away' | 'queued' | 'incoming';
const ROOM_PARTS: readonly RoomPart[] = ['home', 'away', 'queued', 'incoming'];

/**
 * A WORLD'S ROOM, AND WHAT THIS ORDER TAKES OF IT (stage 4.2; D1 the build sheet, D2 the
 * Hangar and ground). The figure reads "taken +this order / total"; the bar draws each
 * part at its share in your colour — full at home, lighter away, hatched in the queue,
 * striped and lit for the order being decided — and the legend names each part beside
 * the swatch it wears. An empty part is neither drawn nor named.
 */
export function RoomGauge({ label, total, home, away, queued, incoming = 0, legend = true, children }: {
  label: string;
  total: number;
  home: number;
  away: number;
  queued: number;
  /** The order on the sheet; zero where nothing is being ordered. */
  incoming?: number;
  /** Off where the room holds one thing only: a legend of one part names nothing. */
  legend?: boolean;
  /** What the section adds inside the well, under the legend (the ground's guns). */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const taken = home + away + queued;
  // Scaled against whichever is bigger, so an order past the end still fits the bar.
  const scale = Math.max(total, taken + incoming);
  const amounts: Record<RoomPart, number> = { home, away, queued, incoming };
  const shown = ROOM_PARTS.filter((part) => amounts[part] > 0);
  const free = Math.max(0, total - taken - incoming);
  return (
    <section data-room-bar="" className="gk-room gk-well">
      <p className="gk-room__head">
        <span className="gk-label">{label}</span>
        <span data-room-figure="" className="gk-room__figure gk-num">
          {compact(taken)}
          {incoming > 0 && <span className="gk-room__more"> +{compact(incoming)}</span>}
          <span className="gk-room__total"> / {compact(total)}</span>
        </span>
      </p>
      <span role="img" aria-label={t('roomBar.reading', { label, used: compact(taken + incoming), total: compact(total) })} className="gk-bar gk-room__bar">
        {scale > 0 && shown.map((part) => (
          <span key={part} data-part={part} className="gk-room__part" style={{ width: pct(Math.round((amounts[part] / scale) * 1000) / 10) }} />
        ))}
      </span>
      {/* An empty room says "0 / 30" once; a "free 30" under it would say it twice (owner 2026-11-17). */}
      {legend && taken + incoming > 0 && <p data-room-legend="" className="gk-room__legend">
        {shown.map((part) => (
          <span key={part} className="gk-room__key" {...(part === 'incoming' ? { 'data-order': '' } : {})}>
            <span aria-hidden="true" data-part={part} className="gk-room__swatch" />
            {t(`roomBar.${part}`, { value: compact(amounts[part]) })}
          </span>
        ))}
        <span className="gk-room__key">{t('roomBar.free', { value: compact(free) })}</span>
      </p>}
      {children}
    </section>
  );
}

/** A countdown ring with the time beside it. */
export type StatusTone = 'good' | 'hostile' | 'warn' | 'info' | 'self';

/**
 * AN EFFECT ON A FLEET OR A WORLD: a coin of its colour holding its mark, the size of the
 * change, and the time it has left. Green helps you, red hurts you, yellow is a risk you can
 * still dodge. The name is for a screen reader; on screen the mark carries it.
 */
export function StatusChip({ glyph, art, tone, label, value, until, drop = false, named = false, onPress }: {
  glyph: GlyphId;
  /** A painting in place of the mark. */
  art?: string;
  tone: StatusTone;
  label: string;
  value: string;
  until?: string;
  /** A press opens a list (the worlds): a small drop mark says so. */
  drop?: boolean;
  /** The label already names the value ("Colony · Hollow"): a reader hears it once. */
  named?: boolean;
  /** Makes the chip a question: a press says what the effect does (a 44 px target round the chip). */
  onPress?: () => void;
}) {
  const own = useOwnPress(() => {
    playSound('tap');
    haptic('tap');
    onPress?.();
  });
  const chip = (
    <span className="gk-status" data-tone={tone}>
      {art === undefined ? <span className="gk-status__coin"><Glyph id={glyph} /></span> : <img className="gk-status__art" src={art} alt="" draggable={false} />}
      {onPress === undefined && <span className="sr-only">{label}</span>}
      <span className="gk-status__value gk-num">{value}</span>
      {until !== undefined && <span className="gk-status__until gk-num">{until}</span>}
      {drop && <span className="gk-status__drop" aria-hidden="true"><Glyph id="down" /></span>}
    </span>
  );
  if (onPress === undefined) return chip;
  return (
    <button
      type="button"
      {...OWN_SOUND}
      className="gk-hit"
      aria-label={named ? label : [label, value, ...(until === undefined ? [] : [until])].join(' · ')}
      onPointerDown={own.onPointerDown}
      onClick={own.onClick}
    >
      {chip}
    </button>
  );
}

/** Whose a timer is: yours, an enemy's, or a warning. */
export type TimerTone = 'self' | 'hostile' | 'warn';

/**
 * A countdown ring, with the time beside it when there is one. The ring drains over the
 * timer's whole; with no whole known (`total` 0) it draws only its track, never a guessed
 * arc. `beat`: something is under way, so the mark beats in its owner's colour.
 */
export function Timer({ remaining, total, text, glyph = 'clock', tone, beat = false }: {
  remaining: number;
  total: number;
  text?: string;
  glyph?: GlyphId;
  tone?: TimerTone;
  beat?: boolean;
}) {
  const left = ringFraction(remaining, total);
  const length = 2 * Math.PI * 14;
  return (
    <span className="gk-timer" {...(tone === undefined ? {} : { 'data-tone': tone })} {...(beat ? { 'data-beat': '' } : {})}>
      <span className="gk-timer__ring" data-glyph={glyph} aria-hidden="true">
        <svg viewBox="0 0 34 34">
          <circle className="gk-timer__track" cx="17" cy="17" r="14" />
          {total > 0 && <circle className="gk-timer__arc" cx="17" cy="17" r="14" strokeDasharray={length} strokeDashoffset={length * (1 - left)} />}
        </svg>
        <Glyph id={glyph} />
      </span>
      {text !== undefined && <span className="gk-timer__time gk-display gk-num gk-outlined">{text}</span>}
    </span>
  );
}

/**
 * THE TIMER PLATE (G1-c, 2026-11-14): the one timer that matters most, under the top bar. A
 * cut plate in the colour of whose it is, the ring, the time large, what it is and one
 * clause, and "+N" for the timers behind it. The whole plate is one press. `live`: an enemy
 * is announced once, by its title — never the time, which would read the clock aloud.
 */
export function TimerPlate({ tone, glyph, remaining, total, time, title, detail, more = 0, live = false, label, onPress }: {
  tone: TimerTone;
  glyph: GlyphId;
  remaining: number;
  /** The whole the ring drains over; 0 when it is not known. */
  total: number;
  time: string;
  title: string;
  detail?: string;
  /** How many timers wait behind it. */
  more?: number;
  live?: boolean;
  /** What the plate is, for a screen reader ("Most urgent timer"). */
  label: string;
  onPress: () => void;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPress(); });
  return (
    <button type="button" {...OWN_SOUND} className="gk-tplate" data-tone={tone} onPointerDown={own.onPointerDown} onClick={own.onClick}>
      <span className={`gk-cut gk-cut--${tone} gk-tplate__plate`}>
        <span className="sr-only">{label}</span>
        <Timer remaining={remaining} total={total} glyph={glyph} tone={tone} beat />
        <span className="gk-tplate__time gk-display gk-num gk-outlined">{time}</span>
        <span className="gk-tplate__text">
          <span className="gk-tplate__title gk-label" {...(live ? { 'aria-live': 'polite' as const } : {})}>{title}</span>
          {detail !== undefined && <span className="gk-sub">{detail}</span>}
        </span>
        {more > 0 && <span className="gk-tplate__more gk-num">+{more}</span>}
      </span>
    </button>
  );
}

/**
 * A ROW IN A LIST OF TIMERS: the ring and its mark, what it is and one clause, and the time
 * with the clock time it lands at — or, for an order whose clock is not running yet, an
 * hourglass and the word for why (owner, 2026-10-06). One press when it can take you to the
 * timer; information otherwise.
 */
export function TimerRow({ tone, glyph, remaining, total, title, detail, time, at, waiting, onPress }: {
  tone: TimerTone;
  glyph: GlyphId;
  remaining: number;
  total: number;
  title: string;
  detail?: string;
  time?: string;
  /** The clock time it lands at ("at 14:32"). */
  at?: string;
  /** In place of a time: why no clock runs yet ("Queued"). */
  waiting?: string;
  onPress?: () => void;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPress?.(); });
  const body = (
    <>
      <Timer remaining={remaining} total={total} glyph={glyph} tone={tone} />
      <span className="gk-trow__text">
        <span className="gk-trow__title">{title}</span>
        {detail !== undefined && <span className="gk-sub">{detail}</span>}
      </span>
      {waiting !== undefined ? (
        <span data-waiting="" className="gk-trow__wait"><Glyph id="timed" />{waiting}</span>
      ) : (
        <span className="gk-trow__end">
          {time !== undefined && <span className="gk-trow__time gk-num">{time}</span>}
          {at !== undefined && <span className="gk-sub gk-num">{at}</span>}
        </span>
      )}
    </>
  );
  return onPress === undefined
    ? <div className="gk-trow" data-tone={tone}>{body}</div>
    : <button type="button" {...OWN_SOUND} className="gk-trow" data-tone={tone} onPointerDown={own.onPointerDown} onClick={own.onClick}>{body}</button>;
}

interface Cost { alloy: number; crystal: number; deuterium?: number; asterium?: number; gem?: number }

const COST_PARTS = ['alloy', 'crystal', 'deuterium', 'asterium', 'gem'] as const;
const COST_ART = { ...RESOURCE_ART, gem: V2_ART.gem } as const;

/**
 * WHAT A THING COSTS, in one line: each resource as its picture and a short figure. What
 * the store cannot pay yet wears the warning colour and a dotted underline (never colour
 * alone); the time the order takes rides at the end as the fourth currency.
 */
export function CostLine({ cost, held, time }: { cost: Cost; held?: Cost; time?: ReactNode }) {
  return (
    <span className="gk-cost">
      {COST_PARTS.map((resource) => {
        const amount = cost[resource] ?? 0;
        if (amount <= 0) return null;
        const short = held !== undefined && amount > (held[resource] ?? 0);
        return (
          <span
            key={resource}
            className="gk-cost__part gk-num"
            {...(short ? { 'data-short': '' } : {})}
            {...(resource === 'gem' ? { 'data-gem-reward': '' } : {})}
          >
            <img src={COST_ART[resource]} alt="" draggable={false} />
            {compact(amount)}
          </span>
        );
      })}
      {time}
    </span>
  );
}

/** Where an order stands: the head builds, the rest wait their turn; a vacation stops all. */
export type SlotState = 'running' | 'waiting' | 'paused' | 'staged';

const SLOT_MARK: Partial<Record<SlotState, GlyphId>> = { waiting: 'timed', paused: 'lock' };

/**
 * A SLOT OF WORK: a ring around the order's picture that fills as it builds, its name and
 * the time left beside it. A slot is a glance, not a control: a press opens the sheet where
 * an order is cancelled, which states the half that burns before it happens.
 */
export function QueueSlot({ art, name, count = 1, progress, left, state, label, onPress }: {
  art: string | null;
  name: string;
  count?: number;
  /** How far the order has built, 0 to 1. */
  progress: number;
  /** The time until it is done, or the word for why no clock runs. */
  left: string;
  state: SlotState;
  label: string;
  onPress: () => void;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPress(); });
  const mark = SLOT_MARK[state];
  return (
    <button type="button" {...OWN_SOUND} className="gk-qslot" data-state={state} aria-label={label} onPointerDown={own.onPointerDown} onClick={own.onClick}>
      <SlotRing art={art} count={count} progress={progress} />
      <span className="gk-qslot__text">
        <span className="gk-qslot__name">{name}</span>
        <span className="gk-qslot__left gk-num">
          {mark !== undefined && <Glyph id={mark} />}
          <span className="gk-qslot__time">{left}</span>
        </span>
      </span>
    </button>
  );
}

/** The slot's ring: how far the order has built, round its picture, the batch on its corner. */
export function SlotRing({ art, count = 1, progress }: { art: string | null; count?: number; progress: number }) {
  const length = 2 * Math.PI * 16;
  const built = Math.min(1, Math.max(0, progress));
  return (
    <span className="gk-qslot__ring" aria-hidden="true">
      <svg viewBox="0 0 38 38">
        <circle className="gk-qslot__track" cx="19" cy="19" r="16" />
        <circle className="gk-qslot__arc" cx="19" cy="19" r="16" strokeDasharray={length} strokeDashoffset={length * (1 - built)} />
      </svg>
      {art !== null && <img className="gk-qslot__art" src={art} alt="" draggable={false} />}
      {count > 1 && <span className="gk-qslot__count gk-num">×{count}</span>}
    </span>
  );
}

/** The mark beside a slot's time: why no clock runs. */
export const slotMark = (state: SlotState): GlyphId | undefined => SLOT_MARK[state];

/** An empty slot, said in words: the room left must be seen without counting. */
export function FreeSlot({ text }: { text: string }) {
  return <span className="gk-qslot gk-qslot--free" data-free-slot="">{text}</span>;
}

/** One line of a ranked list: medal, crest, name, the number it is ranked by. */
export function ListRow({
  rank, crest, name, sub, value, me = false, onPress,
}: {
  rank: number;
  crest: string;
  name: string;
  sub?: string;
  value: string;
  me?: boolean;
  onPress: () => void;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPress(); });
  const medal = rank <= 3 ? ` gk-rank--medal gk-rank--${String(rank)}` : '';
  return (
    <button type="button" className="gk-row" {...(me ? { 'data-me': '' } : {})} onPointerDown={own.onPointerDown} onClick={own.onClick}>
      <span className={`gk-rank gk-display gk-num${medal}`}>{rank}</span>
      <span className="gk-avatar gk-display gk-outlined">{crest}</span>
      <span className="min-w-0">
        <span className="gk-row__name">{name}</span>
        {sub !== undefined && <span className="gk-sub block truncate">{sub}</span>}
      </span>
      <span className="gk-row__value gk-display gk-num gk-outlined">{value}</span>
    </button>
  );
}

/**
 * A BUILDING IN A LIST (the builders' sheet): its picture, what it is, its clock's bar or its price; a press
 * goes to it on the base. The action beside it is a press of its own.
 */
export function SiteRow({ art, title, sub, count = 1, progress, time, price, action, dim = false, onPress }: {
  art: string;
  title: string;
  sub?: string;
  /** This many stand at the same level. */
  count?: number;
  /** A running job: how far it is (0–1) and the time left. */
  progress?: number;
  time?: string;
  /** What raising it costs. */
  price?: ReactNode;
  action?: ReactNode;
  /** Out of reach for now. */
  dim?: boolean;
  onPress: () => void;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPress(); });
  const percent = progress === undefined ? null : Math.round(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <div className="gk-srow gk-well" {...(dim ? { 'data-dim': '' } : {})}>
      <button type="button" {...OWN_SOUND} className="gk-srow__go" onPointerDown={own.onPointerDown} onClick={own.onClick}>
        <span className="gk-srow__art"><img src={art} alt="" draggable={false} />{count > 1 && <span className="gk-srow__count gk-num">×{count}</span>}</span>
        <span className="gk-srow__text">
          <span className="gk-srow__title">{title}</span>
          {sub !== undefined && <span className="gk-sub gk-num">{sub}</span>}
          {percent !== null && (
            <span className="gk-srow__clock">
              <span className="gk-site__track" role="progressbar" aria-label={title} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${String(percent)}%` }} /></span>
              {time !== undefined && <span className="gk-num">{time}</span>}
            </span>
          )}
          {price}
        </span>
      </button>
      {action}
    </div>
  );
}

type SiteTagProps =
  | { kind: 'collect'; resource: keyof typeof COST_ART; label: string; full?: boolean; onPress: () => void }
  | { kind: 'choose'; glyph: GlyphId; label: string; onPress: () => void }
  | { kind: 'blocked'; resource: keyof typeof COST_ART; text: string }
  | { kind: 'alert'; text: string }
  | { kind: 'idle'; glyph: GlyphId; text: string }
  | { kind: 'boost'; text: string }
  | { kind: 'job'; progress: number; time: string; label: string; art?: string | undefined; glyph?: GlyphId; soon?: boolean }
  | { kind: 'title'; name: string; level?: string | undefined }
  | { kind: 'note'; text: string }
  | { kind: 'gain'; resource: keyof typeof COST_ART; amount: string; label: string };

/** Two wheels of the library's "Wenrexa Gear Wheel 3", each round its own middle: the big one, and the small one that stands up and right of it. */
const GEARS = [
  ['big', 'M40.8 -50.0 66.2 -54.3 71.8 -45.7 77.4 -37.1 63.3 -15.6 65.5 -4.8 85.0 8.2 81.7 27.5 57.7 32.1 50.2 43.1 56.6 65.9 38.6 77.7 17.9 63.0 8.0 64.6 -8.2 85.0 -26.6 81.1 -31.2 57.2 -40.3 50.8 -64.8 54.6 -69.8 46.9 -74.9 39.2 -61.6 18.2 -63.8 7.4 -83.9 -6.4 -80.0 -24.9 -54.9 -31.5 -49.4 -40.0 -54.6 -64.8 -36.6 -76.6 -18.2 -61.6 -5.1 -64.0 8.7 -84.1 27.7 -79.4 31.8 -56.3zM30.8 0a30.8 30.8 0 1 0 -61.5 0a30.8 30.8 0 1 0 61.5 0z'],
  ['small', 'M32.7 -7.9 33.8 -2.3 43.8 4.5 42.1 14.5 29.7 16.8 25.8 22.4 29.0 34.2 19.6 40.3 9.0 32.6 3.9 33.4 -4.5 43.8 -14.0 41.8 -16.3 29.4 -21.0 26.1 -33.6 28.0 -36.2 24.0 -38.8 20.0 -31.9 9.2 -33.0 3.6 -43.3 -3.6 -41.2 -13.1 -28.2 -16.4 -25.4 -20.8 -28.0 -33.6 -18.6 -39.7 -9.2 -31.9 -2.4 -33.1 4.8 -43.4 14.6 -40.9 16.6 -29.0 21.3 -25.7 34.4 -27.8 37.2 -23.4 40.1 -18.9zM15.9 0a15.9 15.9 0 1 0 -31.8 0a15.9 15.9 0 1 0 31.8 0z'],
] as const;

/**
 * OVER A BUILDING'S ROOF, in the world (owner 2026-12-03: as few words as possible; seen, never glaring):
 * what waits to be collected is a pin in the ground's own tone with only the resource in it (a press
 * brings it in; a full collector's pin is amber and larger); a choice that waits for the player is that same amber pin
 * with a mark in it; stock with nowhere to go is a faded
 * pin; what was just won is its picture and its number, large; a full store is the one written tag, small on smoked glass; a yard with nothing to do is its
 * tool alone; a collector running faster is its two gears turning and a small green arrow; a job is its tool, its clock and a thin bar. Every wordless mark is read aloud. A press
 * stays here: the ground under it never hears it; what is no press lets the tap through.
 */
export function SiteTag(props: SiteTagProps) {
  switch (props.kind) {
    case 'note': return <span className="gk-site gk-site--note gk-label">{props.text}</span>;
    case 'gain':
      return (
        <span className="gk-site gk-site--gain" role="img" aria-label={props.label}>
          <img src={COST_ART[props.resource]} alt="" draggable={false} />
          <span className="gk-num gk-display gk-outlined">{props.amount}</span>
        </span>
      );
    case 'choose':
      return (
        <button type="button" className="gk-site gk-site--collect" data-scene-tap="" data-full="" aria-label={props.label} onClick={props.onPress}>
          <span className="gk-site__coin"><Glyph id={props.glyph} /></span>
        </button>
      );
    case 'alert': return <span className="gk-site gk-site--alert gk-label">{props.text}</span>;
    case 'idle': return <span className="gk-site gk-site--idle" role="img" aria-label={props.text}><Glyph id={props.glyph} /></span>;
    case 'boost':
      return (
        <span className="gk-site gk-site--boost" role="img" aria-label={props.text}>
          {GEARS.map(([size, d]) => <svg key={size} className={`gk-gear gk-gear--${size}`} viewBox="-96 -96 192 192" aria-hidden="true"><path fillRule="evenodd" d={d} /></svg>)}
          <svg className="gk-site__rise" viewBox="0 0 16 20" aria-hidden="true"><path d="M8 1 15 9H10.5V19h-5V9H1z" /></svg>
        </span>
      );
    case 'title':
      return (
        <span className="gk-site gk-site--title">
          <span className="gk-display gk-outlined">{props.name}</span>
          {props.level !== undefined && <span className="gk-site__level gk-num gk-outlined">{props.level}</span>}
        </span>
      );
    case 'blocked':
      return (
        <span className="gk-site gk-site--blocked" role="img" aria-label={props.text}>
          <span className="gk-site__coin"><img src={COST_ART[props.resource]} alt="" draggable={false} /></span>
        </span>
      );
    case 'job': {
      const percent = Math.round(Math.min(1, Math.max(0, props.progress)) * 100);
      return (
        <span className="gk-site gk-site--job" {...(props.soon ? { 'data-soon': '' } : {})}>
          {props.art !== undefined ? <img className="gk-site__art" src={props.art} alt="" draggable={false} /> : <Glyph id={props.glyph ?? 'repair'} />}
          <span className="gk-num">{props.time}</span>
          <span className="gk-site__track" role="progressbar" aria-label={props.label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${String(percent)}%` }} />
          </span>
        </span>
      );
    }
    case 'collect':
      return (
        <button type="button" className="gk-site gk-site--collect" data-scene-tap="" aria-label={props.label} {...(props.full ? { 'data-full': '' } : {})} data-resource={props.resource}
          onClick={props.onPress}>
          <span className="gk-site__coin"><img src={COST_ART[props.resource]} alt="" draggable={false} /></span>
        </button>
      );
  }
}
