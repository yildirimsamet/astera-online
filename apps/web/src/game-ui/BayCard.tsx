import type { CSSProperties, ReactNode } from 'react';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';

export interface BayCardProps {
  art: string;
  /** The colour its bay is lit in: a kit token (`var(--gk-gem)`). */
  look: string;
  title: ReactNode;
  /** Under the name: what it pays, how far it is. */
  children?: ReactNode;
  /** The strip along its foot: what a press does, or where the card stands. */
  foot: ReactNode;
  /** `take`: something to pick up. `watch`: an ad to play. `taken`: over. */
  tone?: 'plain' | 'take' | 'watch' | 'taken';
  /** Thirds and halves of a row stand their picture over the words; a wide card stands it beside them. */
  size?: 'third' | 'half' | 'wide';
  /** The whole press as a reader hears it; needed with `onPress`. */
  spoken?: string;
  /** Leave it out where there is nothing to do: the card is then a plate, not a button. */
  onPress?: (() => void) | undefined;
  /** The press is under way. */
  pending?: boolean;
  /** It cannot be pressed yet. */
  resting?: boolean;
}

/**
 * A PICTURE CARD IN A LIT BAY (owner 2026-12-31: the rewards page in the shop's own quality): the shop's plate — steel lit in
 * one colour, two corners cut, the thing itself standing out of it — for anything a page offers. The whole card is the press.
 */
export function BayCard({ art, look, title, children, foot, tone = 'plain', size = 'third', spoken, onPress, pending = false, resting = false }: BayCardProps) {
  const own = useOwnPress(() => { if (pending || resting) return; playSound('tap'); haptic(tone === 'take' ? 'commit' : 'tap'); onPress?.(); });
  const inside = (
    <>
      <span className="gk-baycard__stand"><img src={art} alt="" draggable={false} /></span>
      <span className="gk-baycard__words">
        <span className="gk-baycard__name gk-display">{title}</span>
        {children}
      </span>
      <span className="gk-baycard__foot">{foot}</span>
    </>
  );
  const tint = { '--look': look } as CSSProperties;
  if (!onPress) return <div className="gk-baycard" data-size={size} data-tone={tone} style={tint}>{inside}</div>;
  return (
    <button type="button" {...OWN_SOUND} className="gk-baycard" data-size={size} data-tone={tone} style={tint} aria-label={spoken} disabled={resting}
      {...(pending ? { 'aria-busy': true } : {})} onPointerDown={own.onPointerDown} onClick={own.onClick}>{inside}</button>
  );
}
