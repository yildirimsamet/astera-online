import type { ReactNode } from 'react';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph, type GlyphId } from './icons.js';
import { Dot, LockBadge } from './readouts.js';

/**
 * THE MENU'S ONE KIND OF THING (G1-f2, 2026-11-14): every place the commander's menu opens is a
 * tile — a cut plate with the place's own picture behind it, its mark on a coin, its name. News
 * behind it is a red count; a word of warning a chip; a wide tile says its state in a line. The
 * reader hears the name and what is behind it (`hint`), which the picture says to the eye.
 */
export type TileTone = 'steel' | 'premium' | 'self' | 'warn';

export function MenuTile({ tile, glyph, label, hint, art, artAt, news, badge, status, tone = 'steel', wide = false, onPress }: {
  /** Which place: `data-tile`, for a lesson, a test or focus coming back to it. */
  tile: string;
  glyph: GlyphId;
  label: string;
  /** What is behind it, for a reader. */
  hint: string;
  /** The place's picture, and where in it to look. */
  art?: string;
  artAt?: string;
  /** News behind it: the red count, and its words for a reader. Nothing at zero. */
  news?: { count: number; said: string };
  /** A word of warning on the tile ("Wallet empty"). */
  badge?: string;
  /** A wide tile's line: where the place stands. It stands in for the hint. */
  status?: string;
  tone?: TileTone;
  /** Across the row: a call to act, or a place that says its state. */
  wide?: boolean;
  onPress: () => void;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPress(); });
  const fresh = news !== undefined && news.count > 0 ? news : null;
  const name = [label, status ?? hint, fresh?.said, badge].filter((part): part is string => part !== undefined).join('. ');
  return (
    <button
      type="button"
      {...OWN_SOUND}
      aria-label={name}
      className="gk-mtile gk-cut"
      data-tile={tile}
      data-tone={tone}
      {...(wide ? { 'data-wide': '' } : {})}
      onPointerDown={own.onPointerDown}
      onClick={own.onClick}
    >
      {art !== undefined && <img className="gk-mtile__art" src={art} alt="" draggable={false} style={artAt === undefined ? undefined : { objectPosition: artAt }} />}
      <span className="gk-mtile__coin" aria-hidden="true"><Glyph id={glyph} /></span>
      <span className="gk-mtile__text">
        <span className="gk-mtile__label">{label}</span>
        {status !== undefined && <span className="gk-mtile__status">{status}</span>}
      </span>
      {fresh !== null && <span className="gk-mtile__news" aria-hidden="true"><Dot count={fresh.count} /></span>}
      {fresh !== null && <span className="sr-only">{fresh.said}</span>}
      {badge !== undefined && <span className="gk-mtile__chip">{badge}</span>}
    </button>
  );
}

/** Tiles two by two; an odd last one goes across the row rather than leave half of it empty. */
export function TileGrid({ label, children }: { label?: string; children: ReactNode }) {
  return <div role="group" className="gk-tiles" {...(label === undefined ? {} : { 'aria-label': label })}>{children}</div>;
}

/**
 * A THING TO BUY ON THE BASE (v2 step 4.4c; redrawn 2026-12-16, owner: "eski, basit, çirkin"). A cut card in the ship
 * cards' language: a bay where the thing stands as its 3D model (its shelf's colour on the bay's floor line), how many
 * stand of how many, its name, the two or three figures it is chosen by, and a foot with its price and time. The card
 * says its state at a glance (`data-state`): ready, locked (a dark outline and the reason where the price goes), or
 * done (every one the Command Center allows already stands). Only a ready card acts; the reason is in its name for a
 * reader, and the information press opens either way.
 */
/** A figure on a card: what it is, how much, and what the level on sale adds. `short`: its name in a word, drawn after it. */
export interface TileFact { glyph?: GlyphId; art?: string; label: string; short?: string; value: string; gain?: string }

/** The shelf a card is sold on: the colour of its bay's floor line. */
export type ShopFamily = 'resource' | 'defense' | 'army' | 'trap' | 'gem';

