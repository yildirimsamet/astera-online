import { useEffect, useState, type ReactNode } from 'react';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { V2_ART } from '../ui/assets.js';
import { starRate } from './battle.js';
import { GameButton } from './buttons.js';
import { Glyph, type GlyphId } from './icons.js';

/** Between one earned star and the next: long enough to count them, short enough not to wait. */
export const STAR_STEP_MS = 380;
/** How long a won figure takes to count up, once the stars are out. */
const COUNT_MS = 900;

export interface BattleResultRow {
  /** A resource's picture, or a glyph for what has none (trophies). */
  art?: string;
  glyph?: GlyphId;
  label: string;
  value: number;
  format: (value: number) => string;
  tone?: 'good' | 'bad';
  /** What goes wrong with it (a store with no room for it). */
  warn?: string;
}

/**
 * A kind of ship sent in: how many, how many did not come back; `label` says both. With `onOpen` its card opens its
 * report; `best` marks the type that did the most.
 */
export interface BattleResultShip { art: string; label: string; used: number; lost: number; best?: boolean; onOpen?: () => void }

export interface BattleResultProps {
  tone: 'win' | 'loss';
  title: string;
  /** Earned stars, 0–3. */
  stars: number;
  /** The stars read aloud ("3 yıldızdan 2"). */
  starsLabel: string;
  /** One line under the stars (the destruction). */
  detail?: string;
  rows: readonly BattleResultRow[];
  /** A warning about what was won, under the rows (the cargo rocket filled: the rest stayed behind). */
  aside?: string;
  /** Where the won things are now (the fleet carries them home). */
  note?: string;
  /** `hint` says what a press on a card does. */
  /** `back`, how many came through; `refit`, the way to make good the losses. */
  ships?: { title: string; back?: string; hint?: string; refit?: { label: string; onPress: () => void }; list: readonly BattleResultShip[] };
  /** What happened, a few short lines under a heading (savaş kalbi §5.3: the report card). */
  story?: { title: string; lines: readonly string[] };
  /** One offer over the way home (the comeback bonus ad, owner 2026-12-19). */
  offer?: ReactNode;
  action: { label: string; onPress: () => void };
}

/**
 * THE END OF A BATTLE (UI-07 three beats, UI-08 a rare moment gets its own panel): the field darkens,
 * the outcome is named, the earned stars are stamped in one by one, each ringing higher, with a buzz each, then what was
 * won counts up. The reader hears the full figures at once; one press goes home. What is won sits in one
 * row of chips, a warning several share is said once; the plate scrolls, its button never does (owner 2026-12-17).
 */
