import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph, type GlyphId } from './icons.js';
import type { TileFact } from './menu.js';
import type { CssVars } from './style.js';

/**
 * THE PARTS AN INFO SHEET IS READ BY (owner 2026-12-04, D1: "the icons must each have their own colour; the
 * next-level comparison is hard to read; theirs is alive, fresh, explains itself"). Each figure has its own hue
 * (`--gk-stat-*`): its icon, its bar and its gain wear it, so the eye reads by colour before words (UI-01: the
 * colour never comes alone, the icon and the words ride with it).
 */
export type StatHue = 'hp' | 'dps' | 'range' | 'speed' | 'housing' | 'time' | 'splash' | 'heal' | 'storage';

const HUE_GLYPH: Record<StatHue, GlyphId> = {
  hp: 'shield', dps: 'attack', range: 'target', speed: 'speed', housing: 'bay', time: 'clock', splash: 'target', heal: 'repair', storage: 'crate',
};

/** Non-zero Lv1 figures still show a visible stub and gain slice on wide multi-level scales (T-07). */
const MIN_FILL = 0.05;
const MIN_GAIN = 0.03;
const share = (n: number, of: number): number => {
  if (of <= 0) return 1;
  if (n <= 0) return 0;
  return Math.min(1, Math.max(MIN_FILL, n / of));
};
const pct = (n: number): string => `${String(Math.round(n * 1000) / 10)}%`;

/** A painted icon, or the glyph drawn in the figure's colour while the picture is missing. */
function StatIcon({ art, glyph }: { art?: string; glyph: GlyphId }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="gk-statbar__icon" aria-hidden="true">
      {art !== undefined && !broken
        ? <img src={art} alt="" draggable={false} onError={() => { setBroken(true); }} />
        : <Glyph id={glyph} />}
    </span>
  );
}

/** One thing that raises a figure: its picture, its name and how much ("+14%"). */
export interface StatFrom { art: string; label: string; value: string }

/**
 * ONE FIGURE AS A BAR. The figure fills its share of the bar against what it reaches at the last level, so a sheet's
 * bars show growth; the next level is a brighter piece right after it; the words and numbers sit on the bar. A figure
 * at its top fills the bar and wears `maxed` instead of a gain. The numbers are text; the bar is decoration.
 */
export function StatBar({ hue, art, glyph, label, value, gain, now, base = now, from = [], next, max, maxed }: {
  hue: StatHue;
  art?: string;
  glyph?: GlyphId;
  label: string;
  value: string;
  /** What the next level adds, as written ("+15"). */
  gain?: string;
  now: number;
  /** The unit's own share of `now`; what is over it, research and parts, is lit apart on the bar (owner 2026-12-24). */
  base?: number;
  /** What the added share comes from, under the bar. */
  from?: readonly StatFrom[];
  next: number | null;
  /** The figure at the last level: the bar's full length. */
  max: number;
  /** The chip a figure at its top wears ("Azami"). */
  maxed?: string;
}) {
  const fill = share(now, max);
  const rawGrown = next === null ? fill : Math.max(fill, share(next, max));
  const grown = next !== null && next > now && fill < 1 ? Math.min(1, Math.max(rawGrown, fill + MIN_GAIN)) : rawGrown;
  const added = fill - share(Math.min(base, now), max);
  const style: CssVars = { '--fill': pct(fill), '--gain': pct(grown - fill), '--added': pct(added) };
  return (
    <div className="gk-statbar" data-hue={hue} style={style}>
      <StatIcon {...(art === undefined ? {} : { art })} glyph={glyph ?? HUE_GLYPH[hue]} />
      <div className="gk-statbar__body">
        <span className="gk-statbar__track" aria-hidden="true"><span className="gk-statbar__fill" />{added > 0 && <span className="gk-statbar__added" />}<span className="gk-statbar__gain" /></span>
        <span className="gk-statbar__text gk-outlined">
          <span className="gk-statbar__label">{label}</span>
          <span className="gk-statbar__value gk-num">{value}</span>
          {gain !== undefined && next !== null && <span className="gk-statbar__plus gk-num">{gain}</span>}
        </span>
        {from.length > 0 && (
          <span className="gk-statbar__from">
            {from.map((f) => <span key={f.label} className="gk-statbar__source"><img src={f.art} alt="" draggable={false} /><span>{f.label}</span><b className="gk-num">{f.value}</b></span>)}
          </span>
        )}
      </div>
      {maxed !== undefined && next === null && <span className="gk-statbar__max gk-label">{maxed}</span>}
    </div>
  );
}

