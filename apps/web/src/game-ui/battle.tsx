import { Fragment, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { percent as formatPercent } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { V2_ART } from '../ui/assets.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph, LevelStars } from './icons.js';
import type { CssVars } from './style.js';
import { PartSlots, type PartSlotView } from './PartSlots.js';
import { useHaulCount } from './haulCount.js';

/**
 * THE BATTLE'S READOUTS (owner 2026-12-03, 7; the places players know from the genre). Small parts over a live field:
 * the rack of ships to drop, the score, the haul, and a word that says why a finger did nothing.
 */

/**
 * A kind of ship or battle capsule to drop, as a card in the deploy band (owner 2026-12-06, 75.png): its picture, the
 * count top right, the level bottom left in stars, a stripe under it in its colour. No name: the pick line says it. The chosen
 * one rises and wears corner brackets; a spent one greys out but can still be pressed to say so.
 */
export function TroopCard({ name, art, left, level, mark, levelLabel, accent, selected, pick = null, locked = false, onSelect, onDragStart, parts = [], dataId }: {
  name: string;
  art: string;
  left: number;
  level?: number;
  levelLabel?: string;
  /** The level as a figure, where it runs too high for stars (the Commander Ship's). */
  mark?: string;
  /** A capsule's own colour for the stripe and the chosen edge; a ship takes the side's. */
  accent?: string;
  selected: boolean;
  /** The corner reticle of a card whose ships can be chosen now: ready, or lit when it is the chosen one (v2base/troopPick.ts). */
  pick?: 'ready' | 'chosen' | null;
  /** Shut for now: greyed and not pressed (owner 2026-12-09 M8: the ship cards while the field is fought). */
  locked?: boolean;
  onSelect: () => void;
  /** Optional formation drag-and-drop initiation handler. */
  onDragStart?: (event: PointerEvent<HTMLButtonElement>) => void;
  /** The parts the type wears (owner 2026-12-15), each opening on its own press, even while the card is shut. */
  parts?: readonly PartSlotView[];
  /** Optional ship identifier for tutorial targeting (`data-ship-card`). */
  dataId?: string;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onSelect(); });
  const spoken = levelLabel ? `${name}, ${levelLabel}, ×${String(left)}` : `${name}, ×${String(left)}`;
  const style: CssVars = accent ? { '--stripe': accent } : {};
  const draggable = onDragStart !== undefined && !locked && left > 0;
  const card = (
    <button type="button" {...OWN_SOUND} className="gk-troop" style={style}
      {...(dataId !== undefined ? { 'data-ship-card': dataId } : {})}
      {...(draggable ? { 'data-draggable': 'true' } : {})}
      aria-pressed={selected} data-spent={left === 0} data-locked={locked} disabled={locked} aria-label={spoken}
      onPointerDown={(e) => { own.onPointerDown(); if (draggable) onDragStart(e); }} onClick={own.onClick}>
      <span className="gk-troop__face">
        <img className="gk-troop__art" src={art} alt="" draggable={false} />
        <span className="gk-troop__count gk-display gk-num" aria-hidden="true">×{left}</span>
        {level !== undefined && <span className="gk-troop__level" aria-hidden="true"><LevelStars level={level} /></span>}
        {mark !== undefined && <span className="gk-troop__level gk-troop__mark gk-display gk-num" aria-hidden="true">{mark}</span>}
        {pick && <span className="gk-troop__pick" data-pick={pick} aria-hidden="true" />}
      </span>
    </button>
  );
  if (parts.length === 0) return card;
  return <span className="gk-troop-slot">{card}<PartSlots slots={parts} size="sm" /></span>;
}

/**
 * The band the cards stand in: one dark strip across the bottom, groups of cards in one row with a thin divider
 * between two groups (ships, capsules, later the target flare). It scrolls sideways when they do not fit.
 */
export function DeployBand({ groups }: { groups: readonly ReactNode[] }) {
  const shown = groups.filter((g) => g !== null && g !== false && g !== undefined);
  return (
    <div className="gk-deckband">
      {shown.map((group, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="gk-deckband__divider" aria-hidden="true" />}
          {group}
        </Fragment>
      ))}
    </div>
  );
}

/** One line over the band: what the finger would drop, how many are left. Nothing when nothing is chosen. */
export function PickLine({ text }: { text: string | null }) {
  return text === null ? null : <p className="gk-pickline gk-display" aria-hidden="true">{text}</p>;
}

