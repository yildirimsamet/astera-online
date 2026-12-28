import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { Glyph, LevelStars } from './icons.js';
import type { CssVars } from './style.js';

/**
 * A SHIP'S PART SLOTS (owner 2026-12-15: "attachment sistemi gibi"): a row of sockets under a ship card, as equipment
 * slots read in other games. A worn part shows its picture and level and opens on its own press; an open slot shows the
 * part mark (pressable where parts can be fitted; a plus read as "one more ship", visual audit 2026-12-22 G-06); a slot
 * the workshop has yet to open shows a lock and is not pressed.
 */
export type PartSlotView =
  | { kind: 'part'; art: string; level: number; label: string; tint?: string; /** Its name, for the one slot of a wide strip. */ text?: string; onPress: () => void }
  | { kind: 'empty'; label: string; /** What a press does ("Fit part"), said while it is the only slot. */ text?: string; onPress?: () => void }
  | { kind: 'locked'; label: string };

const tintOf = (tint: string | undefined): CssVars => (tint ? { '--tint': tint } : {});

/** `md` under a ship card, `sm` in battle, `lg` the workshop's strip, where the only slot has room for its part's name. */
export function PartSlots({ slots, size = 'md', chosen }: { slots: readonly PartSlotView[]; size?: 'md' | 'sm' | 'lg'; /** The slot a part goes into, marked where there are several. */ chosen?: number }) {
  const alone = slots.length === 1 && size !== 'sm';
  const press = (on: () => void) => () => { playSound('tap'); haptic('tap'); on(); };
  return (
    <span className="gk-parts" data-size={size}>
      {slots.map((s, i) => {
        const mark = i === chosen && slots.length > 1 ? { 'data-chosen': '' } : {};
        if (s.kind === 'locked') {
          return <span key={i} className="gk-parts__slot" data-kind="locked" role="img" aria-label={s.label}><Glyph id="lock" /></span>;
        }
        if (s.kind === 'empty') {
          return s.onPress
            ? <button key={i} type="button" className="gk-parts__slot" data-kind="empty" data-mark="part" {...mark} aria-label={s.label} onClick={press(s.onPress)}><Glyph id="module" />{alone && s.text !== undefined && <span className="gk-parts__text">{s.text}</span>}</button>
            : <span key={i} className="gk-parts__slot" data-kind="empty" role="img" aria-label={s.label}>{alone && <span className="gk-parts__text">{s.label}</span>}</span>;
        }
        return (
          <button key={i} type="button" className="gk-parts__slot" data-kind="part" {...mark} aria-label={s.label} onClick={press(s.onPress)}
            style={tintOf(s.tint)}>
            <img src={s.art} alt="" draggable={false} />
            {alone && size === 'lg' && s.text !== undefined
              ? <><span className="gk-parts__text">{s.text}</span><LevelStars level={s.level} /></>
              : <span className="gk-parts__level gk-num gk-outlined" aria-hidden="true">{s.level}</span>}
          </button>
        );
      })}
    </span>
  );
}
