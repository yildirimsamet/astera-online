import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useCountField } from '../ui/QuantityStepper.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { RoundButton } from './buttons.js';
import type { CssVars } from './style.js';

/**
 * A CAPSULE IS A POWER, NOT A SHIP (owner 2026-12-18: "bir büyü/skill/kullanılabilir bir şey olduğu anlaşılmalı"). Ships
 * stand in square cut cards; a power is round: a gunmetal bezel round a socket lit in the capsule's own colour, as an
 * ability button is in the games the player knows (UI-12 Jakob's law). Hard rings only, nothing glows past the bezel.
 */
export function SkillOrb({ art, accent, size = 'md' }: { art: string; accent: string; size?: 'md' | 'lg' }) {
  const style: CssVars = { '--skill': accent };
  return (
    <span className={`gk-skill__orb${size === 'lg' ? ' gk-skill__orb--lg' : ''}`} style={style} aria-hidden="true">
      <img className="gk-skill__art" src={art} alt="" draggable={false} />
    </span>
  );
}

/** The power in the battle: a round press over the ship cards; chosen it rises and its ring burns its colour. */
export function SkillButton({ name, art, accent, left, selected, onSelect, dataId }: {
  name: string;
  art: string;
  accent: string;
  left: number;
  selected: boolean;
  onSelect: () => void;
  dataId?: string;
}) {
  const own = useOwnPress(() => { playSound('charge'); haptic('tap'); onSelect(); });
  const style: CssVars = { '--skill': accent };
  return (
    <button type="button" {...OWN_SOUND} className="gk-skill" style={style}
      {...(dataId !== undefined ? { 'data-capsule-btn': dataId } : {})}
      aria-pressed={selected} data-spent={left === 0}
      aria-label={`${name}, ×${String(left)}`} onPointerDown={own.onPointerDown} onClick={own.onClick}>
      <SkillOrb art={art} accent={accent} />
      <span className="gk-skill__count gk-display gk-num" aria-hidden="true">×{left}</span>
    </button>
  );
}

/** The row the powers stand in, over the ship cards. */
export function SkillBar({ label, children }: { label: string; children: ReactNode }) {
  return <div className="gk-skillbar" role="group" aria-label={label}>{children}</div>;
}

/**
 * Commander Ship's manual active ability button (Faz 1.4 — UI-02, UI-12, AC-01).
 * Fixed-width slot on the left of SkillBar; NEVER unmounts on death (switches to disabled/down bezel so adjacent
 * capsules never shift under the thumb). Hard SVG HP ring + crisp cooldown timer only — zero outer radial glow.
 */
export function HeroAbilityButton({ name, tag, art, accent, hpRatio, cdSeconds, ready, alive, active, onTrigger }: {
  name: string;
  tag: string;
  art?: string;
  accent: string;
  hpRatio: number;
  cdSeconds: number;
  ready: boolean;
  alive: boolean;
  active: boolean;
  onTrigger: () => void;
}) {
  const own = useOwnPress(() => {
    if (!ready) return;
    playSound('charge');
    haptic('thunk');
    onTrigger();
  });
  const style: CssVars = { '--skill': accent };
  const r = 21;
  const circ = 2 * Math.PI * r;
  const hpDash = circ * Math.max(0, Math.min(1, alive ? hpRatio : 0));
  const cooling = alive && cdSeconds > 0;
  const cdText = cooling ? `${String(Math.ceil(cdSeconds))}s` : null;
  const spoken = !alive ? tag : cdText ?? tag;
  const overlaySigil = !alive ? '×' : cdText ?? (!art ? '★' : null);
  return (
    <button
      type="button"
      {...OWN_SOUND}
      className="gk-skill gk-hero-skill"
      style={style}
      data-hero-ability-btn=""
      data-alive={alive ? 'true' : 'false'}
      data-ready={ready ? 'true' : 'false'}
      data-active={active ? 'true' : 'false'}
      data-spent={!alive || !ready ? 'true' : 'false'}
      disabled={!ready}
      aria-label={`${name}: ${spoken}`}
      onPointerDown={own.onPointerDown}
      onClick={own.onClick}
    >
      <span className="gk-skill__orb gk-hero-skill__orb" aria-hidden="true">
        {art && <img className="gk-skill__art gk-hero-skill__art" src={art} alt="" draggable={false} />}
        <svg className="gk-hero-skill__ring" viewBox="0 0 48 48" width="48" height="48">
          <circle cx="24" cy="24" r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="3" />
          <circle
            cx="24" cy="24" r={r}
            fill="none"
            stroke={alive ? accent : '#64748b'}
            strokeWidth="3"
            strokeDasharray={`${hpDash.toFixed(1)} ${circ.toFixed(1)}`}
            transform="rotate(-90 24 24)"
          />
        </svg>
        {overlaySigil !== null && <span className="gk-hero-skill__sigil gk-display gk-num">{overlaySigil}</span>}
      </span>
      {!cooling && <span className="gk-skill__count gk-display gk-num" aria-hidden="true">{tag}</span>}
    </button>
  );
}

/**
 * The power taken along (the attack sheet): its orb, its name and what it does in one line, and how many go — fewer, the
 * count (it can be written in), more, of how many stand ready. `most`: how many may go now, when that is fewer.
 */
export function SkillPick({ name, effect, art, accent, have, most = have, chosen, onChange, ...data }: {
  name: string;
  effect: string;
  art: string;
  accent: string;
  have: number;
  most?: number;
  chosen: number;
  onChange: (next: number) => void;
} & Record<`data-${string}`, string>) {
  const { t } = useTranslation();
  const set = (next: number) => {
    const clamped = Math.max(0, Math.min(most, next));
    if (clamped === chosen) return;
    haptic(clamped === most ? 'thunk' : 'tap');
    onChange(clamped);
  };
  const count = useCountField({ value: chosen, min: 0, max: most, onChange: set, label: t('launch.quantity', { name }) });
  return (
    <div {...data} className="gk-skillpick gk-plate" {...(chosen > 0 ? { 'data-chosen': '' } : {})} {...(chosen >= most ? { 'data-full': '' } : {})}>
      <SkillOrb art={art} accent={accent} size="lg" />
      <span className="gk-skillpick__words">
        <span className="gk-skillpick__name gk-display gk-outlined">{name}</span>
        <span className="gk-skillpick__effect">{effect}</span>
      </span>
      <span className="gk-skillpick__count">
        {/* Both presses always stand, so the count never shifts; the one that can do nothing is dimmed. */}
        <span className="gk-skillpick__less"><RoundButton small glyph="minus" label={t('launch.fewer', { name })} onPress={() => { set(chosen - 1); }} /></span>
        {count.field('gk-count gk-num gk-skillpick__field')}
        <span className="gk-skillpick__have gk-num">/{have}</span>
        <span className="gk-skillpick__more"><RoundButton small glyph="plus" label={t('launch.more', { name })} onPress={() => { set(chosen + 1); }} /></span>
      </span>
    </div>
  );
}