/** How long a battle's banner stands: stamped, read, gone (its star lands in the score as it goes). */
export const BANNER_MS = 1500;
/** Each star of a battle rings a step higher than the one before (AU-04): a tone, then two. */
export const starRate = (star: number): number => 2 ** ((star - 1) * 2 / 12);

/**
 * THE WORD OF A BIG MOMENT (owner 2026-12-22, UI-08): a plate drawn across the battle with what was just won, the field
 * or a star. A star is stamped over it, then flies into its place in `BattleScore`; with no score on screen it stays.
 */
export function BattleBanner({ banner }: { banner: { id: number; text: string; star?: number } | null }) {
  const star = useRef<HTMLImageElement>(null);
  const id = banner?.id ?? null;
  useLayoutEffect(() => {
    const from = star.current, to = document.querySelector(`.gk-score__star[data-slot="${String(banner?.star ?? 0)}"]`);
    if (!from || !to) return;
    const a = from.parentElement!.getBoundingClientRect(), b = to.getBoundingClientRect();
    from.style.setProperty('--fly-x', `${String(Math.round(b.left + b.width / 2 - a.left - a.width / 2))}px`);
    from.style.setProperty('--fly-y', `${String(Math.round(b.top + b.height / 2 - a.top - a.height / 2))}px`);
    from.dataset.flies = 'true';
  }, [id, banner?.star]);
  return (
    <div role="status" className="gk-warbanner-slot">
      {banner && (
        <div key={banner.id} className="gk-warbanner" data-star={banner.star}>
          {banner.star !== undefined && <span className="gk-warbanner__seat"><img ref={star} className="gk-warbanner__star" src={V2_ART.star} alt="" draggable={false} /></span>}
          <span className="gk-warbanner__plate"><b className="gk-display">{banner.text}</b></span>
        </div>
      )}
    </div>
  );
}

/** How far the battle is: the share destroyed, large, and its three stars; one just won waits for its banner's star to land. */
export function BattleScore({ percent, stars, label, caption }: { percent: number; stars: number; label: string; caption: string }) {
  const [landed, setLanded] = useState(stars);
  useEffect(() => {
    if (stars === landed) return;
    const timer = window.setTimeout(() => { setLanded(stars); }, stars > landed ? BANNER_MS : 0);
    return () => { window.clearTimeout(timer); };
  }, [stars, landed]);
  return (
    <div className="gk-score" role="img" aria-label={label}>
      <span className="gk-score__caption">{caption}</span>
      <span className="gk-score__percent gk-display gk-num">{formatPercent(percent / 100)}</span>
      <span className="gk-score__stars">
        {[0, 1, 2].map((i) => <img key={i} className="gk-score__star" data-slot={i + 1} data-earned={i < landed} src={i < landed ? V2_ART.star : V2_ART.starEmpty} alt="" draggable={false} />)}
      </span>
    </div>
  );
}

export interface HaulRow {
  art: string;
  label: string;
  value: string;
  /** A figure that rolls up to each new value instead of jumping, drawn with `format`; `value` is what is spoken. */
  amount?: number;
  format?: (n: number) => string;
  /** Before the battle: all of it the base has (drawn after the amount) and the share of that the rocket takes, 0–1. */
  of?: { text: string; share: number };
}

function HaulLine({ row }: { row: HaulRow }) {
  const counted = useHaulCount(row.amount ?? 0);
  const previous = useRef(row.amount);
  const [grew, setGrew] = useState(0);
  useEffect(() => {
    if (row.amount !== undefined && previous.current !== undefined && row.amount > previous.current) setGrew((g) => g + 1);
    previous.current = row.amount;
  }, [row.amount]);
  const rolling = row.amount !== undefined && row.format !== undefined;
  const share: CssVars = row.of ? { '--share': `${String(Math.round(row.of.share * 1000) / 10)}%` } : {};
  return (
    <li aria-label={`${row.label} ${row.value}`} data-capped={(row.of !== undefined && row.of.share < 1) || undefined}>
      <img key={grew} src={row.art} alt="" draggable={false} {...(grew > 0 ? { 'data-grew': grew } : {})} />
      <span className="gk-num gk-display" aria-hidden="true">{rolling ? row.format?.(counted) : row.value}</span>
      {row.of && <span className="gk-haul__of gk-num" aria-hidden="true">/{row.of.text}</span>}
      {row.of && <span className="gk-haul__fits" style={share} aria-hidden="true" />}
    </li>
  );
}