export function BattleResult({ tone, title, stars, starsLabel, detail, rows, aside, note, ships, story, offer, action }: BattleResultProps) {
  const earned = Math.max(0, Math.min(3, Math.round(stars)));
  const counted = useCountUp(earned * STAR_STEP_MS + 200);
  useEffect(() => {
    const timers = Array.from({ length: earned }, (_, i) => window.setTimeout(() => { playSound('starWon', { rate: starRate(i + 1) }); haptic('commit'); }, 250 + i * STAR_STEP_MS));
    const end = window.setTimeout(() => { playSound(tone === 'win' ? 'rankup' : 'refuse'); }, 250 + earned * STAR_STEP_MS);
    return () => { for (const t of [...timers, end]) window.clearTimeout(t); };
  }, [earned, tone]);
  return (
    <div className="gk-result" role="dialog" aria-modal="true" aria-label={title} data-tone={tone}>
      <section className="gk-result__stage">
      {/* Over the plate's edge: the plate's cut corners clip what is inside it. */}
      <img className="gk-result__crest" src={tone === 'win' ? V2_ART.victory : V2_ART.defeat} alt="" draggable={false} />
      <div className="gk-result__panel gk-cut">
        <div className="gk-result__body">
        <h2 className="gk-result__title gk-display">{title}</h2>
        <div className="gk-result__stars" role="img" aria-label={starsLabel}>
          {[0, 1, 2].map((i) => (
            <span key={i} className="gk-result__star" data-earned={i < earned}>
              <img src={V2_ART.starEmpty} alt="" draggable={false} />
              {i < earned && <img className="gk-result__won" src={V2_ART.star} alt="" draggable={false} style={{ animationDelay: `${String(250 + i * STAR_STEP_MS)}ms` }} />}
            </span>
          ))}
        </div>
        {detail !== undefined && <p className="gk-result__detail gk-num">{detail}</p>}
        {rows.length > 0 && (
          <ul className="gk-result__rows">
            {rows.map((r) => (
              <li key={r.label} className="gk-result__row" data-tone={r.tone} data-warn={r.warn !== undefined || undefined} aria-label={[`${r.label} ${r.format(r.value)}`, ...(r.warn === undefined ? [] : [r.warn])].join('. ')}>
                {r.art !== undefined ? <img src={r.art} alt="" draggable={false} /> : r.glyph && <Glyph id={r.glyph} />}
                <span className="gk-result__value gk-num" aria-hidden="true">{r.format(Math.round(r.value * counted))}</span>
                {r.warn !== undefined && <span className="gk-result__flag" aria-hidden="true"><Glyph id="warn" /></span>}
              </li>
            ))}
          </ul>
        )}
        {warnings(rows).map((w) => <p key={w} className="gk-result__note" data-warn="" aria-hidden="true"><Glyph id="warn" />{w}</p>)}
        {aside !== undefined && <p className="gk-result__note" data-warn=""><Glyph id="warn" />{aside}</p>}
        {note !== undefined && <p className="gk-result__note"><Glyph id="clock" />{note}</p>}
        {ships && ships.list.length > 0 && (
          <div className="gk-result__fleet">
            <span className="gk-result__fleethead"><span className="gk-label">{ships.title}</span>{ships.back !== undefined && <b className="gk-num">{ships.back}</b>}</span>
            <ul aria-label={ships.title}>
              {ships.list.map((s) => {
                const face = (<>
                  <img src={s.art} alt="" draggable={false} />
                  <span className="gk-result__used gk-display gk-num" aria-hidden="true">×{s.used}</span>
                  {s.lost > 0 && <span className="gk-result__lost gk-display gk-num" aria-hidden="true">−{s.lost}</span>}
                  {s.best === true && <span className="gk-result__best" aria-hidden="true"><Glyph id="star" /></span>}
                </>);
                return (
                  <li key={s.label} {...(s.onOpen ? {} : { 'aria-label': s.label })} data-best={s.best === true || undefined}>
                    {s.onOpen ? <button type="button" className="gk-result__ship" aria-label={s.label} data-best={s.best === true || undefined} onClick={s.onOpen}>{face}</button> : face}
                  </li>
                );
              })}
            </ul>
            {ships.hint !== undefined && <span className="gk-result__hint">{ships.hint}</span>}
            {ships.refit && <GameButton tone="steel" size="sm" glyph="rocket" wide onPress={ships.refit.onPress}>{ships.refit.label}</GameButton>}
          </div>
        )}
        {story && story.lines.length > 0 && (
          <div className="gk-result__story">
            <span className="gk-label">{story.title}</span>
            <ul aria-label={story.title}>
              {story.lines.map((l) => <li key={l}>{l}</li>)}
            </ul>
          </div>
        )}
        </div>
        <div className="gk-result__foot">
          {offer}
          <GameButton tone="action" heavy glyph="home" wide onPress={action.onPress}>{action.label}</GameButton>
        </div>
      </div>
      </section>
    </div>
  );
}

/** Each warning once, after the rows it is about ("Alaşım, Kristal: Depo dolu, kaybolur"). */
function warnings(rows: readonly BattleResultRow[]): string[] {
  const by = new Map<string, string[]>();
  for (const r of rows) if (r.warn !== undefined) by.set(r.warn, [...(by.get(r.warn) ?? []), r.label]);
  return [...by].map(([warn, labels]) => `${labels.join(', ')}: ${warn}`);
}

/** 0 → 1 over `COUNT_MS`, starting after `delayMs`: how far the won figures have counted. */
function useCountUp(delayMs: number): number {
  const [k, setK] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now() + delayMs;
    const step = (t: number) => {
      const next = Math.max(0, Math.min(1, (t - start) / COUNT_MS));
      setK(1 - (1 - next) ** 3);
      if (next < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); };
  }, [delayMs]);
  return k;
}
