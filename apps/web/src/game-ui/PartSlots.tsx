import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { Glyph } from './icons.js';
import type { CssVars } from './style.js';

/**
 * A SHIP'S PART SLOTS (owner 2026-12-15: "attachment sistemi gibi"): a row of sockets under a ship card, as equipment
 * slots read in other games. A worn part shows its picture and level and opens on its own press; an open slot shows the
 * part mark (pressable where parts can be fitted; a plus read as "one more ship", visual audit 2026-12-22 G-06); a slot
 * the workshop has yet to open shows a lock and is not pressed.
 */
export type PartSlotView =
  | { kind: 'part'; art: string; level: number; label: string; tint?: string; onPress: () => void }
  | { kind: 'empty'; label: string; onPress?: () => void }
  | { kind: 'locked'; label: string };

const tintOf = (tint: string | undefined): CssVars => (tint ? { '--tint': tint } : {});

export function PartSlots({ slots, size = 'md' }: { slots: readonly PartSlotView[]; size?: 'md' | 'sm' }) {
  const press = (on: () => void) => () => { playSound('tap'); haptic('tap'); on(); };
  return (
    <span className="gk-parts" data-size={size}>
      {slots.map((s, i) => {
        if (s.kind === 'locked') {
          return <span key={i} className="gk-parts__slot" data-kind="locked" role="img" aria-label={s.label}><Glyph id="lock" /></span>;
        }
        if (s.kind === 'empty') {
          return s.onPress
            ? <button key={i} type="button" className="gk-parts__slot" data-kind="empty" data-mark="part" aria-label={s.label} onClick={press(s.onPress)}><Glyph id="module" /></button>
            : <span key={i} className="gk-parts__slot" data-kind="empty" role="img" aria-label={s.label} />;
        }
        return (
          <button key={i} type="button" className="gk-parts__slot" data-kind="part" aria-label={s.label} onClick={press(s.onPress)}
            style={tintOf(s.tint)}>
            <img src={s.art} alt="" draggable={false} />
            <span className="gk-parts__level gk-num gk-outlined" aria-hidden="true">{s.level}</span>
          </button>
        );
      })}
    </span>
  );
}
