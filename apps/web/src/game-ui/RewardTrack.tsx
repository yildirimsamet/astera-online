import type { CSSProperties, ReactNode } from 'react';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph } from './icons.js';

export interface TrackStop {
  id: string;
  goal: number;
  /** The goal as it is written over its stop ("×5", "S4"). */
  mark: ReactNode;
  prize: ReactNode;
  state: 'locked' | 'claimable' | 'claimed';
  /** What taking it is called aloud, the goal and the prize with it. */
  spoken: string;
}

/**
 * How much of the road is behind the commander, 0…1. Stops stand in the middle of equal columns, so the road between two
 * of them fills by the share of the way to the later one, whatever the numbers are.
 */
export function trackReach(goals: readonly number[], progress: number): number {
  const met = goals.filter((goal) => goal <= progress).length;
  if (met === goals.length) return goals.length === 0 ? 0 : 1;
  const from = met === 0 ? 0 : goals[met - 1] ?? 0;
  const to = goals[met] ?? from;
  const part = to > from ? Math.max(0, progress - from) / (to - from) : 0;
  // The first stop stands half a column in.
  return (met === 0 ? part * 0.5 : met - 0.5 + part) / goals.length;
}

/**
 * A GOAL'S PRIZES ALONG ONE ROAD (owner 2026-12-31): every stop in sight with what it pays, the road filled as far as the
 * commander has come. An earned stop is lit and is itself the press that takes it.
 */
export function RewardTrack({ label, stops, progress, takeWord, taking = null, onTake }: {
  /** The road's standing, for a reader ("Taken 2 / 5"). */
  label: string;
  stops: readonly TrackStop[];
  progress: number;
  /** The word on an earned stop. */
  takeWord: string;
  /** The stop being taken now, or any other claim under way: that one spins, the others rest. */
  taking?: string | null;
  onTake: (id: string) => void;
}) {
  const reach = trackReach(stops.map((stop) => stop.goal), progress);
  return (
    <ol className="gk-track" aria-label={label} style={{ '--stops': stops.length, '--reach': reach } as CSSProperties}>
      {stops.map((stop) => (
        <li key={stop.id} className="gk-track__stop" data-reward-tier={stop.id} data-state={stop.state}>
          {stop.state === 'claimable'
            ? <span data-reward-claim={stop.id} className="gk-track__claim"><Take stop={stop} word={takeWord} taking={taking} onTake={onTake} /></span>
            : <Face stop={stop} />}
        </li>
      ))}
    </ol>
  );
}

function Take({ stop, word, taking, onTake }: { stop: TrackStop; word: string; taking: string | null; onTake: (id: string) => void }) {
  const own = useOwnPress(() => { if (taking !== null) return; haptic('commit'); onTake(stop.id); });
  return (
    <button type="button" {...OWN_SOUND} className="gk-track__press" aria-label={stop.spoken} disabled={taking !== null && taking !== stop.id}
      {...(taking === stop.id ? { 'aria-busy': true } : {})} onPointerDown={own.onPointerDown} onClick={own.onClick}>
      <Face stop={stop} />
      <span className="gk-track__take gk-display">{word}</span>
    </button>
  );
}

function Face({ stop }: { stop: TrackStop }) {
  return (
    <>
      <span className="gk-track__goal gk-display gk-num">{stop.mark}</span>
      <span className="gk-track__node" aria-hidden="true">{stop.state !== 'locked' && <Glyph id={stop.state === 'claimed' ? 'check' : 'crate'} />}</span>
      <span className="gk-track__prize">{stop.prize}</span>
    </>
  );
}
