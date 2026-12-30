import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../api/context.js';
import { keys } from '../../api/keys.js';
import { useBaseSignals, useClanBadge, useMining, useNotifications, usePending, usePlanet } from '../../api/queries.js';
import { signalsWaiting } from '../../lib/baseSignal.js';
import { DOCK_TABS, dockBadges, isReportSignal, type DockTab } from '../../lib/dock.js';
import { useNow } from '../../lib/time.js';
import { forgetFresh, gateOf, rememberFresh } from '../../starter/gate.js';
import { tabLockLine } from '../../starter/shipCopy.js';
import { useBaseGame } from '../../v2base/baseGame.js';
import { readLogSeen, unseenDefences } from '../../v2base/battleLog.js';
import { Dock } from '../hud/Dock.js';

/**
 * THE DOCK, WIRED. Spec B4 (docs/ui-v2/gozlemevi.md).
 *
 * Galaxy: a signal near the base that the Prospector could go to, until its card is opened (2026-12-27).
 * Base: a fault nobody has paid to repair (one being repaired already has its clock
 * and needs nothing), and attacks not yet seen in its log (owner 2026-12-23) — the works are read on the top bar. Fleet: your own craft up
 * and the soonest landing. Intel: unseen battle and probe reports, cleared on entry.
 * Clan: requests and resources needing action; unread clan chat stays on Chat.
 */
export function HudDock({ active, onSelect, bar = false, onBase = false }: {
  active: DockTab | null;
  onSelect: (tab: DockTab) => void;
  /** The desk's tab bar in the top bar (E11). */
  bar?: boolean;
  /** The base is the place under the pages: the place key says Galaxy. */
  onBase?: boolean;
}) {
  const now = useNow(1_000);
  const planet = usePlanet();
  const threads = usePending().data?.pending ?? [];
  const runs = useMining().data?.runs ?? [];
  const notifications = useNotifications().data?.notifications ?? [];
  const clan = useClanBadge().data;
  const api = useApi();
  const baseGame = useBaseGame() !== null;
  const signals = useBaseSignals(baseGame).data?.signals ?? [];
  const raidLog = useQuery({ queryKey: keys.v2RaidLog, queryFn: () => api.v2RaidLog(), enabled: baseGame, staleTime: 60_000 }).data;
  const badges = dockBadges({
    now,
    threads,
    runs,
    faults: (planet.data?.faults ?? []).filter((fault) => fault.repair === null).length,
    // Only the visible report surface can acknowledge reports.
    unseenReports: notifications.filter((note) => !note.seen && isReportSignal(note.kind)).length,
    // Read off the phone each time, as the log's own button is: opening the log puts both out.
    raided: unseenDefences(raidLog ?? [], readLogSeen()),
    signals: (planet.data?.fleet.PROSPECTOR ?? 0) > 0 ? signalsWaiting(signals, now) : 0,
    // Clan chat has its own unread badge on the chat button; keep the Clan count
    // for requests, unclaimed resources, mates' upgrades to help and the week's rewards that its page actually shows.
    clanAttention: Math.max(0, (clan?.attentionCount ?? 0) - (clan?.clanChatUnread ?? 0)) + (clan?.help ?? 0) + (clan?.week ?? 0),
  });
  const gate = gateOf(planet.data?.vessel);
  const lockedKey = gate.lockedTabs.join(',');
  // Each shut tab says what opens it, in place, when pressed (the shell's keys meet the same lock).
  const locked: Partial<Record<DockTab, string>> = {};
  for (const tab of gate.lockedTabs) {
    const lock = gate.tabLock(tab);
    if (lock) locked[tab] = tabLockLine(lock);
  }
  const [fresh, setFresh] = useState<readonly DockTab[]>([]);
  useEffect(() => {
    if (!gate.aboard) return;
    setFresh(rememberFresh(DOCK_TABS.filter(tab => lockedKey.split(',').includes(tab))).fresh);
  }, [gate.aboard, lockedKey]);

  return (
    <Dock
      active={active}
      badges={badges}
      onSelect={(tab) => {
        if (fresh.includes(tab)) { forgetFresh(tab); setFresh(current => current.filter(each => each !== tab)); }
        onSelect(tab);
      }}
      fresh={fresh}
      bar={bar}
      onBase={onBase}
      locked={locked}
      {...(clan?.available === false && !planet.data?.vessel ? { disabled: ['clan'] } : {})}
    />
  );
}
