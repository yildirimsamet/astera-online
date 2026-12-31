import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type * as THREE from 'three';
import type { BaseSignal } from '../api/v2Schemas.js';
import { signalAmount, signalLook, signalName, signalStands } from '../lib/baseSignal.js';
import { countdown, useNow } from '../lib/time.js';
import { SceneTag } from './SceneTag.js';
import { toWorld } from './scene.js';
import { SignalThing } from './SignalThing.js';
import { markHit } from './tap.js';

/**
 * A SIGNAL NEAR THE BASE, on the galaxy (owner 2026-12-26). It has three faces, one a radar step: unknown, what it is, how
 * much. All of it stands in the scene and goes with it (owner 2026-12-31): the thing, its echo and its tag.
 */
export function BaseSignals({ signals, focusedId, onSelect }: { signals: readonly BaseSignal[]; focusedId: string | null; onSelect: (id: string) => void }) {
  const now = useNow();
  return <>{signals.filter((signal) => signalStands(signal, now)).map((signal) => (
    <Mark key={signal.id} signal={signal} now={now} focused={focusedId === signal.id} onSelect={() => { onSelect(signal.id); }} />
  ))}</>;
}

function Mark({ signal, now, focused, onSelect }: { signal: BaseSignal; now: number; focused: boolean; onSelect: () => void }) {
  const { t } = useTranslation();
  const tag = useRef<THREE.Sprite>(null);
  const name = signalName(t, signal), amount = signalAmount(t, signal);
  const pick = (): void => { markHit(); onSelect(); };
  return (
    <group position={toWorld(signal.at)} name="base-signal">
      <SignalThing look={signalLook(signal)} id={signal.id} tag={tag} onPick={pick} />
      {/* Selected, its card says all of this. With the Prospector on its way, the flight's own tag has the time. */}
      {!focused && <SceneTag sprite={tag} name={amount ? `${name} · ${amount}` : name}
        time={signal.status === 'outbound' ? '' : countdown(signal.expiresAt.getTime() - now)} onPointerUp={(event) => { event.stopPropagation(); pick(); }} />}
    </group>
  );
}
