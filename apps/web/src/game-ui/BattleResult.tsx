import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { V2_ART } from '../ui/assets.js';
import { starRate } from './battle.js';
import { GameButton } from './buttons.js';
import { Glyph, type GlyphId } from './icons.js';
import { WarnPress } from './info.js';
import { ProgressBar, type BarTone } from './readouts.js';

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
  /** What goes wrong with it (a store with no room for it): an icon on it, its words a press away. */
  warn?: string;
  /** All the rocket could bring of it: it is drawn as a bar, filled to its share of that (owner 2026-12-29). */
  of?: { value: number; text: string; tone: BarTone };
}

/**
 * A kind of ship sent in: how many, how many did not come back; `label` says both. With `onOpen` its card opens its
 * report; `best` marks the type that did the most.
 */
export interface BattleResultShip { art: string; label: string; used: number; lost: number; best?: boolean; onOpen?: () => void }

/** A story line that opens what it tells: the line on the left, what a press does on the right; `strong`, it stands out. */
export interface StoryKey { text: string; label: string; strong: boolean; onPress: () => void }

/** The Commander Ship's own card over the fleet's: how it came back, and its XP (plus optional 2x PvP boost badge). */
export interface BattleResultHero { art: string; name: string; level: string; state: string; hurt: boolean; xp?: { value: number; max: number; text: string }; gained?: string; boost?: string; boostHint?: string; ready?: string }

export interface BattleResultProps {
  tone: 'win' | 'loss';
  title: string;
  /** Earned stars, 0–3; none given, a battle that has none (a pirate fleet's) shows no row of them. */
  stars?: number;
  /** Per-star honest fill fraction (0–1): [left 50%, middle Command Center, right 100%]; fills left-to-right. */
  starFills?: readonly [number, number, number];
  /** The stars read aloud ("3 yıldızdan 2"). */
  starsLabel?: string;
  /** One line under the stars (the destruction). */
  detail?: string;
  rows: readonly BattleResultRow[];
  /** The name of the bars, for a reader: the pictures say it. */
  cargo?: string;
  /** Right under what was won: the key that adds to it (owner 2026-12-31). */
  more?: ReactNode;
  /** A warning about the battle itself (the fleet pulled out early): an icon beside `detail`, its words a press away. */
  aside?: string;
  /** Where the won things are now (the fleet carries them home). */
  note?: string;
  hero?: BattleResultHero;
  /** `back`, how many came through; `hint` says what a press on a card does. */
  ships?: { title: string; back?: string; hint?: string; list: readonly BattleResultShip[] };
  /** What happened, a few short lines under a heading (savaş kalbi §5.3: the report card); a line may be a key to what it tells. */
  story?: { title: string; lines: readonly (string | StoryKey)[] };
  /** One offer over the way home (sharing the battle, a prize to take). */
  offer?: ReactNode;
  /** The key the player most likely wants next: home, unless it says otherwise. */
  action: { label: string; glyph?: GlyphId; onPress: () => void };
}

/**
 * THE END OF A BATTLE (UI-07 three beats, UI-08 a rare moment gets its own panel): the field darkens,
 * the outcome is named, the earned stars are stamped in one by one, each ringing higher, with a buzz each, then what was
 * won counts up. The reader hears the full figures at once; one press goes home. What the rocket brings is a bar each,
 * the rest chips beside the detail; the plate scrolls, its button never does (owner 2026-12-17). It is kept short enough
 * that a full raid's end stands on one phone screen (owner 2026-12-31).
 */
