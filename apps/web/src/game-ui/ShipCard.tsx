import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph, LevelStars, type GlyphId } from './icons.js';
import { PartSlots, type PartSlotView } from './PartSlots.js';

/**
 * THE SHIP CARD (owner 2026-12-05, Army page): a ship's picture in a bright bay, its name, what it is for, the figures it
 * fights with and one footer (the price, what locks it, the time it is running, or a note). The card is one button; its
 * `?` key is a button of its own beside it. Where `PortraitTile` is a wall of pictures, this is a card that helps choose.
 */
export type ShipCardState = 'ready' | 'short' | 'full' | 'locked';
export type ShipCardFamily = 'offence' | 'support' | 'control' | 'mobility' | 'armour';
export interface ShipCardStat { glyph: GlyphId; value: string; label: string; /** What the next level adds, "+12". */ gain?: string; /** The value is what a level adds (the Lab), lit green. */ lit?: boolean }
export type ShipCardFooter =
  /** One price a resource, at most three (owner 2026-12-27), and the hangar room it asks for. */
  | { kind: 'price'; prices: readonly { art: string; amount: string; short: boolean }[]; room?: { value: string; label: string } }
  | { kind: 'locked'; text: string } | { kind: 'running'; text: string }
  /** `spoken`: the whole reason where the card has room for two words; `room`: the hangar room it asks for. */
  | { kind: 'note'; text: string; spoken?: string; room?: { value: string; label: string } };

export interface ShipCardProps {
  ship: string; art: string; name: string;
  role: { label: string; family: ShipCardFamily };
  overWalls: boolean; overWallsLabel: string;
  /** The game's wall picture for the over-walls badge (the kit does not know where it lives). */
  overWallsArt?: string;
  level?: number; levelLabel?: string; count?: number;
  /** The ship's most level: the stars it can reach (owner 2026-12-09 M5). */
  maxLevel?: number;
  /** At most three. */
  stats: readonly ShipCardStat[];
  footer: ShipCardFooter;
  /** How long it takes, on the picture: beside the price it ran into it at 350 px (owner 2026-12-22, D10-3). */
  time?: { value: string; label: string };
  state: ShipCardState;
  /** What opens a locked ship, on the line where its neighbours keep their slots: the card holds their two lines, so a row reads level (owner 2026-12-27). */
  lock?: string;
  /** Why it cannot be pressed into work now, where the page already says so once: spoken, not drawn (the `full` state dims it). */
  wait?: string;
  info: { label: string; onPress: () => void };
  onPress: () => void;
  /** The ship type's part slots under the card (owner 2026-12-15); none without a workshop. */
  parts?: readonly PartSlotView[];
}

const footerText = (f: ShipCardFooter): string => (f.kind === 'price' ? `${f.prices.map((p) => p.amount).join(' + ')}${f.room ? `. ${f.room.label}` : ''}` : f.kind === 'note' ? `${f.spoken ?? f.text}${f.room ? `. ${f.room.label}` : ''}` : f.text);

export function ShipCard({ ship, art, name, role, overWalls, overWallsLabel, overWallsArt, level, maxLevel, levelLabel, count = 0, stats, footer, time, state, lock, wait, info, onPress, parts = [] }: ShipCardProps) {
  const own = useOwnPress(() => {
    playSound('tap');
    haptic('tap');
    onPress();
  });
  const locked = state === 'locked';
  const spoken = [name, role.label, ...(overWalls ? [overWallsLabel] : []), ...stats.map((s) => `${s.label} ${s.value}${s.gain === undefined ? '' : ` ${s.gain}`}`), ...(time === undefined || locked ? [] : [`${time.label} ${time.value}`]), footerText(footer), ...(lock === undefined ? [] : [lock]), ...(wait === undefined ? [] : [wait])];
  return (
    <div className="gk-shipcard" data-state={state} data-family={role.family} data-ship={ship} {...(parts.length > 0 ? { 'data-parts': '' } : {})}>
      <button type="button" {...OWN_SOUND} className="gk-shipcard__go" aria-label={spoken.join('. ')} onPointerDown={own.onPointerDown} onClick={own.onClick}>
        <span className="gk-shipcard__bay">
          <img className="gk-shipcard__art" src={art} alt="" draggable={false} />
          {!locked && level !== undefined && <span className="gk-shipcard__level" role="img" aria-label={levelLabel}><LevelStars level={level} {...(maxLevel === undefined ? {} : { max: maxLevel })} /></span>}
          {!locked && count > 0 && <span className="gk-shipcard__count gk-num gk-outlined">×{count}</span>}
          {overWalls && <span className="gk-shipcard__walls" role="img" aria-label={overWallsLabel}>{overWallsArt !== undefined && <img src={overWallsArt} alt="" draggable={false} />}<Glyph id="up" /></span>}
          {!locked && time !== undefined && <span className="gk-shipcard__time gk-num gk-outlined" title={time.label}><Glyph id="clock" />{time.value}</span>}
        </span>
        <span className="gk-shipcard__name">{name}</span>
        <span className="gk-shipcard__role">{role.label}</span>
        <span className="gk-shipcard__stats">
          {stats.map((s) => (
            <span key={s.glyph + s.label} className="gk-shipcard__stat gk-num" data-stat={s.glyph} title={s.label} {...(s.lit === true ? { 'data-lit': '' } : {})}>
              <Glyph id={s.glyph} />{s.value}{s.gain !== undefined && <span className="gk-shipcard__gain">{s.gain}</span>}
            </span>
          ))}
        </span>
        <span className="gk-shipcard__foot" data-kind={footer.kind} {...(footer.kind === 'price' ? { 'data-prices': footer.prices.length } : {})}>
          {footer.kind === 'price' && (
            <>
              {footer.prices.map((p) => (
                <span key={p.art} className="gk-shipcard__price gk-num" data-price="" {...(p.short ? { 'data-short': '' } : {})}><img src={p.art} alt="" draggable={false} />{p.amount}</span>
              ))}
              {footer.room && <span className="gk-shipcard__room gk-num" title={footer.room.label}><Glyph id="bay" />{footer.room.value}</span>}
            </>
          )}
          {footer.kind === 'locked' && <span className="gk-shipcard__note"><Glyph id="lock" /><span className="gk-shipcard__notetext">{footer.text}</span></span>}
          {footer.kind === 'running' && <span className="gk-shipcard__note gk-num"><Glyph id="clock" /><span className="gk-shipcard__notetext">{footer.text}</span></span>}
          {footer.kind === 'note' && <span className="gk-shipcard__note"><span className="gk-shipcard__notetext">{footer.text}</span></span>}
          {footer.kind === 'note' && footer.room && <span className="gk-shipcard__room gk-num" title={footer.room.label}><Glyph id="bay" />{footer.room.value}</span>}
        </span>
        {lock !== undefined && <span className="gk-shipcard__lock"><Glyph id="lock" /><span className="gk-shipcard__notetext">{lock}</span></span>}
      </button>
      {parts.length > 0 && <PartSlots slots={parts} />}
      <button type="button" className="gk-shipcard__info" aria-label={info.label} onClick={() => { playSound('tap'); haptic('tap'); info.onPress(); }}>
        <Glyph id="help" />
      </button>
    </div>
  );
}