/**
 * THE UNIT AS THE HERO OF ITS SHEET (UI-13: the oversized subject). The picture stands big on a hex metal plinth with
 * a crisp cyan rim, over lit steel fading to the dark and a faint hangar-floor grid. No round glow behind it.
 */
export function UnitStage({ art, label, figure, children }: {
  art: string;
  label: string;
  /** A live figure (a ship's 3D model) standing in the picture's place. */
  figure?: ReactNode;
  children?: ReactNode;
}) {
  const [drop, setDrop] = useState(0);
  return (
    <div className="gk-unitstage" style={{ '--drop': drop } as CssVars}>
      <span className="gk-unitstage__floor" aria-hidden="true" />
      <span className="gk-unitstage__plinth" aria-hidden="true" />
      {figure === undefined
        ? <img className="gk-unitstage__art" src={art} alt={label} draggable={false} onLoad={(event) => { setDrop(dropOf(event.currentTarget)); }} />
        : <div className="gk-unitstage__figure" role="img" aria-label={label}>{figure}</div>}
      {children !== undefined && <div className="gk-unitstage__over">{children}</div>}
    </div>
  );
}

/** The see-through rows under a picture's lowest drawn row (alpha above 32): how far its piece floats over its foot. */
export function clearRowsBelow(rgba: Uint8ClampedArray, width: number, height: number): number {
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = 0; x < width; x += 1) if ((rgba[(y * width + x) * 4 + 3] ?? 0) > 32) return height - 1 - y;
  }
  return height;
}

/** The share of the picture's height that is clear under its piece, so the stage can set the piece on the plinth. */
function dropOf(img: HTMLImageElement): number {
  const { naturalWidth: w, naturalHeight: h } = img;
  const ctx = w > 0 && h > 0 ? document.createElement('canvas').getContext('2d') : null;
  if (!ctx) return 0;
  ctx.canvas.width = w;
  ctx.canvas.height = h;
  ctx.drawImage(img, 0, 0);
  return clearRowsBelow(ctx.getImageData(0, 0, w, h).data, w, h) / h;
}

/**
 * A WARNING AS AN ICON ON WHAT IT IS ABOUT (owner 2026-12-29): the whole of it is the key, and a press opens the words in a
 * box over what is below, so nothing on the plate moves. A second press, or one anywhere else, closes it. The box stands
 * under the nearest positioned parent, as wide as it. A reader hears the words with the name.
 */
export function WarnPress({ label, text, children }: { label: string; text: string; children: ReactNode }) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!(event.target instanceof Node && root.current?.contains(event.target))) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => { document.removeEventListener('pointerdown', away); };
  }, [open]);
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); setOpen((was) => !was); });
  return (
    <span ref={root} className="gk-warnpress">
      <button type="button" {...OWN_SOUND} className="gk-warnpress__key" aria-label={`${label}. ${text}`} aria-expanded={open} aria-controls={id}
        onPointerDown={own.onPointerDown} onClick={own.onClick}>
        {children}
        <Glyph id="warn" />
      </button>
      {open && <span id={id} className="gk-warnbox">{text}</span>}
    </span>
  );
}

/** `art`: the figure's painted icon, when the fact is one of the coloured figures (range, speed, room…). */
export interface Fact { label: string; value: ReactNode; wide?: boolean; art?: string }

