import { cancelEventRefreshes, refreshForEvent } from '../api/eventRefresh.js';
import { setChannelLive, setTrafficWake } from '../api/liveChannel.js';
import { refreshQueries } from '../api/refreshQueries.js';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/context.js';
import { keys } from '../api/queries.js';
import { isAppActive, watchAppActivity } from '../platform/activity.js';
import { isNetworkOnline, watchNetworkStatus } from '../platform/network.js';
import {
  isGlobalEvent,
  isPrivateEvent,
  isShardEvent,
  readsForGlobalEvent,
  readsForPlayerEvent,
  readsForPrivateEvent,
  readsTrafficFor,
  shardCoalescer,
  STRATEGIC_SIGHT_CONSISTENCY_MS,
  TRAFFIC_WAKE,
  TRAFFIC_WAKE_OFF,
  TRAFFIC_WAKE_ON,
} from './shardEvents.js';

/** How long a connection must last before it counts as one that worked. */
const HEALTHY_MS = 5000;

/**
 * A deploy can return every open tab to the stream at once. The socket should
 * reconnect promptly so new events are live again, but replaying the missed read
 * set from every tab in the same instant turns recovery into an API stampede.
 * Spread only that catch-up pass; ordinary player and shard events stay immediate.
 */
export const RECONNECT_RESYNC_MAX_MS = 5000;

/**
 * A strategic interception exists for eight seconds, so a stale first read cannot
 * wait for the ordinary traffic poll. This short second pass closes the race where
 * the SSE-serving replica has observed the commit but a load-balanced read replica
 * has not invalidated its projection cache yet.
 */
export { STRATEGIC_SIGHT_CONSISTENCY_MS };

/** A hide shorter than this cannot have outlived what the stream and the polls cover. */
export const RESUME_RESYNC_MS = 15_000;

/**
 * A superseded tab that stays shown returns after this even without focus. Scaling
 * plan F1.1 (O5): the server keeps three streams per account and closes the oldest,
 * so reconnecting at once would supersede the next tab, which would do the same.
 */
export const SUPERSEDED_RETRY_MS = 60_000;


/**
 * Every read a player event can move — and the same set a RECONNECTION moves.
 *
 * A craft is drawn from whichever of these carries it: your own fleets from
 * `pending`, your mining and harvest runs from `mining`, and everybody else's from
 * `traffic`. Every leg is interpolated between two timestamps and CLAMPS at the
 * end, so a craft whose list has not been refetched does not vanish or turn round —
 * it SITS on its target, motionless, until something else happens to refresh it.
 *
 * An omission here does not fail loudly. It renders a stopped world.
 *
 * `rewards` is here because reward progress is COUNTED off the world rather than
 * accumulated, so what moves it is a flight ENDING — exactly the moment a tap
 * cannot cover, because the player made the decision minutes ago.
 */
const LIVE_READS = [
  keys.unknownSignals,
  keys.monuments,
  keys.planet,
  keys.planets,
  keys.galaxy,
  keys.galaxyEvents,
  keys.intel,
  keys.notifications,
  keys.pending,
  keys.reports,
  keys.traffic,
  keys.miningField,
  keys.miningStatus,
  // The lane moves while a tab is away; it no longer refetches on focus by itself.
  keys.pirates,
  keys.rewards,
  keys.welcome,
  keys.dailyQuests,
  keys.chatMessages,
  keys.chatUnread,
  keys.dmConversations,
  keys.dmMessages,
  keys.dmUnread,
  keys.chronicle,
  keys.announcements,
  keys.clanBadge,
  keys.clanHome,
  keys.clanStrength,
  keys.clanEvents,
  keys.clanDepot,
  keys.clanAid,
  keys.clanWar,
  keys.clanChat,
] as const;

/** Full jitter, capped. A shard restarting must not be hit by 200 synchronised retries. */
const backoffMs = (attempt: number): number =>
  Math.random() * Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5));