/*
  VFX brief (star fill, owner 2027-01-02):
  - What happens: each star's metal face fills smoothly left-to-right to its true battle progress (left: 50% clear, middle:
    Command Center damage, right: 100% clear); a 100% star snaps bright with its chime while a partial star settles muted.
  - Asset: existing `V2_ART.starEmpty` + `V2_ART.star` clipped via CSS `--fill` (no glow/halo, zero extra phone height).
  - Why: earned stars stay unmistakable while honest near-misses read at a glance without cluttering 350 px screens.
*/
export function BattleResult({ tone, title, stars, starFills, starsLabel, detail, rows, cargo, more, aside, note, hero, ships, story, offer, action }: BattleResultProps) {
  const fills: readonly [number, number, number] | null = starFills ?? null;
  const earnedList = fills
    ? fills.map((f) => f >= 1)
    : [0, 1, 2].map((i) => i < Math.max(0, Math.min(3, Math.round(stars ?? 0))));
  const earned = earnedList.filter(Boolean).length;
  const counted = useCountUp(earned * STAR_STEP_MS + 200);
  const chips = rows.filter((r) => r.of === undefined);
  const bars = rows.filter((r) => r.of !== undefined);
  const fleet = ships !== undefined && ships.list.length > 0;
  const landing = note !== undefined && <p className="gk-result__note"><Glyph id="clock" />{note}</p>;
  const figure = detail !== undefined && <span className="gk-result__detail gk-num">{detail}</span>;
  useEffect(() => {
    const timers = Array.from({ length: earned }, (_, i) => window.setTimeout(() => { playSound('starWon', { rate: starRate(i + 1) }); haptic('commit'); }, 250 + i * STAR_STEP_MS));
    const end = window.setTimeout(() => { playSound(tone === 'win' ? 'rankup' : 'refuse'); }, 250 + earned * STAR_STEP_MS);
    return () => { for (const t of [...timers, end]) window.clearTimeout(t); };
  }, [earned, tone]);
  let earnedIdx = 0;
  return (
    <div className="gk-result gk-skin" role="dialog" aria-modal="true" aria-label={title} data-tone={tone}>
      <section className="gk-result__stage">
      {/* Over the plate's edge: the plate's cut corners clip what is inside it. */}
      <img className="gk-result__crest" src={tone === 'win' ? V2_ART.victory : V2_ART.defeat} alt="" draggable={false} />
      <div className="gk-result__panel">
        <div className="gk-result__body">
        <h2 className="gk-result__title gk-display">{title}</h2>
        {stars !== undefined && <div className="gk-result__stars" role="img" aria-label={starsLabel}>
          {[0, 1, 2].map((i) => {
            const isEarned = earnedList[i] === true;
            const rawFill = fills ? Math.max(0, Math.min(1, fills[i] ?? 0)) : isEarned ? 1 : 0;
            const partial = !isEarned && rawFill > 0.02;
            const order = isEarned ? earnedIdx++ : i;
            return (
              <span key={i} className="gk-result__star" data-earned={isEarned} {...(partial ? { 'data-partial': 'true' } : {})}>
                <img src={V2_ART.starEmpty} alt="" draggable={false} />
                {isEarned && (
                  <img className={fills ? 'gk-result__won gk-result__won--wipe' : 'gk-result__won'} src={V2_ART.star} alt="" draggable={false}
                    style={{ animationDelay: `${String(250 + order * STAR_STEP_MS)}ms` }} />
                )}
                {partial && (
                  <img className="gk-result__fill" src={V2_ART.star} alt="" draggable={false}
                    style={{ '--fill': String(rawFill), animationDelay: `${String(250 + i * 240)}ms` } as CSSProperties} />
                )}
              </span>
            );
          })}
        </div>}
        {(figure || chips.length > 0) && (
          <div className="gk-result__line">
            {aside === undefined ? figure : <WarnPress label={detail ?? title} text={aside}>{figure}</WarnPress>}
            {chips.length > 0 && <ul className="gk-result__rows">{chips.map((r) => <Won key={r.label} row={r} counted={counted} />)}</ul>}
          </div>
        )}
        {(bars.length > 0 || more) && (
          <div className="gk-result__cargo">
            {bars.length > 0 && <ul {...(cargo === undefined ? {} : { 'aria-label': cargo })}>{bars.map((r) => <Won key={r.label} row={r} counted={counted} />)}</ul>}
            {more}
          </div>
        )}
        {!fleet && landing}
        {hero && (
          <div className="gk-result__hero" data-hurt={hero.hurt || undefined}>
            <img src={hero.art} alt="" draggable={false} />
            <div>
              <p className="gk-result__heroname"><b>{hero.name}</b><small>{hero.level}</small><span><Glyph id={hero.hurt ? 'damaged' : 'check'} />{hero.state}</span></p>
              {(hero.xp !== undefined || hero.gained !== undefined) && <div className="gk-result__heroxp">
                {hero.xp && <ProgressBar value={hero.xp.value} max={hero.xp.max} tone="deut" text={hero.xp.text} label={hero.name} />}
                {hero.gained !== undefined && (
                  <span className="gk-result__herogain">
                    <b className="gk-num">{hero.gained}</b>
                    {hero.boost !== undefined && <em className="gk-result__heroboost" title={hero.boostHint}>{hero.boost}</em>}
                  </span>
                )}
              </div>}
              {hero.boostHint !== undefined && <p className="gk-result__heroboosthint">{hero.boostHint}</p>}
              {hero.ready !== undefined && <p className="gk-result__heroready"><Glyph id="up" />{hero.ready}</p>}
            </div>
          </div>
        )}
        {fleet && (
          <div className="gk-result__fleet">
            <div className="gk-result__fleethead">{ships.back !== undefined && <b className="gk-num">{ships.back}</b>}{landing}</div>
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
          </div>
        )}
        {story && story.lines.length > 0 && <Story {...story} />}
        </div>
        <div className="gk-result__foot">
          {offer}
          <GameButton tone="action" heavy glyph={action.glyph ?? 'home'} wide onPress={action.onPress}>{action.label}</GameButton>
        </div>
      </div>
      </section>
    </div>
  );
}

