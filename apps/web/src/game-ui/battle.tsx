import { useEffect, useState } from 'react';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { V2_ART } from '../ui/assets.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph } from './icons.js';

/**
 * THE BATTLE'S READOUTS (owner 2026-12-03, 7; the places players know from the genre). Small parts over a live field:
 * the rack of ships to drop, the score, the haul, and a word that says why a finger did nothing.
 */

/** A kind of ship or battle capsule to drop: its picture, how many are left. The chosen one stands up out of the rack. */
export function TroopCard({ name, art, left, level, levelLabel, round = false, accent, selected, onSelect }: {
  name: string;
  art: string;
  left: number;
  level?: number;
  levelLabel?: string;
  round?: boolean;
  accent?: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onSelect(); });
  const spoken = levelLabel ? `${name}, ${levelLabel}, ×${String(left)}` : `${name}, ×${String(left)}`;
  return (
    <button type="button" {...OWN_SOUND} className={round ? 'gk-troop gk-troop--round' : 'gk-troop'}
      style={accent ? { borderColor: accent } : undefined}
      aria-pressed={selected} data-spent={left === 0} aria-label={spoken}
      onPointerDown={own.onPointerDown} onClick={own.onClick}>
      <span className="gk-troop__count gk-display gk-num" aria-hidden="true">×{left}</span>
      <img className="gk-troop__art" src={art} alt="" draggable={false} />
      {level !== undefined && <span className="gk-troop__level gk-num" aria-hidden="true">{level}</span>}
      <span className="gk-troop__name" aria-hidden="true">{name}</span>
    </button>
  );
}

/** How far the battle is: the share destroyed, large, and its three stars. */
export function BattleScore({ percent, stars, label, caption }: { percent: number; stars: number; label: string; caption: string }) {
  return (
    <div className="gk-score" role="img" aria-label={label}>
      <span className="gk-score__caption">{caption}</span>
      <span className="gk-score__percent gk-display gk-num">{percent}%</span>
      <span className="gk-score__stars">
        {[0, 1, 2].map((i) => <img key={i} className="gk-score__star" data-earned={i < stars} src={i < stars ? V2_ART.star : V2_ART.starEmpty} alt="" draggable={false} />)}
      </span>
    </div>
  );
}

export interface HaulRow { art: string; label: string; value: string }

/** What can be taken, or has been: a picture and a figure on each line, straight on the field. */
export function HaulList({ title, rows }: { title: string; rows: readonly HaulRow[] }) {
  return (
    <div className="gk-haul">
      <span className="gk-haul__title gk-display" aria-hidden="true">{title}</span>
      <ul aria-label={title}>
        {rows.map((r) => (
          <li key={r.label} aria-label={`${r.label} ${r.value}`}>
            <img src={r.art} alt="" draggable={false} />
            <span className="gk-num gk-display" aria-hidden="true">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const FLOAT_WORD_MS = 1800;

/** Why a finger did nothing: a red word over the field for a moment. A new `id` says it again. */
export function FloatWord({ word }: { word: { id: number; text: string } | null }) {
  const [gone, setGone] = useState<number | null>(null);
  const id = word?.id ?? null;
  useEffect(() => {
    if (id === null) return;
    const timer = window.setTimeout(() => { setGone(id); }, FLOAT_WORD_MS);
    return () => { window.clearTimeout(timer); };
  }, [id]);
  return (
    <div role="status" className="gk-floatword">
      {word && gone !== word.id && <span key={word.id} className="gk-display">{word.text}</span>}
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
