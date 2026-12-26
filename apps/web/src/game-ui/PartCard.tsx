import type { ReactNode } from 'react';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph, LevelStars } from './icons.js';
import { PartSlots, type PartSlotView } from './PartSlots.js';
import type { ShipCardStat } from './ShipCard.js';
import type { CssVars } from './style.js';

/**
 * THE WORKSHOP'S PARTS (owner 2026-12-27). An owned part stands lit in its own colour with its stars; one not made yet is the
 * dark outline a locked ship is, and says so in words. `PartCard` buys and raises one, `FitCard` is a ship to fit, `PartRow` a
 * part in the fitting window with its one key.
 */
const tintOf = (tint: string | undefined): CssVars => (tint ? { '--tint': tint } : {});

export type PartCardFooter =
  | { kind: 'price'; verb: string; art: string; amount: string; short: boolean }
  | { kind: 'running'; text: string } | { kind: 'note'; text: string } | { kind: 'locked'; text: string };

export interface PartCardProps {
  part: string; art: string; name: string; tint?: string;
  /** 0: not made yet. */
  level: number; maxLevel: number; levelLabel: string;
  /** What it does now, or would at its first level. */
  effect: string;
  /** The effect's figure at the next level. */
  gain?: string;
  /** What a part not made yet says in place of its stars. */
  missing: string;
  footer: PartCardFooter;
  time?: string;
  info: { label: string; onPress: () => void };
  onPress: () => void;
}

export function PartCard({ part, art, name, tint, level, maxLevel, levelLabel, effect, gain, missing, footer, time, info, onPress }: PartCardProps) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPress(); });
  const owned = level > 0;
  const taking = footer.kind === 'price' ? time : undefined;
  const spoken = [name, owned ? levelLabel : missing, effect, ...(gain === undefined ? [] : [gain]), footer.kind === 'price' ? `${footer.verb} ${footer.amount}` : footer.text, ...(taking === undefined ? [] : [taking])];
  return (
    <div className="gk-part" data-part={part} data-foot={footer.kind} {...(owned ? { 'data-owned': '' } : {})} style={tintOf(tint)}>
      <button type="button" {...OWN_SOUND} className="gk-part__go" aria-label={spoken.join('. ')} onPointerDown={own.onPointerDown} onClick={own.onClick}>
        <span className="gk-part__bay">
          <img src={art} alt="" draggable={false} />
          {owned ? <LevelStars level={level} max={maxLevel} /> : <span className="gk-part__missing gk-outlined">{missing}</span>}
          {taking !== undefined && <span className="gk-part__time gk-num gk-outlined"><Glyph id="clock" />{taking}</span>}
        </span>
        <span className="gk-part__name">{name}</span>
        <span className="gk-part__effect">{effect}{gain !== undefined && <span className="gk-part__gain gk-num" data-gain=""><Glyph id="next" />{gain}</span>}</span>
        <span className="gk-part__foot">
          {footer.kind === 'price' ? (
            <>
              <span className="gk-part__verb">{footer.verb}</span>
              <span className="gk-part__price gk-num" data-price="" {...(footer.short ? { 'data-short': '' } : {})}><img src={footer.art} alt="" draggable={false} />{footer.amount}</span>
            </>
          ) : (
            <span className="gk-part__note gk-num">{footer.kind !== 'note' && <Glyph id={footer.kind === 'locked' ? 'lock' : 'clock'} />}{footer.text}</span>
          )}
        </span>
      </button>
      <button type="button" className="gk-shipcard__info" aria-label={info.label} onClick={() => { playSound('tap'); haptic('tap'); info.onPress(); }}><Glyph id="help" /></button>
    </div>
  );
}

/** A ship type to fit: the ship, how many stand ready, and its slots under it. The whole card opens the fitting. */
export function FitCard({ ship, art, name, count, label, slots, onPress }: {
  ship: string; art: string; name: string; count: number;
  /** What a press on the ship does, for a reader. */
  label: string;
  slots: readonly PartSlotView[];
  onPress: () => void;
}) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPress(); });
  return (
    <div className="gk-fit" data-fit={ship} {...(slots.some((s) => s.kind === 'part') ? { 'data-worn': '' } : {})}>
      <button type="button" {...OWN_SOUND} className="gk-fit__go" aria-label={label} onPointerDown={own.onPointerDown} onClick={own.onClick}>
        <img src={art} alt="" draggable={false} />
        {count > 0 && <span className="gk-fit__count gk-num gk-outlined">×{count}</span>}
        <span className="gk-fit__name gk-outlined">{name}</span>
      </button>
      <PartSlots size="lg" slots={slots} />
    </div>
  );
}

/** The ship being fitted, at the head of its window: its picture, the figures its parts raise, and the slots under it. */
export function FitStage({ art, stats, slots, chosen }: { art: string; stats: readonly ShipCardStat[]; slots: readonly PartSlotView[]; chosen: number }) {
  return (
    <div className="gk-fitstage">
      <span className="gk-fitstage__bay"><img src={art} alt="" draggable={false} /></span>
      <span className="gk-fitstage__stats">
        {stats.map((s) => (
          <span key={s.label} className="gk-shipcard__stat gk-num" data-stat={s.glyph} {...(s.lit === true ? { 'data-lit': '' } : {})}>
            <Glyph id={s.glyph} /><span key={s.value} className="gk-fitstage__value">{s.value}</span><span className="gk-fitstage__label">{s.label}</span>
          </span>
        ))}
      </span>
      <PartSlots size="lg" slots={slots} chosen={chosen} />
    </div>
  );
}

/** A part in the fitting window: what it is, what it does, and its one key. Without an `action` it cannot be worn yet. */
export function PartRow({ part, art, name, tint, level, maxLevel, levelLabel, effect, worn, missing, info, action }: {
  part: string; art: string; name: string; tint?: string;
  level: number; maxLevel: number; levelLabel: string;
  effect: string;
  /** Said on the part this ship wears. */
  worn?: string;
  /** Said on a part not made yet: where it is made. */
  missing?: string;
  /** Its information, opened from its picture. */
  info?: { label: string; onPress: () => void };
  action?: ReactNode;
}) {
  return (
    <div className="gk-partrow" data-part={part} {...(worn === undefined ? {} : { 'data-worn': '' })} {...(missing === undefined ? {} : { 'data-missing': '' })} style={tintOf(tint)}>
      {info
        ? <button type="button" className="gk-partrow__face" aria-label={info.label} onClick={() => { playSound('tap'); haptic('tap'); info.onPress(); }}><img src={art} alt="" draggable={false} /><span className="gk-partrow__ask"><Glyph id="help" /></span></button>
        : <span className="gk-partrow__face"><img src={art} alt="" draggable={false} /></span>}
      <span className="gk-partrow__text">
        <span className="gk-partrow__name">{name}</span>
        {missing === undefined && <span className="gk-partrow__state" role="img" aria-label={levelLabel}><LevelStars level={level} max={maxLevel} /></span>}
        <span className="gk-partrow__effect">{effect}</span>
        {worn !== undefined && <span className="gk-partrow__worn"><Glyph id="check" />{worn}</span>}
        {missing !== undefined && <span className="gk-partrow__missing"><Glyph id="lock" />{missing}</span>}
      </span>
      {action}
    </div>
  );
}
