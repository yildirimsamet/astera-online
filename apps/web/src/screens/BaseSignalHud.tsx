import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { armyRoom, econWithTech, storageCapacity } from '@astera/rules/base2d';
import { useBaseSignalActions, usePlanet } from '../api/queries.js';
import type { MiningRun } from '../api/schemas.js';
import type { BaseSignal, BaseSignalsView } from '../api/v2Schemas.js';
import { SignalFocus } from '../galaxy/SignalFocus.js';
import { StatusChip } from '../game-ui/index.js';
import { firstSignal, firstSignalMet, minerBackAt, signalOpened, signalStands } from '../lib/baseSignal.js';
import { launchFault } from '../lib/faults.js';
import { countdown, duration, useNow } from '../lib/time.js';
import { describe, useToast } from '../ui/Toast.js';
import { useV2Base } from '../v2base/baseQuery.js';

const isOpen = (signal: BaseSignal, now: number): boolean => signal.status === 'open' && signalStands(signal, now);

/** The open signal beside the galaxy's events (owner 2026-12-26): its mark and its time, and a word when a new one is found. */
export function BaseSignalChip({ data, onFocus, onDetected }: { data: BaseSignalsView | undefined; onFocus: (id: string) => void; onDetected: () => void }) {
  const { t } = useTranslation();
  const now = useNow();
  const seen = useRef<ReadonlySet<string> | null>(null);
  const open = data?.signals.find((signal) => isOpen(signal, now));
  useEffect(() => {
    if (!data) return;
    const ids = new Set(data.signals.map((signal) => signal.id));
    if (data.signals.some((signal) => signal.status === 'open' && seen.current?.has(signal.id) === false)) onDetected();
    seen.current = ids;
  }, [data, onDetected]);
  if (!open) return null;
  const line = t('base2.signal.chip', { time: countdown(open.expiresAt.getTime() - now) });
  return (
    <span data-base-signal-chip="" className="pointer-events-auto relative z-10 inline-grid">
      <StatusChip glyph="target" tone="info" named label={line} value={line} onPress={() => { onFocus(open.id); }} />
    </span>
  );
}

/** What the card needs from the base, and what its two presses do. It leaves with the signal. */
export function SignalFocusHost({ id, data, runs, open, onToggle, onClose }: {
  id: string; data: BaseSignalsView | undefined; runs: readonly MiningRun[]; open: boolean; onToggle: () => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const now = useNow();
  const planet = usePlanet().data;
  const doc = useV2Base(true).data?.doc;
  const { send, recall } = useBaseSignalActions();
  const say = useToast();
  const signal = data?.signals.find((row) => row.id === id);
  const gone = data !== undefined && (!signal || !signalStands(signal, now));
  // Read once: opening the card is what makes it met, and the line stays while the card does.
  const first = useMemo(() => firstSignal(id), [id]);
  useEffect(() => { if (open) firstSignalMet(); }, [open]);
  useEffect(() => { signalOpened(id); }, [id]);
  useEffect(() => { if (gone) onClose(); }, [gone]);
  if (!data || !signal || gone) return null;

  const caps = doc ? storageCapacity(econWithTech(doc)) : null;
  const held = doc?.econ.resources;
  const left = (key: 'ALLOY' | 'CRYSTAL' | 'DEUTERIUM'): number => Math.max(0, (caps?.[key] ?? 0) - (held?.[key] ?? 0));
  const fault = launchFault(planet?.faults, 'prospector', planet?.silentSpace === true);
  const refused = (error: unknown): void => { say(describe(error), 'error'); };
  return (
    <SignalFocus signal={signal} now={now} first={first}
      miner={(planet?.fleet.PROSPECTOR ?? 0) > 0 ? 'HOME' : doc?.econ.buildings.some((b) => b.type === 'MINING_DOCK' && b.level > 0) ? 'OUT' : 'NONE'}
      backAt={minerBackAt(runs, data.signals)}
      launchBlock={fault === null ? null : t(`faults.launchBlock.${fault}`)}
      bayFree={!planet || planet.flight.used < planet.flight.total}
      room={doc ? { ALLOY: left('ALLOY'), CRYSTAL: left('CRYSTAL'), DEUTERIUM: left('DEUTERIUM') } : null}
      hangar={doc ? Math.max(0, armyRoom(doc)) : null}
      busy={send.isPending || recall.isPending} open={open} onToggle={onToggle} onClose={onClose}
      onSend={() => {
        send.mutate(id, { onError: refused, onSuccess: () => { say(t('base2.signal.sent', { time: duration(signal.minutes) })); onClose(); } });
      }}
      onRecall={() => { recall.mutate(id, { onError: refused, onSuccess: () => { say(t('pendingStrip.recallFleetStarted')); onClose(); } }); }} />
  );
}