export function ShopTile({ tile, art, name, count, cost, costLabel, facts = [], info, locked = null, dim = null, done = false, owned = false, unlock, family, scene = false, onPress }: {
  tile: string;
  art: string;
  name: string;
  /** "1/2": how many stand of how many the Command Center allows. */
  count?: string;
  cost: ReactNode;
  /** The price in words, spoken after the name and figures (a drawn price is not read aloud). */
  costLabel?: string;
  /** The two or three figures it is chosen by. */
  facts?: readonly TileFact[];
  /** Opens all there is to know about it, locked or not. */
  info?: { label: string; onPress: () => void };
  /** Why it cannot be bought now. */
  locked?: string | null;
  /** Not now, for a reason told once elsewhere on the page: dimmed, its price still read, the reason spoken; the press still acts. */
  dim?: string | null;
  /** With `locked`: the reason is that every one allowed already stands, not a lock. */
  done?: boolean;
  /** With `locked`: one already stands, so its model shows (dimmed) rather than a dark outline. */
  owned?: boolean;
  /** With `locked`: the reason drawn small, the building that opens it and its level ("🔒 [Command Center] 2"). */
  unlock?: { art: string; level: number };
  family?: ShopFamily;
  /** A painted scene rather than a model: the picture fills its bay (the gem store's packs). */
  scene?: boolean;
  onPress: () => void;
}) {
  const own = useOwnPress(() => {
    if (locked !== null) return;
    playSound('tap');
    haptic('tap');
    onPress();
  });
  const state = locked === null ? (dim === null ? 'ready' : 'full') : done ? 'done' : owned ? 'full' : 'locked';
  const spoken = facts.map((f) => [f.label, f.value, ...(f.gain === undefined ? [] : [f.gain])].join(' '));
  return (
    <div className="gk-bshop" data-tile={tile} data-state={state} {...(family === undefined ? {} : { 'data-family': family })} {...(scene ? { 'data-scene': '' } : {})} {...(locked === null ? {} : { 'data-locked': '' })}>
      <button
        type="button"
        {...OWN_SOUND}
        aria-label={[name, ...(count === undefined ? [] : [count]), ...spoken, ...(locked === null ? (costLabel === undefined ? [] : [costLabel]) : [locked]), ...(locked !== null || dim === null ? [] : [dim])].join('. ')}
        aria-disabled={locked !== null}
        className="gk-bshop__go"
        onPointerDown={own.onPointerDown}
        onClick={own.onClick}
      >
        <span className="gk-bshop__bay">
          <img className="gk-bshop__art" src={art} alt="" draggable={false} />
          {count !== undefined && <span className="gk-bshop__count gk-num gk-outlined">{count}</span>}
        </span>
        <span className="gk-bshop__name">{name}</span>
        {facts.length > 0 && (
          <span className="gk-bshop__facts" data-facts="">
            {facts.map((f) => (
              <span key={f.label} className="gk-bshop__fact gk-num">
                {f.art !== undefined ? <img src={f.art} alt="" draggable={false} /> : f.glyph && <Glyph id={f.glyph} />}
                {f.value}
                {f.short !== undefined && <span className="gk-bshop__factname">{f.short}</span>}
                {f.gain !== undefined && <span className="gk-bshop__gain">{f.gain}</span>}
              </span>
            ))}
          </span>
        )}
        <span className="gk-bshop__foot">
          {locked === null ? cost
            : done ? <span className="gk-bshop__done"><Glyph id="check" />{locked}</span>
            : unlock ? <span className="gk-bshop__unlock gk-num" title={locked}><Glyph id="lock" /><img src={unlock.art} alt="" draggable={false} />{unlock.level}</span>
            : <LockBadge reason={locked} />}
        </span>
      </button>
      {info && <button type="button" className="gk-bshop__info" aria-label={info.label} onClick={() => { playSound('tap'); haptic('tap'); info.onPress(); }}><Glyph id="help" /></button>}
    </div>
  );
}