/** What happened: its first line, the one that decided it, and the rest behind the heading, so the plate stays short (owner 2026-12-31). */
function Story({ title, lines }: NonNullable<BattleResultProps['story']>) {
  const [open, setOpen] = useState(false);
  const shown = open ? lines : lines.slice(0, 1);
  return (
    <div className="gk-result__story">
      {lines.length > 1
        ? <button type="button" {...OWN_SOUND} className="gk-result__storyhead gk-label" aria-expanded={open} onClick={() => { playSound('tap'); haptic('tap'); setOpen((was) => !was); }}>{title}<Glyph id={open ? 'up' : 'down'} /></button>
        : <span className="gk-label">{title}</span>}
      <ul aria-label={title}>
        {shown.map((l) => (typeof l === 'string' ? <li key={l}>{l}</li> : (
          <li key={l.text} className="gk-result__keyline">
            <button type="button" {...OWN_SOUND} data-strong={l.strong || undefined} aria-label={`${l.label}: ${l.text}`} onClick={() => { playSound('tap'); haptic('tap'); l.onPress(); }}>
              <span>{l.text}</span><b>{l.label}<Glyph id="play" /></b>
            </button>
          </li>
        )))}
      </ul>
    </div>
  );
}

/** One thing won: a chip, or a bar against all there was room for. With a warning the whole of it is its key. */
function Won({ row: r, counted }: { row: BattleResultRow; counted: number }) {
  const name = `${r.label} ${r.format(r.value)}${r.of ? `/${r.of.text}` : ''}`;
  const figure = r.format(Math.round(r.value * counted));
  const face = (<>
    {r.art !== undefined ? <img src={r.art} alt="" draggable={false} /> : r.glyph && <Glyph id={r.glyph} />}
    {r.of
      ? <ProgressBar value={r.value * counted} max={r.of.value} tone={r.of.tone} text={<><b className="gk-num">{figure}</b><span className="gk-num">/{r.of.text}</span></>} />
      : <span className="gk-result__value gk-num" aria-hidden="true">{figure}</span>}
  </>);
  return (
    <li className="gk-result__row" data-tone={r.tone} {...(r.warn === undefined ? { 'aria-label': name } : {})}>
      {r.warn === undefined ? face : <WarnPress label={name} text={r.warn}>{face}</WarnPress>}
    </li>
  );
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