/**
 * The only realtime surface in the game.
 *
 * It carries no state — just "something happened". Everything else is refetched,
 * which keeps the server authoritative and the payload a few hundred bytes an
 * hour. Fleet motion is derived from timestamps, never streamed.
 *
 * TWO FAMILIES ARRIVE ON IT. D53.
 *
 *   · A PLAYER event happened TO THIS COMMANDER — a battle resolving, a scan
 *     detected, a fleet inbound. Almost anything can have moved, so it refreshes
 *     everything, immediately.
 *   · A SHARD event happened to SOMEBODY ELSE in the same galaxy, and it is the
 *     half no event could ever announce before: a neighbour launching, a rival's
 *     drill reaching a rock first, a raid landing on a world across the disc. It
 *     is namespaced `shard:` on the wire and goes through a coalescer, because
 *     three hundred clients hearing one launch must not become three hundred simultaneous reads.
 *
 * The second used to be a timer. The timers are still there as a floor, at sixty
 * seconds — see the read policy in `queries.ts`.
 *
 * AND A RECONNECTION IS A THIRD THING, WHICH NOTHING USED TO HANDLE. D72.
 *
 * Nothing on this channel is replayable: no cursor, no backlog, no ids. Whatever
 * was published while the socket was down is gone, and no payload says so — so a
 * dropped socket left the disc reading a world up to a minute old, with craft
 * parked on their destinations, until the safety net came round. Every successful
 * open re-reads `LIVE_READS`, including the first: mounting the queries and opening
 * the stream are concurrent, so the first connection has a snapshot/subscription
 * race of its own.
 */
