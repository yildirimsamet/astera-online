import type { ReactNode } from 'react';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph, type GlyphId } from './icons.js';
import { ringFraction } from './logic.js';
import { Dot } from './readouts.js';
import type { CssVars } from './style.js';

/**
 * A CHOSEN THING AND ITS PRESSES (owner 2026-12-03, item 10). Its name large over the world, one line under it
 * (a running clock, or why it waits), and a row of square tiles, each a picture and a word. Nothing else: what a
 * tile means in numbers is behind it.
 */
export function ActionRow({ title, note, timer, quiet = false, children }: {
  title: string;
  /** The name is said, not drawn: something else stands over the thing with it (owner 2026-12-09 S1). */
  quiet?: boolean;
  note?: ReactNode;
  timer?: { remaining: number; total: number; text: string };
  children: ReactNode;
}) {
  const done = timer ? Math.round(100 - ringFraction(timer.remaining, timer.total) * 100) : 0;
  const fill: CssVars = { '--done': `${String(done)}%` };
  return (
    <section aria-label={title} className="gk-acts gk-skin">
      {!quiet && <p className="gk-acts__title gk-display">{title}</p>}
      {timer && (
        <div className="gk-acts__clock">
          <span role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={done} className="gk-acts__bar" style={fill} />
          <span className="gk-num">{timer.text}</span>
        </div>
      )}
      {note !== undefined && <p className="gk-acts__note">{note}</p>}
      <div className="gk-acts__row">{children}</div>
    </section>
  );
}

type TileFace = { glyph: GlyphId; art?: undefined } | { art: string; glyph?: undefined };

/** One press of a chosen thing: a picture and a word on a square plate, its price on the top edge. */
export function ActionTile({ glyph, art, label, spoken, cost, tone = 'steel', lit, dim = false, news = 0, size = 'row', onPress }: TileFace & {
  label: string;
  /** The whole name for a reader (with its price). */
  spoken?: string;
  cost?: ReactNode;
  /** `action` is the one thing most worth doing here. */
  tone?: 'steel' | 'action' | 'self' | 'good' | 'danger';
  /** Something this tile turns on is on. */
  lit?: boolean;
  /** It cannot be done now and the row's note says why; the press still opens what it opens. */
  dim?: boolean;
  news?: number;
  /** `corner`: a compact, more see-through base corner tile (Galaxy, Build). */
  size?: 'row' | 'corner';
  onPress: () => void;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPress(); });
  return (
    <button type="button" {...OWN_SOUND} className={`gk-act${size === 'corner' ? ' gk-act--corner' : ''}`} data-tone={tone} {...(dim ? { 'data-dim': '' } : {})}
      {...(size === 'corner' ? { 'data-size': 'corner' } : {})}
      {...(spoken === undefined ? {} : { 'aria-label': spoken })}
      {...(lit === undefined ? {} : { 'aria-pressed': lit })} onPointerDown={own.onPointerDown} onClick={own.onClick}>
      {cost !== undefined && <span className="gk-act__cost">{cost}</span>}
      <span className="gk-act__face" aria-hidden="true">{art === undefined ? <Glyph id={glyph} /> : <img src={art} alt="" draggable={false} />}</span>
      <span className="gk-act__name" {...(size === 'corner' && label.length > 7 ? { 'data-long': '' } : {})}>{label}</span>
      {news > 0 && <span className="gk-act__news" aria-hidden="true"><Dot count={news} /></span>}
    </button>
  );
}

/** A number and what the next level adds to it: the figure, the gain in green, both on one bar (0…1 of the last level's). */
export function GainStat({ glyph, art, label, now, gain, from, to }: {
  glyph?: GlyphId;
  art?: string;
  label: string;
  now: string;
  gain?: string;
  from: number;
  to: number;
}) {
  const share = (n: number) => `${String(Math.round(Math.min(1, Math.max(0, n)) * 100))}%`;
  const bar: CssVars = { '--from': share(from), '--to': share(to) };
  return (
    <div className="gk-gain gk-well">
      <span className="gk-gain__icon" aria-hidden="true">{art ? <img src={art} alt="" /> : glyph ? <Glyph id={glyph} /> : null}</span>
      <span className="gk-label gk-gain__label">{label}</span>
      <span className="gk-gain__value gk-display gk-num">{now}{gain !== undefined && <span className="gk-gain__more">{gain}</span>}</span>
      <span className="gk-gain__bar" aria-hidden="true" style={bar} />
    </div>
  );
}