/** FACTS AS SMALL LABELLED CARDS, two to a row: the label small and dim, the value bold and bright. */
export function FactGrid({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="gk-factgrid">
      {facts.map((f, i) => (
        <div key={`${String(i)}:${f.label}`} className="gk-factgrid__cell gk-well" {...(f.wide === true ? { 'data-wide': '' } : {})} {...(f.art === undefined ? {} : { 'data-art': '' })}>
          {f.art !== undefined && <img className="gk-factgrid__icon" src={f.art} alt="" draggable={false} />}
          <dt className="gk-label">{f.label}</dt>
          <dd className="gk-factgrid__value">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The tile's ground: ships blue-violet, defences red-amber, economy gold-green, a specialisation by its branch. */
export type PortraitFamily = 'ships' | 'defence' | 'economy' | 'producer' | 'raider' | 'defender' | 'scout';

/**
 * A LIST ENTRY THAT IS A PICTURE (the Lab's wall of units). The art fills the tile on its family's gradient, the level
 * sits top-left, the price at the bottom (marked short when the stock cannot pay it). Locked: grey, with what opens it.
 * At work: a timer band in place of the price. A press opens it, locked or not, so a locked unit can still be read.
 */
export function PortraitTile({ tile, family, art, name, level, count, facts = [], price, locked = null, dim = null, running, note, info, onPress }: {
  /** What the tile stands for, for the code that finds it. */
  tile?: string;
  family: PortraitFamily;
  art: string;
  name: string;
  level?: number;
  /** How many stand ready ("×5"), on the picture's foot. */
  count?: string;
  /** A short row of what it is (hull, fire, room) between the name and the price: the tile grows to hold it. */
  facts?: readonly TileFact[];
  /** The price, and the time it takes beside it. */
  price?: { art: string; amount: string; short?: boolean; time?: string };
  locked?: string | null;
  /** Refused for a reason told once elsewhere on the page: dimmed, its picture and price still read; the reason is spoken. */
  dim?: string | null;
  running?: string;
  /** Said in the price's place when there is nothing to buy ("Son seviye"). */
  note?: string;
  /** Its own information key on the top corner, apart from the tile's press. */
  info?: { label: string; onPress: () => void };
  onPress: () => void;
}) {
  const own = useOwnPress(() => {
    playSound('tap');
    haptic('tap');
    onPress();
  });
  const spoken = [name, ...(level === undefined ? [] : [String(level)]), ...(count === undefined ? [] : [count]), ...facts.map((f) => `${f.label} ${f.value}`), ...(locked !== null ? [locked] : running !== undefined ? [running] : note !== undefined ? [note] : price ? [price.amount] : []), ...(dim === null ? [] : [dim])];
  return (
    <div className="gk-portrait" {...(dim === null ? {} : { 'data-dim': '' })} data-family={family} {...(tile === undefined ? {} : { 'data-tile': tile })} {...(facts.length > 0 ? { 'data-facts': '' } : {})} {...(locked === null ? {} : { 'data-locked': '' })} {...(running === undefined ? {} : { 'data-running': '' })}>
      <button type="button" {...OWN_SOUND} className="gk-portrait__go" aria-label={spoken.join('. ')} onPointerDown={own.onPointerDown} onClick={own.onClick}>
        <img className="gk-portrait__art" src={art} alt="" draggable={false} />
        {level !== undefined && <span className="gk-portrait__level gk-num gk-outlined">{level}</span>}
        {count !== undefined && <span className="gk-portrait__count gk-num gk-outlined">{count}</span>}
        {locked === null && price?.time !== undefined && <span className="gk-portrait__time gk-num gk-outlined"><Glyph id="clock" />{price.time}</span>}
        <span className="gk-portrait__name gk-outlined">{name}</span>
        {facts.length > 0 && (
          <span className="gk-portrait__facts">
            {facts.map((f) => (
              <span key={f.label} className="gk-portrait__fact">
                {f.art !== undefined ? <img src={f.art} alt="" draggable={false} /> : f.glyph && <Glyph id={f.glyph} />}
                <span className="gk-num">{f.value}</span>
              </span>
            ))}
          </span>
        )}
        {locked !== null
          ? <span className="gk-portrait__band gk-portrait__band--lock"><Glyph id="lock" />{locked}</span>
          : running !== undefined
            ? <span className="gk-portrait__band gk-portrait__band--run gk-num"><Glyph id="clock" />{running}</span>
            : note !== undefined
              ? <span className="gk-portrait__band gk-portrait__band--note">{note}</span>
              : price && (
              <span className="gk-portrait__price gk-num" {...(price.short === true ? { 'data-short': '' } : {})}>
                <img src={price.art} alt="" draggable={false} />{price.amount}
              </span>
            )}
      </button>
      {info && (
        <button type="button" className="gk-portrait__info" aria-label={info.label} onClick={() => { playSound('tap'); haptic('tap'); info.onPress(); }}>
          <Glyph id="help" />
        </button>
      )}
    </div>
  );
}
