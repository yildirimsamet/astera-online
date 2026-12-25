import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph, LevelStars } from './icons.js';
import { PartSlots, type PartSlotView } from './PartSlots.js';
import type { ShipCardFamily } from './ShipCard.js';
import { useRepeatPress } from './useRepeatPress.js';

export interface ShipPickProps {
  ship: string;
  name: string;
  role: { label: string; family: ShipCardFamily };
  art: string;
  level: number;
  maxLevel: number;
  levelLabel: string;
  /** What one of it takes of the room. */
  room: { value: number; label: string };
  parts?: readonly PartSlotView[];
  info: { label: string; onPress: () => void };
  chosen: number;
  /** How many more of it still fit; at none a plus is refused, out loud. */
  fits: number;
  onChange: (chosen: number) => void;
  onRefused: () => void;
}

/**
 * A SHIP TO TAKE INTO A SHARED ROOM (the weekly challenge's fleet on loan): the ship card's face, small, with fewer and more
 * under it. Three stand in a row at 350 px, so the whole choice is read at once. A held key repeats.
 */
export function ShipPick({ ship, name, role, art, level, maxLevel, levelLabel, room, parts = [], info, chosen, fits, onChange, onRefused }: ShipPickProps) {
  const { t } = useTranslation();
  const countId = useId();
  // A held key repeats faster than a frame may draw: each step counts from the last one sent.
  const latest = useRef(chosen);
  latest.current = chosen;
  const most = chosen + fits;
  const change = (next: number): void => {
    const clamped = Math.min(most, Math.max(0, next));
    if (clamped === latest.current) return;
    playSound('tick');
    haptic(clamped === most ? 'thunk' : 'tap');
    latest.current = clamped;
    onChange(clamped);
  };
  const more = useRepeatPress((n) => { change(latest.current + n); }, fits > 0, most);
  const fewer = useRepeatPress((n) => { change(latest.current - n); }, chosen > 0, most);
  const refused = useOwnPress(() => { playSound('refuse'); haptic('warn'); onRefused(); });
  return (
    <div className="gk-shipcard gk-shippick" role="group" aria-label={`${name}, ${levelLabel}, ${room.label}`} data-ship={ship} data-family={role.family} {...(chosen > 0 ? { 'data-state': 'ready' } : {})} {...OWN_SOUND}>
      <div className="gk-shipcard__go">
        <span className="gk-shipcard__bay">
          <img className="gk-shipcard__art" src={art} alt="" draggable={false} />
          <span className="gk-shipcard__level"><LevelStars level={level} max={maxLevel} /></span>
          <span className="gk-shippick__room gk-num gk-outlined" aria-hidden="true"><Glyph id="bay" />{room.value}</span>
          {parts.length > 0 && <span className="gk-shippick__parts"><PartSlots size="sm" slots={parts} /></span>}
        </span>
        <span className="gk-shipcard__name">{name}</span>
        <span className="gk-shipcard__role">{role.label}</span>
        <span className="gk-shippick__steps">
          <button type="button" className="gk-round gk-round--small" aria-label={t('launch.fewer', { name })} aria-describedby={countId} disabled={chosen === 0} {...fewer}>
            <span className="gk-round__face"><Glyph id="minus" /></span>
          </button>
          <span id={countId} className="gk-shippick__count gk-display gk-num">{chosen}</span>
          <button type="button" className="gk-round gk-round--small" aria-label={t('launch.more', { name })} aria-describedby={countId} {...(fits > 0 ? more : { 'aria-disabled': true, ...refused })}>
            <span className="gk-round__face"><Glyph id="plus" /></span>
          </button>
        </span>
      </div>
      <button type="button" className="gk-shipcard__info" aria-label={info.label} onClick={() => { playSound('tap'); haptic('tap'); info.onPress(); }}>
        <Glyph id="help" />
      </button>
    </div>
  );
}