export function useEventStream(enabled: boolean, onRollover?: () => void): void {
  const api = useApi();
  const client = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const onPlacementChanged = (): void => {
      if (controller.signal.aborted) return;
      controller.abort();
      cancelEventRefreshes(client);
      onRollover?.();
    };
    window.addEventListener('astera:placement-changed', onPlacementChanged);


    const shard = shardCoalescer((reads) => {
      // Traffic has its own single consistency-delayed pass below. Reading it
      // here too caused every shard launch to request it at both 250 and 500 ms.
      for (const key of reads) {
        if (key[0] !== keys.traffic[0]) void refreshQueries(client, { queryKey: key });
      }
    });

    /**
     * EVERYTHING THAT CAN HAVE MOVED BECAUSE OF SOMETHING THIS CLIENT WAS TOLD.
     *
     * Named because it has two callers now, and they mean the same thing for two
     * different reasons: a player event says "something happened to you", and a
     * reconnection says "something may have happened to you and nobody could tell
     * you about it".
     */
    /** The base and the raids over it, on a server that has them (a v1 server answers 404). */
    const hasBase = (): boolean =>
      client.getQueryData(keys.v2Raids) !== undefined || client.getQueryData(keys.v2Base) !== undefined;
    const baseReads = (): readonly (readonly string[])[] =>
      hasBase() ? [keys.v2Base, keys.v2Raids, keys.v2RaidLog, keys.v2GemPurchases, keys.battleShare, keys.v2TrophyRoad, keys.v2VictoryChest] : [];
    /** The challenge's week turns by the clock and tells nobody: a phone that slept through it learns it here. */
    const resync = (): void => {
      for (const key of [...LIVE_READS, ...baseReads(), ...(hasBase() ? [keys.v2Challenge] : [])]) void refreshQueries(client, { queryKey: key });
    };

    // Browsers throttle timers and can suspend the event stream while a tab is in
    // the background. Returning to the game is therefore an explicit resync edge,
    // not something left to query staleness or the sixty-second safety net.
    //
    // ONLY WHEN SOMETHING COULD HAVE BEEN MISSED (resource analysis 2026-10-13). A
    // visible page has a live stream, so `focus` proves nothing; a hide shorter than
    // `RESUME_RESYNC_MS` is covered by the stream and the polls. A long hide, a
    // back-forward restore (`pageshow` with `persisted`) and a network return are the
    // edges that can hide a lost event. Each used to resync the whole client.
    let lifecycleResyncTimer: ReturnType<typeof setTimeout> | null = null;
    let lastLifecycleResync = 0;
    let networkReturnPending = false;
    const trafficWoken = { now: false };
    const stopping = (): boolean => controller.signal.aborted;
    let trafficWakeMissed = false;
    let hiddenAt: number | null = !isAppActive() ? Date.now() : null;
    const scheduleLifecycleResync = (): void => {
      if (!isAppActive() || !isNetworkOnline() || lifecycleResyncTimer !== null) return;
      lifecycleResyncTimer = setTimeout(() => {
        lifecycleResyncTimer = null;
        const now = Date.now();
        if (!controller.signal.aborted && isAppActive() && isNetworkOnline() && now - lastLifecycleResync >= 250) {
          lastLifecycleResync = now;
          networkReturnPending = false;
          resync();
        }
      }, 0);
    };
    const onVisibility = (): void => {
      if (!isAppActive()) {
        hiddenAt ??= Date.now();
        return;
      }
      const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      if (trafficWakeMissed) {
        trafficWakeMissed = false;
        scheduleTrafficConsistencyRead();
      }
      if (away >= RESUME_RESYNC_MS || networkReturnPending) scheduleLifecycleResync();
    };
    const onPageShow = (event: Event): void => {
      if ('persisted' in event && event.persisted === true) scheduleLifecycleResync();
    };
    const stopActivity = watchAppActivity(onVisibility);
    window.addEventListener('pageshow', onPageShow);
    const stopNetwork = watchNetworkStatus(() => {
      if (!isNetworkOnline()) return;
      networkReturnPending = true;
      scheduleLifecycleResync();
    });

    // A changed world's cross-replica consistency is the heavy lane's own delay now
    // (`shardEvents.ts`): it reads once, never sooner than `CONSISTENCY_MS` after.

    let trafficConsistencyTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleTrafficConsistencyRead = (jitter = false): void => {
      if (trafficConsistencyTimer !== null) return;
      trafficConsistencyTimer = setTimeout(() => {
        trafficConsistencyTimer = null;
        if (!controller.signal.aborted) {
          void refreshQueries(client, { queryKey: keys.traffic });
        }
      // Ordinary shard fan-out is spread across replicas/clients; urgent private
      // strategic sight retains its immediate read and fixed repair deadline.
      }, STRATEGIC_SIGHT_CONSISTENCY_MS + (jitter ? Math.random() * 250 : 0));
    };

    let reconnectResyncTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReconnectResync = (): void => {
      // Several short-lived reconnects before the timer fires still describe one
      // gap. The eventual pass catches up through the latest successful open.
      if (reconnectResyncTimer !== null) return;
      reconnectResyncTimer = setTimeout(() => {
        reconnectResyncTimer = null;
        if (!controller.signal.aborted) resync();
      }, Math.random() * RECONNECT_RESYNC_MAX_MS);
    };

    // Set by the server's `superseded` frame; the loop below then waits to be wanted.
    const lastClose = { superseded: false };
    const refresh = (kind: string): void => {
      if (kind === TRAFFIC_WAKE_ON) {
        trafficWoken.now = true;
        setTrafficWake(true);
        return;
      }
      // The server cannot watch for now, so this client asks for itself.
      if (kind === TRAFFIC_WAKE_OFF) {
        trafficWoken.now = false;
        setTrafficWake(false);
        void refreshQueries(client, { queryKey: keys.traffic });
        return;
      }
      // The poll this replaces stopped with the screen too.
      if (kind === TRAFFIC_WAKE && !isAppActive()) {
        trafficWakeMissed = true;
        return;
      }
      if (kind === 'superseded') {
        lastClose.superseded = true;
        return;
      }
      if (kind === 'shard:rollover' || kind === 'placement_changed') {
        onPlacementChanged();
        return;
      }
      if (isGlobalEvent(kind)) {
        for (const key of readsForGlobalEvent(kind)) {
          void refreshQueries(client, { queryKey: key });
        }
        return;
      }
      /**
       * A GALAXY-WIDE EVENT IS NOT ABOUT YOU, AND MUST NOT COST WHAT ONE IS. D53.
       *
       * The blanket refresh below is right for something that happened to this
       * commander, where almost anything can have moved. It is completely wrong
       * for a neighbour launching a fleet: that changes one list, and in a busy
       * galaxy it happens often. Fifty clients each refetching eight payloads on
       * every launch in the shard is how a liveness feature becomes a load
       * problem.
       *
       * So a shard event is routed to the one or two reads it actually moves, and
       * coalesced. See `shardEvents.ts`.
       */
      if (isShardEvent(kind)) {
        shard.note(kind);
        // Read once after replica caches can observe the commit, instead of an
        // early read followed by another from every client in the galaxy.
        if (readsTrafficFor(kind, trafficWoken.now)) scheduleTrafficConsistencyRead(true);
        return;
      }

      /**
       * A PLAYER-PRIVATE CLAN EVENT NAMES ITS OWN READS. D114.
       *
       * These are the only player events that arrive with a kind precise enough to
       * route, and they arrive often — five sends per ten seconds per clanmate is
       * the chat's own ceiling. An unknown kind falls through to the resync below,
       * which is the safe direction: a newer server saying something this build has
       * never heard of did still happen to this commander.
       */
      if (isPrivateEvent(kind)) {
        const reads = readsForPrivateEvent(kind, hasBase());
        if (reads) {
          // A weapon in the air is urgent, and `refreshQueries` already folds a burst into a slow read.
          if (kind === 'private:strategic-sight') {
            for (const key of reads) void refreshQueries(client, { queryKey: key });
            scheduleTrafficConsistencyRead();
            return;
          }
          for (const key of reads) refreshForEvent(client, key);
          return;
        }
      }

      const worldReads = readsForPlayerEvent(kind, hasBase());
      if (worldReads) {
        for (const key of worldReads) refreshForEvent(client, key);
        return;
      }

      /**
       * EVERY read that a resolved event can change — and `traffic` and `mining`
       * were missing from it.
       *
       * A craft is drawn from whichever of these carries it: your own fleets from
       * `pending`, your mining and harvest runs from `mining`, and everybody
       * else's from `traffic`. `interpolatePosition` clamps at the end of a
       * flight, so a craft whose list has not been refetched does not vanish or
       * turn round — it SITS on its target, motionless, until something else
       * happens to refresh it.
       *
       * An omission here does not fail loudly. It renders a stopped world.
       */
      for (const key of [...LIVE_READS, ...baseReads()]) refreshForEvent(client, key);
    };

    /** Resolves early on abort, so a 30-second backoff cannot outlive the tab. */
    const pause = (ms: number): Promise<void> =>
      new Promise((resolve) => {
        if (controller.signal.aborted) { resolve(); return; }
        const onAbort = (): void => { clearTimeout(timer); resolve(); };
        const timer = setTimeout(() => {
          controller.signal.removeEventListener('abort', onAbort);
          resolve();
        }, ms);
        controller.signal.addEventListener('abort', onAbort, { once: true });
      });

    /** Hidden: until shown. Shown: until focused, or a minute has passed. Abort ends it. */
    const resumeAfterSuperseded = (): Promise<void> =>
      new Promise((resolve) => {
        const resume = (): void => {
          if (!controller.signal.aborted && !isAppActive()) return;
          clearTimeout(timer);
          stopWatching();
          window.removeEventListener('focus', resume);
          controller.signal.removeEventListener('abort', resume);
          resolve();
        };
        const timer = setTimeout(resume, SUPERSEDED_RETRY_MS);
        const stopWatching = watchAppActivity(resume);
        window.addEventListener('focus', resume);
        controller.signal.addEventListener('abort', resume, { once: true });
      });

    void (async () => {
      let attempt = 0;
      let hasOpened = false;
      while (!controller.signal.aborted) {
        const openedAt = Date.now();
        try {
          await api.stream(refresh, controller.signal, () => {
            setChannelLive(true);
            // Cold-start queries and this subscription mount concurrently. An
            // event can commit after a query's snapshot but before the stream is
            // attached, so the first open needs a catch-up pass just as surely as
            // a reconnect. Do it immediately; later opens retain jitter so a
            // deployment does not make every client refetch in the same instant.
            if (hasOpened) scheduleReconnectResync();
            else {
              hasOpened = true;
              resync();
            }
          }, { trafficWake: true });
        } catch {
          // Fall through: a connection that threw and one that closed instantly
          // are the same problem, and both are counted below.
        }
        setChannelLive(false);
        setTrafficWake(false);
        // Its timer was armed for minutes: this read re-arms it for the five-second poll.
        // Taken down, there is nothing left to poll: `api.stream` returned because of it.
        if (trafficWoken.now && !stopping()) void refreshQueries(client, { queryKey: keys.traffic });
        trafficWoken.now = false;
        /**
         * A CLEAN CLOSE IS NOT PROOF THE CONNECTION WORKED.
         *
         * `attempt` was reset whenever `stream()` returned normally, which is what
         * a proxy closing the socket the moment it is opened also looks like. The
         * backoff then never grew and the client hammered the server roughly twice
         * a second, per tab, forever. Only a connection that actually held for a
         * while has earned a reset.
         */
        if (lastClose.superseded) {
          lastClose.superseded = false;
          attempt = 0;
          await resumeAfterSuperseded();
          continue;
        }
        attempt = Date.now() - openedAt > HEALTHY_MS ? 0 : attempt + 1;
        await pause(backoffMs(attempt));
      }
    })();

    return () => {
      controller.abort();
      cancelEventRefreshes(client);
      setChannelLive(false);
      setTrafficWake(false);
      window.removeEventListener('astera:placement-changed', onPlacementChanged);
      if (reconnectResyncTimer !== null) clearTimeout(reconnectResyncTimer);
      if (lifecycleResyncTimer !== null) clearTimeout(lifecycleResyncTimer);
      if (trafficConsistencyTimer !== null) clearTimeout(trafficConsistencyTimer);
      stopActivity();
      window.removeEventListener('pageshow', onPageShow);
      stopNetwork();
      shard.cancel();
    };
  }, [api, client, enabled, onRollover]);
}