/** What can be taken, or has been: a picture and a figure on each line, straight on the field. */
/**
 * The haul beside its cargo rocket (owner 2026-12-17: "kaynak kapsülü = taşıyabileceğim ve yağmalayabileceğim kaynak").
 * The rocket is the raid's own model; it stands dark and lights up from its engines to its nose as it fills with what
 * was taken (`fill` 0–1), its cargo glowing gold behind the hull; `label` says how full.
 */
export function HaulList({ title, rows, cargo, row = false }: { title: string; rows: readonly HaulRow[]; cargo?: { fill: number; label: string }; /** One line on a plate: before the battle it must not stand over the fleet waiting there. */ row?: boolean }) {
  const fill = cargo ? Math.min(1, Math.max(0, cargo.fill)) : 0;
  const level: CssVars = { '--fill': `${String(Math.round(fill * 1000) / 10)}%` };
  return (
    <div className="gk-haul" data-cargo={cargo !== undefined || undefined} data-row={row || undefined}>
      {cargo && (
        <span className="gk-cargo" role="img" aria-label={cargo.label} style={level} {...(fill >= 1 ? { 'data-full': '' } : {})}>
          <img className="gk-cargo__hull" src={CARGO_ROCKET} alt="" draggable={false} />
          <img className="gk-cargo__lit" src={CARGO_ROCKET} alt="" draggable={false} />
          <span className="gk-cargo__load" />
        </span>
      )}
      <span className="gk-haul__title gk-display" aria-hidden="true">{title}</span>
      <ul aria-label={title}>
        {rows.map((r) => <HaulLine key={r.label} row={r} />)}
      </ul>
    </div>
  );
}

/** The raid's cargo rocket, photographed from its model (`tools/v2-cargo-rocket-icon.py`). */
const CARGO_ROCKET = '/assets/v2base/ui/cargo-rocket.webp';

export const FLOAT_WORD_MS = 1800;

let wordCount = 0;
/** A fresh `FloatWord` id: every word on one screen, whoever says it, gets its own. */
export const nextWordId = (): number => ++wordCount;

/**
 * Why a finger did nothing: a red word over the field for a moment. A new `id` says it again; an id that has gone or
 * been replaced never comes back, even when the screen falls back to an older word (owner 2026-12-17).
 */
export function FloatWord({ word }: { word: { id: number; text: string } | null }) {
  const [gone, setGone] = useState<ReadonlySet<number>>(() => new Set());
  const [last, setLast] = useState<number | null>(null);
  const id = word?.id ?? null;
  if (id !== last) {
    setLast(id);
    if (last !== null) setGone(new Set(gone).add(last));
  }
  useEffect(() => {
    if (id === null) return;
    const timer = window.setTimeout(() => { setGone((was) => new Set(was).add(id)); }, FLOAT_WORD_MS);
    return () => { window.clearTimeout(timer); };
  }, [id]);
  return (
    <div role="status" className="gk-floatword">
      {word && !gone.has(word.id) && <span key={word.id} className="gk-display">{word.text}</span>}
    </div>
  );
}

/**
 * THE BALANCE OF FORCE (owner 2026-12-05): one thin track under the clock, the middle fixed. Ours fills to the left, the
 * defence to the right, each as the share it still has of what it began with; a side under a quarter turns red.
 */
export function ForceBalance({ ours, theirs, label }: { ours: number; theirs: number; label: string }) {
  const half = (n: number): number => Math.round(Math.min(1, Math.max(0, n)) * 500) / 10;
  return (
    <span className="gk-force" role="img" aria-label={label}>
      <Glyph id="rocket" />
      <span className="gk-force__track">
        <span className="gk-force__side" data-side="ours" style={{ width: `${String(half(ours))}%` }} {...(ours < 0.25 ? { 'data-low': '' } : {})} />
        <span className="gk-force__side" data-side="theirs" style={{ width: `${String(half(theirs))}%` }} {...(theirs < 0.25 ? { 'data-low': '' } : {})} />
        <span className="gk-force__mid" />
      </span>
      <Glyph id="target" />
    </span>
  );
}
