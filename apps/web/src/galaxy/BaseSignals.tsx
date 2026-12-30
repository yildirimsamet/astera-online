import { Html } from '@react-three/drei';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { BaseSignal } from '../api/v2Schemas.js';
import { Glyph } from '../game-ui/index.js';
import { SIGNAL_GLYPH, signalAmount, signalLook, signalName, signalStands } from '../lib/baseSignal.js';
import { countdown, useNow } from '../lib/time.js';
import { toWorld } from './scene.js';
import { SignalThing } from './SignalThing.js';
import { useTagEdge } from './tagEdge.js';
import { markHit } from './tap.js';
import './baseSignal.css';

/**
 * A SIGNAL NEAR THE BASE, on the galaxy (owner 2026-12-26). It has three faces, one a radar step: unknown, what it is, how
 * much. A cold thing the dish has found (`SignalThing`), so nothing about it glows: the brackets close on it once and stay.
 */
export function BaseSignals({ signals, focusedId, hint, onSelect }: {
  signals: readonly BaseSignal[]; focusedId: string | null;
  /** The commander's first signal says what to do with it. */
  hint: boolean;
  onSelect: (id: string) => void;
}) {
  const now = useNow();
  return <>{signals.filter((signal) => signalStands(signal, now)).map((signal) => (
    <Mark key={signal.id} signal={signal} now={now} focused={focusedId === signal.id} hint={hint} onSelect={() => { onSelect(signal.id); }} />
  ))}</>;
}

function Mark({ signal, now, focused, hint, onSelect }: { signal: BaseSignal; now: number; focused: boolean; hint: boolean; onSelect: () => void }) {
  const { t } = useTranslation();
  const frame = useRef<HTMLDivElement>(null);
  const name = signalName(t, signal);
  const amount = signalAmount(t, signal);
  const look = signalLook(signal);
  const time = signal.status === 'outbound' && signal.arriveAt ? t('base2.signal.arrives', { time: countdown(signal.arriveAt.getTime() - now) })
    : t('base2.signal.fades', { time: countdown(signal.expiresAt.getTime() - now) });
  const at = toWorld(signal.at);
  const tag = useRef<HTMLParagraphElement>(null);
  const word = useRef<HTMLParagraphElement>(null);
  const told = hint && signal.status === 'open' && signal.kind !== 'EMPTY' ? t(signal.amount ? 'base2.signal.firstKnown' : 'base2.signal.first') : null;
  useTagEdge(at, tag);
  useTagEdge(at, word);
  return (
    <group position={at}>
      {look && <SignalThing look={look} id={signal.id} frame={frame} />}
      <Html center zIndexRange={[11, 11]} style={{ pointerEvents: 'none' }}>
        <div ref={frame} className="base-signal" data-base-signal={signal.id} data-kind={signal.kind} data-status={signal.status} data-on={focused || undefined}>
          <button type="button" data-scene-tap="" className="base-signal__hit" aria-label={amount ? `${name} · ${amount}` : name}
            onClick={(event) => { event.stopPropagation(); markHit(); onSelect(); }}>
            <span className="base-signal__lock" aria-hidden="true" />
            {!look && <span className="base-signal__mark"><Glyph id={signal.kind ? SIGNAL_GLYPH[signal.kind] : 'help'} /></span>}
          </button>
          {/* Selected, its card says all of this. */}
          {!focused && <p ref={tag} className="base-signal__name">
            <span>{amount ? `${name} · ${amount}` : name}</span>
            <span className="gk-num">{time}</span>
          </p>}
          {told && <p ref={word} className="base-signal__hint">{told}</p>}
        </div>
      </Html>
    </group>
  );
}
