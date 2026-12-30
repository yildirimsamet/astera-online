import { Html } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import type { BaseSignal } from '../api/v2Schemas.js';
import { Glyph } from '../game-ui/index.js';
import { SIGNAL_GLYPH, signalAmount, signalName, signalStands } from '../lib/baseSignal.js';
import { countdown, useNow } from '../lib/time.js';
import { toWorld } from './scene.js';
import { markHit } from './tap.js';
import './baseSignal.css';

const RING = 2 * Math.PI * 20;

/**
 * A SIGNAL NEAR THE BASE, on the galaxy (owner 2026-12-26). It has three faces, one a radar step: unknown, what it is, how
 * much. A cold still thing the dish has found, so nothing on it glows or beats: the brackets close on it once, and the ring
 * is the time it has left.
 */
export function BaseSignals({ signals, focusedId, hint, onSelect }: {
  signals: readonly BaseSignal[]; focusedId: string | null;
  /** The commander's first signal says what to do with it. */
  hint: boolean;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  const now = useNow();
  return <>{signals.filter((signal) => signalStands(signal, now)).map((signal) => {
    const name = signalName(t, signal);
    const amount = signalAmount(t, signal);
    const flying = signal.status === 'outbound' && signal.arriveAt !== undefined;
    const left = (flying ? signal.arriveAt! : signal.expiresAt).getTime() - now;
    const whole = flying ? signal.minutes * 60_000 : signal.expiresAt.getTime() - signal.appearedAt.getTime();
    return (
      <group key={signal.id} position={toWorld(signal.at)}>
        <Html center zIndexRange={[9, 9]} style={{ pointerEvents: 'none' }}>
          <div className="base-signal" data-base-signal={signal.id} data-kind={signal.kind} data-status={signal.status} data-on={focusedId === signal.id || undefined}>
            <button type="button" data-scene-tap="" className="base-signal__hit" aria-label={amount ? `${name} · ${amount}` : name}
              onClick={(event) => { event.stopPropagation(); markHit(); onSelect(signal.id); }}>
              <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className="base-signal__frame">
                <circle cx="24" cy="24" r="20" className="base-signal__track" />
                <circle cx="24" cy="24" r="20" className="base-signal__time" transform="rotate(-90 24 24)"
                  strokeDasharray={RING} strokeDashoffset={RING * (1 - Math.max(0, Math.min(1, left / whole)))} />
                <path d="M4 13V4h9M35 4h9v9M44 35v9h-9M13 44H4v-9" className="base-signal__lock" />
              </svg>
              <span className="base-signal__mark"><Glyph id={signal.kind ? SIGNAL_GLYPH[signal.kind] : 'help'} /></span>
            </button>
            <p className="base-signal__name">
              <span>{amount ? `${name} · ${amount}` : name}</span>
              <span className="gk-num">{countdown(left)}</span>
            </p>
            {hint && signal.status === 'open' && signal.kind !== 'EMPTY' && <p className="base-signal__hint">{t(signal.amount ? 'base2.signal.firstKnown' : 'base2.signal.first')}</p>}
          </div>
        </Html>
      </group>
    );
  })}</>;
}
