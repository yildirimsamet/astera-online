import { haptic } from '../lib/haptics.js';
import { useBaseGame } from '../v2base/baseGame.js';
import { isStarterMode } from '../starter/transport.js';
import { firstTimeOnly } from '../starter/vesselAnalytics.js';
import type { ChatMedia } from '@astera/rules';
import { noteMaintenanceWindow } from '../platform/maintenanceGate.js';
import { refreshQueries } from './refreshQueries.js';
import { playSound } from '../lib/sound.js';
import { ApiError, type MaintenanceAction, type MaintenanceSelection, type RepairRequest } from './client.js';
import type { CosmeticCategory, CosmeticId, HonorBenefitTier, MobileHullId, StoreItemId } from '@astera/rules';
import type { CapsuleCounts } from '@astera/rules/base2d';
import { CHALLENGE } from '@astera/rules/siege2d';
import { useEffect, useMemo, useRef } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type MutationFunctionContext,
  type QueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import { TRAFFIC, baseApplies, engagementEndsAt, isScenarioActive } from '@astera/rules';
import type { ChatLanguage, MissionPace, ReactionEmoji, TransferReturnPlan, WorldBody } from '@astera/rules';
import type {
  Fleet,
  Resources,
  BuildingId,
  HullId,
  InstrumentId,
  ResearchProjectId,
  SatelliteId,
  PlanetSkinId,
  SensorSphere,
} from '@astera/rules';
import type { z } from 'zod';
import type {
  CapsuleIdView,
  ClanChatPage,
  ChatPage,
  DmPage,
  AnnouncementsPage,
  Contact,
  MiningFieldView,
  MiningLaunchResult,
  MiningRecallResult,
  MiningRun,
  MiningStatusView,
  MiningView,
  PendingThread,
  PlanetView,
  PlanetsView,
  SeasonInfo,
  notificationsSchema,
  FeedbackKind,
  ClanWar, GalaxyView, NewcomerScenario } from './schemas.js';
import type { ClanAidInput, FlightRecallInput, IntergalacticConvoyLaunchInput, MonumentRecallSelection, MonumentSendInput } from './client.js';
import { useApi } from './context.js';
import { keys } from './keys.js';
import { latestPlanetSnapshot, markPlanetPrediction, readPlanetSnapshot, settlePlanetPrediction, takeDeferredPlanetRead } from './planetCache.js';
import { planetReads } from './planetReads.js';
import { NET_MS, safetyNetMs, trafficPollMs } from './liveChannel.js';
import { CONTACT_WINDOW_SETTLE_OFFSETS } from '../session/arrivalTiming.js';
import { readIntelSnapshot } from './sightCache.js';
import { CHAT_READ_COALESCE_MS, coalesceLatest } from './coalesceLatest.js';
import { serverNow } from '../lib/clock.js';
import { useReferrals } from '../v2base/invites/useReferrals.js';
import { dailyRefetchDelay } from '../lib/dailyQuests.js';
import { worksAt } from '../lib/projection.js';
import {
  predictBuild,
  predictCollect,
  predictInstrument,
  predictResearch,
  predictSatellite,
  predictUpgrade,
} from '../lib/predict.js';
import { useWorld } from './world.js';
import { nextCrossing } from '../galaxy/crossing.js';
import { setBaseSeason, setMonumentHonorees } from '../i18n/names.js';
import { currentLanguage } from '../i18n/index.js';

/**
 * Re-exported so the fifteen call sites that read `keys` from here keep working.
 * It lives in `keys.ts` now — see that file for why it had to leave this one.
 */
export { keys };

type NotificationList = z.infer<typeof notificationsSchema>;


/**
 * READ POLICY — a galaxy that is LIVE, not one that is correct on request. D53.
 *
 * THREE MECHANISMS, IN ORDER OF PRECISION, and the shortest one is not the timer.
 *
 *   1. THE INSTANT THE PAYLOAD ALREADY NAMES. Every flight carries its own arrival,
 *      so nothing is ever polled for to find out when it lands — `useArrivals` and
 *      `useRefetchOnArrival` simply wake up on it.
 *   2. THE STREAM. Anything that happens to THIS commander arrives immediately, and
 *      since D53 so does anything that happens IN THIS GALAXY — a neighbour's fleet
 *      leaving, a rival's Prospector going out, a raid resolving, a world growing.
 *      That second family is the one no event could ever announce before, and it is
 *      what made the disc read as a photograph: a player sitting on the galaxy was
 *      looking at a world up to thirty seconds old and could not tell.
 *   3. THE TIMER, which is now a SAFETY NET and nothing else. It is what runs the
 *      galaxy if the live channel is down — a proxy that dropped the socket, a
 *      restart, a phone that lost signal and has not reconnected. Sixty seconds
 *      across the board, because a net is meant to be under the thing, not to be
 *      the thing.
 *
 * The policy used to be "anything that can change because of somebody else carries
 * a timer, and the timer is as short as the thing it watches deserves" — twenty
 * seconds on `traffic`, thirty on `mining` and `galaxy`. That bought liveness with
 * a poll from every client forever, whether or not anything had happened, and it
 * still could not do better than its own interval. The broadcast is both faster
 * and cheaper: at 300 commanders the old floor would be nine hundred requests a
 * minute standing still, and the new one is three hundred plus one burst per real event.
 *
 * `/health` reports whether the live channel is actually up, because a dead bus and
 * a quiet galaxy look identical from the outside and only one of them is fine.
 *
 * `READ` is what is left: the surfaces that only change because YOU changed them,
 * where an event or a mutation is genuinely the whole story.
 */

/*
 * `safetyNetMs` (`liveChannel.ts`) is for a read that a broadcast keeps live: it polls
 * only because the channel might have missed something. A read whose figure drifts
 * with no moment the server could announce polls at `NET_MS` however healthy the
 * channel is, because for it the timer is the mechanism.
 */
/** SSE is primary; this only heals a missed global event after a broken connection. */
const ANNOUNCEMENT_FALLBACK_MS = 5 * 60_000;
/**
 * Coming back to the tab is the event stream's lifecycle pass (`useEventStream`), so
 * live reads do not also refetch on focus: the two together sent every read twice.
 */
const READ = { staleTime: 15_000 } as const;

/**
 * The galaxy's clock — and, since D60, how many people are in it.
 *
 * FIVE MINUTES WAS RIGHT WHILE THIS PAYLOAD WAS STATIC. The seed, the shard and
 * `endsAt` do not move, so nothing here needed asking for often. `online` does
 * move, and it is counted over a five-minute window on the server — so a
 * five-minute cache on top of it put a figure on the disc that could be ten
 * minutes behind the galaxy. On a real-time game (D63) that is the one number on
 * screen that must not be stale.
 *
 * A minute costs one small request and makes the count honest.
 *
 * AND A `staleTime` ALONE NEVER ASKS AGAIN. That was the bug the paragraph above
 * describes and did not fix: staleness only decides whether a refetch that is
 * already happening may be served from cache, so with nothing to trigger one this
 * query was fetched on mount and then never again. The disc read the population
 * of the galaxy at the moment the tab was opened, for as long as it stayed open,
 * and a manual reload was the only way to move it — which is exactly how it was
 * reported.
 *
 * IT IS THE ONE READ WHERE THE TIMER IS THE MECHANISM AND NOT THE NET. Everything
 * else on this screen is refetched from a broadcast, because everything else
 * changes at a MOMENT the server can point at. Presence has no such moment:
 * `lastActiveAt` is stamped at most once a minute per commander (see
 * `services/presence.ts`) and the count is a five-minute trailing window, so
 * nobody arrives and nobody leaves — the figure simply drifts. Broadcasting it
 * would mean a shard event per commander per minute, three hundred a minute on a
 * full galaxy, to move a number in a corner. `SHARD` events that refetch this
 * payload (a rollover) still do, and they still should.
 */
export function useSeason() {
  const api = useApi();
  return useQuery({
    queryKey: keys.season,
    queryFn: async () => {
      const season = await api.season();
      // Every surface names a monument through `monumentName`; it learns last season's eight here.
      setMonumentHonorees(season.monumentHonorees ?? []);
      setBaseSeason(baseApplies(season.rulesetVersion ?? 0));
      return season;
    },
    staleTime: NET_MS,
    refetchInterval: NET_MS,
    refetchOnWindowFocus: true,
  });
}

/** Shared between the dossier and dispatch; the server supplies coarse guidance only. */
export function useHonorTarget(planetId: string | null) {
  const api = useApi();
  return useQuery({ queryKey: keys.honorTarget(planetId ?? ''), enabled: planetId !== null,
    queryFn: () => {
      if (planetId === null) throw new Error('Missing Honor target');
      return api.honorTarget(planetId);
    }, staleTime: 5_000, refetchInterval: 30_000 });
}

/** Active-only event state; lifecycle SSE is primary and this interval heals a missed event. */
export function useGalaxyEvents() {
  const api = useApi();
  return useQuery({
    queryKey: keys.galaxyEvents,
    queryFn: api.galaxyEvents,
    staleTime: NET_MS,
    refetchInterval: safetyNetMs,
  });
}

/**
 * The next planned maintenance window (F0.9), for the Now line a day ahead. A slow
 * poll: a window is planned at least a day out. The gate keeps the last answer so a
 * lost server inside the window reads as the maintenance it is.
 */
export function useMaintenanceNotice() {
  const api = useApi();
  return useQuery({
    queryKey: keys.maintenance,
    queryFn: async () => {
      const notice = await api.maintenanceNotice();
      noteMaintenanceWindow(notice.window);
      return notice;
    },
    staleTime: 10 * 60_000,
    refetchInterval: 10 * 60_000,
  });
}

/**
 * The galaxies and how full they are. D21.
 *
 * The numbers on this screen — worlds taken, commanders in game — change because
 * of somebody else while you sit looking at them, and a player choosing where to
 * spend two weeks is entitled to a live figure. It stops the moment they are
 * placed, because this query is only mounted by the landing and server screens.
 *
 * This used to claim to be the only read in the codebase with a timer on it, and
 * the only place a poll was right. Five reads poll now, for the reason the policy
 * above gives, and the note directly under this one was the first to break the
 * rule it was quoting.
 *
 * It is still the only read that works signed OUT: the landing page shows the
 * population before anyone has an account.
 */
export function useServers() {
  const api = useApi();
  return useQuery({
    queryKey: keys.servers,
    queryFn: api.servers,
    staleTime: 10_000,
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
  });
}

export function usePlanet() {
  const api = useApi();
  const client = useQueryClient();
  const { activePlanetId } = useWorld();
  const key = activePlanetId ? keys.planetById(activePlanetId) : keys.planet;
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) => readPlanetSnapshot(client, key, () => planetReads(api).world(activePlanetId ?? undefined, signal)),
    ...READ,
  });
}

/**
 * THE DISC ITSELF — and the most expensive read in the game.
 *
 * It carries three things that change because of SOMEBODY ELSE: how developed each
 * world is (the silhouette), what hardware is in its orbit, and — the expensive
 * one — the telescope reading on every world the caller watches. Under the old
 * policy it polled at thirty seconds and a commander sitting on the galaxy read a
 * neighbour's fleet as HOME long after it left, labelled `live`, which is the
 * single most valuable fact in the game stated wrongly with full confidence.
 *
 * It is now driven by `shard:world`, which the server publishes ONLY when a
 * world's public shape actually changed — a Core crossing a tier boundary, a
 * satellite going up. A flight does not touch this payload and does not refetch
 * it, which is why the broadcast is cheaper than the poll it replaced despite
 * being faster.
 *
 * Refetching more often is safe here precisely because of the fog rule that looks
 * like it should forbid it: a telescope read is seeded per `(watchId, timeWindow)`,
 * so asking again inside the same window returns the same answer and a refresh
 * cannot buy a confirmation. The write it provokes — `readTelescopes` stamps
 * `lastConfirmedAt` — is throttled to a quarter of a minute on the server, which
 * caps it whatever the client does.
 */
export function useGalaxy() {
  const api = useApi();
  return useQuery({
    queryKey: keys.galaxy,
    queryFn: api.galaxy,
    staleTime: 15_000,
    refetchInterval: safetyNetMs,
  });
}

export function useSkins() {
  const api = useApi();
  return useQuery({
    queryKey: keys.skins,
    queryFn: api.skins,
    staleTime: 15_000,
    refetchInterval: safetyNetMs,
    refetchOnWindowFocus: true,
  });
}

export function useSkinShop() {
  const api = useApi();
  return useQuery({ queryKey: keys.skinShop, queryFn: api.skinShop, staleTime: 30_000, refetchOnWindowFocus: true });
}

export function useSkinPricing() {
  const api = useApi();
  return useQuery({ queryKey: keys.skinPricing, queryFn: api.skinPricing, staleTime: 60_000, refetchOnWindowFocus: true });
}

export function usePurchaseSkin() {
  const api = useApi();
  return useMutation({ mutationFn: (itemId: PlanetSkinId | 'bundle') => api.purchaseSkin(itemId) });
}

export function usePolarShop() {
  const api = useApi();
  return useQuery({ queryKey: keys.polarShop, queryFn: api.polarShop, staleTime: 30_000, refetchOnWindowFocus: true });
}

export function usePolarPricing() {
  const api = useApi();
  return useQuery({ queryKey: keys.polarPricing, queryFn: api.polarPricing,
    staleTime: 60_000, refetchOnWindowFocus: true });
}

export function usePurchasePolarSkin() {
  const api = useApi();
  return useMutation({ mutationFn: (itemId: StoreItemId) => api.purchasePolarSkin(itemId) });
}

export function useShopierShop() {
  const api = useApi();
  return useQuery({ queryKey: keys.shopierShop, queryFn: api.shopierShop, staleTime: 30_000, refetchOnWindowFocus: true });
}

export function useOpenShopierCheckout() {
  const api = useApi();
  return useMutation({ mutationFn: (itemId: StoreItemId) => api.shopierCheckout(itemId) });
}

/**
 * THE PAID PACKS WAITING TO BE CELEBRATED (owner 2026-12-23): asked for as the game opens and when the server says one arrived
 * (`private:purchase`). The base is read again before they are handed on, so the counter under the delivery already holds them.
 */
export function useGemPurchases() {
  const api = useApi();
  const qc = useQueryClient();
  return useQuery({
    queryKey: keys.v2GemPurchases,
    queryFn: async () => {
      const { purchases } = await api.v2GemPurchases();
      if (purchases.length > 0) await qc.refetchQueries({ queryKey: keys.v2Base });
      return purchases;
    },
    staleTime: Infinity,
  });
}

export function useSeeGemPurchases() {
  const api = useApi();
  return useMutation({ mutationFn: (ids: readonly number[]) => api.v2SeeGemPurchases(ids), retry: 2 });
}

/**
 * The weekly challenge (C3): one read, shared by its button, its screen and the champions' marks, and asked for again as
 * the week ends and when the ended one is final, which brings its rewards and champions. Past its end the server may still
 * be turning the week, so a stale answer is asked about again slowly.
 */
export function useChallenge(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: keys.v2Challenge,
    queryFn: () => api.v2Challenge(),
    enabled,
    staleTime: 60_000,
    refetchInterval: ({ state }) => {
      if (!state.data) return false;
      const now = serverNow(), left = Date.parse(state.data.endsAt) - now;
      // The clock is an estimate, good to a second, and a read can fail: until one lands well past the final mark, it is owed.
      const final = Date.parse(state.data.startsAt) + CHALLENGE.finalMs + 5_000, readAt = state.dataUpdatedAt + now - Date.now();
      if (left <= 0 || (readAt < final && now >= final)) return NET_MS;
      return (readAt < final ? final - now : left) + 500;
    },
    refetchIntervalInBackground: true,
  });
}

/** The place (1 to 3) a commander took in the last finished challenge week, or null. It rides on the shared read and asks for nothing itself again. */
export function useChampionRank(playerId: string, enabled = true): number | null {
  const api = useApi();
  return useQuery({
    queryKey: keys.v2Challenge,
    queryFn: () => api.v2Challenge(),
    enabled,
    staleTime: Infinity,
    retryOnMount: false,
    select: (view) => view.champions.find((c) => c.playerId === playerId)?.rank ?? null,
  }).data ?? null;
}

/** Take a finished week's gems. A lost answer may have paid: the balance and the list of rewards are read again either way. */
export function useClaimChallenge() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (week: number) => api.v2ClaimChallenge(week),
    networkMode: 'always',
    // Not waited for: the gems are held back from the counter as they are announced, before the new balance is read.
    onSettled: () => { for (const queryKey of [keys.v2Base, keys.v2Challenge]) void qc.invalidateQueries({ queryKey }); },
  });
}

/** A look for gems (owner 2026-12-24). It answers once the looks and the balance are read again, so the press ends on an owned look. */
export function useBuySkinWithGems() {
  const api = useApi();
  const qc = useQueryClient();
  const reread = () => Promise.all([qc.invalidateQueries({ queryKey: keys.skins }), qc.invalidateQueries({ queryKey: keys.v2Base })]);
  return useMutation({
    mutationFn: ({ itemId, price }: { itemId: CosmeticId | 'bundle'; price: number }) => api.v2BuySkin(itemId, price),
    // Without a network it fails now; the default would keep the order and spend the gems whenever the line came back.
    networkMode: 'always',
    onSuccess: reread,
    // A lost answer may already have paid: the shelf must say what the server holds.
    onError: () => { void reread(); },
  });
}

export function useSyncRevenueCat() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.syncRevenueCat(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.skins });
      void qc.invalidateQueries({ queryKey: keys.v2Base });
      void qc.invalidateQueries({ queryKey: keys.v2GemPurchases });
    },
  });
}

export function useShopierQueue() {
  const api = useApi();
  return useQuery({ queryKey: keys.shopierQueue, queryFn: api.shopierQueue, staleTime: 10_000 });
}

/** Every operator action ends in a fresh queue: the row moves, and the server says where. */
export function useShopierAction() {
  const api = useApi();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (action: { kind: 'grant'; orderId: string; username: string } | { kind: 'dismiss' | 'revoke'; orderId: string }) =>
      action.kind === 'grant' ? api.shopierGrant(action.orderId, action.username)
        : action.kind === 'dismiss' ? api.shopierDismiss(action.orderId) : api.shopierRevoke(action.orderId),
    onSettled: () => cache.invalidateQueries({ queryKey: keys.shopierQueue }),
  });
}

export function useShopierSync() {
  const api = useApi();
  const cache = useQueryClient();
  return useMutation({ mutationFn: () => api.shopierSync(), onSettled: () => cache.invalidateQueries({ queryKey: keys.shopierQueue }) });
}

export function useEquipCosmetic() {
  const api = useApi();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ category, cosmeticId, hull }: { category: CosmeticCategory; cosmeticId: CosmeticId | null; hull?: MobileHullId }) => api.equipCosmetic(category, cosmeticId, hull),
    onSuccess: async () => {
      await Promise.all([refreshQueries(cache, { queryKey: keys.skins }), refreshQueries(cache, { queryKey: keys.galaxy })]);
    },
  });
}

export function useEquipSkin() {
  const api = useApi();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ planetId, skinId }: { planetId: string; skinId: PlanetSkinId | null }) =>
      api.equipSkin(planetId, skinId),
    onSuccess: async () => {
      await Promise.all([
        refreshQueries(cache, { queryKey: keys.skins }),
        refreshQueries(cache, { queryKey: keys.galaxy }),
        refreshQueries(cache, { queryKey: keys.planet }),
        refreshQueries(cache, { queryKey: keys.leaderboard }),
      ]);
    },
  });
}

export function useIntel() {
  const api = useApi();
  const client = useQueryClient();
  return useQuery({
    queryKey: keys.intel,
    queryFn: () => readIntelSnapshot(client, api.intel),
    ...READ,
    // Telescope uncertainty and ages move with time even in a quiet galaxy.
    refetchInterval: NET_MS,
  });
}

/**
 * What is still in flight — yours, and what is coming for you.
 *
 * Untouched by D53, and deliberately: everything on this payload is about the
 * caller, so the PLAYER stream already carries it. A radar warning fires
 * server-side at `arriveAt − lead` and writes a notification, which is an event
 * addressed to this commander and arrives immediately.
 *
 * The interval is the same net as everywhere else, and it is why the number did
 * not have to move: sixty seconds was already the right answer for a read whose
 * every real change is announced.
 */
export function usePending(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: keys.pending,
    queryFn: api.pending,
    enabled,
    staleTime: 30_000,
    refetchInterval: safetyNetMs,
  });
}

/**
 * EVERYBODY ELSE'S CRAFT — and the read the broadcast was built for. D53.
 *
 * This is the payload that says the galaxy is inhabited: every fleet, probe, drill
 * and salvage run in the air that is not yours. Until D53 nothing could announce
 * any of it — the stream fired only for what happened TO YOU, and a neighbour
 * raiding somebody else is by definition not that — so it arrived on a poll.
 *
 * The poll went from sixty seconds to twenty for exactly this reason, and twenty
 * was still wrong in the way that matters: a player opens the game, looks at a
 * galaxy where three fleets are in the air, and sees an empty disc for up to a
 * third of a minute. `KNOWN RISKS` puts "the galaxy feels empty" near the top of
 * what kills this game, and any interval at all manufactures some of it.
 *
 * Now a launch and an arrival are both broadcast to the shard the instant they
 * commit, and this refetches within a quarter of a second of either. The interval
 * left behind is the net under a dead channel, not the mechanism.
 */
/**
 * AND IT IS THE ONE READ WHOSE INTERVAL IS NOT A SAFETY NET.
 *
 * Every other payload here polls at `safetyNetMs` because the live channel might
 * have missed something. Traffic has a second job that no event can do for it.
 *
 * Under the three-zone model a craft OUTSIDE the caller's circles is not in this
 * payload at all — that is the point of `NONE`. So when it crosses in, the client
 * holds no record to solve a crossing instant from: `useContactWindows` can only
 * arm boundaries for craft it already has. A launch inside the circles is covered
 * (`shard:launch` fires, up to about six seconds late in a busy galaxy, and the craft
 * is in the payload from its first instant, now that the departure shroud is gone);
 * a craft arriving from outside is not.
 *
 * The server cannot announce it either, and deliberately: "something will enter
 * your radar in twelve seconds" is advance warning no radar operator has, and
 * publishing it would be a new leak in place of a fixed one.
 *
 * IT IS THE SAME FIGURE THE SERVER FLOORS A PUBLISHED WINDOW AT, and that is why
 * it is imported rather than typed here. The server's floor exists so a craft
 * never freezes between reads — "one refetch" — and it used to be a flat sixty
 * seconds written on the other side of the wire from the interval it described.
 * They drifted, and every probe in the game published its destination. One number.
 *
 * It is CHEAPER than it looks: the payload shrank when the zones landed — it used
 * to carry every craft in the galaxy as an anonymous return and now carries only
 * what the caller can actually see — and the snapshot behind it is built once per
 * shard and shared across every commander on the replica.
 */
const TRAFFIC_MS = TRAFFIC.refreshMs;

export function useTraffic() {
  const api = useApi();
  return useQuery({
    queryKey: keys.traffic,
    queryFn: api.traffic,
    staleTime: TRAFFIC_MS,
    // While the stream is open the server asks this on the same clock, and says when it moved.
    refetchInterval: trafficPollMs,
  });
}

/**
 * The caller's discovered asteroid field, public wreckage, and mining state. D19, D32.
 *
 * A run starting, turning for home or landing is broadcast to the shard, and so is
 * a battle — which is what puts a debris field on this payload. So the two
 * contested things here, the rock and the wreck, are both live now.
 *
 * Asteroid discovery/expiry has no actor to broadcast. The server therefore names
 * the exact next field change, and `useAsteroidFieldWake` refreshes at that instant;
 * ordinary events and reconnect/focus resync cover all state-changing paths.
 */
export function mergeMiningViews(
  field: MiningFieldView | undefined,
  status: MiningStatusView | undefined,
): MiningView | undefined {
  if (!field || !status) return undefined;
  const isotopeById = new Map(
    status.isotopes.map((rock) => [rock.id, rock.deuteriumShare]),
  );
  return {
    ...status,
    asteroids: field.asteroids.map((asteroid) => ({
      ...asteroid,
      // The anomaly signature is visible once the rock itself is discovered; the
      // research-gated response only adds its composition. OR also tolerates the two split requests landing from
      // adjacent snapshots without ever downgrading information already shown.
      isotopeRich: asteroid.isotopeRich || isotopeById.has(asteroid.id),
      deuteriumShare: isotopeById.get(asteroid.id) ?? asteroid.deuteriumShare ?? null,
    })),
    debris: field.debris,
    nextFieldChangeAt: field.nextFieldChangeAt,
  };
}

/**
 * Preserve either independently fetched half on the canvas when the other read
 * fails. Launch calculations still require the complete merged view; no missing
 * private values are replaced with invented zeroes.
 */
export function miningSceneData(
  field: MiningFieldView | undefined,
  status: MiningStatusView | undefined,
): {
  asteroids: MiningFieldView['asteroids'];
  debris: MiningFieldView['debris'];
  runs: MiningStatusView['runs'];
  mining: MiningView | undefined;
} {
  return {
    asteroids: field?.asteroids ?? [],
    debris: field?.debris ?? [],
    runs: status?.runs ?? [],
    mining: mergeMiningViews(field, status),
  };
}

export const FIELD_WAKE_GRACE_MS = 250;

/** Wake once at the exact discovery/expiry instant named by the server. */
export function useAsteroidFieldWake(at: Date | null | undefined): void {
  const client = useQueryClient();
  const firedAt = useRef<number | null>(null);
  const instant = at?.getTime();
  useEffect(() => {
    if (instant === undefined || firedAt.current === instant) return;
    const timer = window.setTimeout(() => {
      firedAt.current = instant;
      void refreshQueries(client, { queryKey: keys.miningField });
    }, Math.max(0, instant - serverNow()) + FIELD_WAKE_GRACE_MS);
    return () => { window.clearTimeout(timer); };
  }, [client, instant]);
}

export function useMining() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const field = useQuery({
    queryKey: keys.miningField,
    queryFn: api.miningField,
    staleTime: 15_000,
    refetchInterval: safetyNetMs,
  });
  const status = useQuery({
    queryKey: activePlanetId ? keys.miningStatusById(activePlanetId) : keys.miningStatus,
    queryFn: ({ signal }) => api.miningStatus(activePlanetId ?? undefined, { signal }),
    staleTime: 15_000,
    refetchInterval: safetyNetMs,
  });
  useAsteroidFieldWake(field.data?.nextFieldChangeAt);
  const data = useMemo(
    () => mergeMiningViews(field.data, status.data),
    [field.data, status.data],
  );
  return {
    ...status,
    data,
    fieldData: field.data,
    statusData: status.data,
    isPending: field.isPending || status.isPending,
    isError: field.isError || status.isError,
    error: status.error ?? field.error,
    refetch: async () => Promise.all([field.refetch(), status.refetch()]),
  };
}

export function useReports() {
  const api = useApi();
  return useQuery({ queryKey: keys.reports, queryFn: api.reports, ...READ });
}

/**
 * WHAT THE GAME OWES YOU, AND THE ONE READ THAT DOES NOT NEED A TIMER.
 *
 * Progress moves when YOU act or when a scheduled result lands. Mission launch
 * mutations invalidate this query for the probe and raid chains, and private
 * reward events reach the commander's other open devices. The event stream also
 * refreshes completed construction, raids, mining and salvage. `READ` needs no polling.
 *
 * A hand-written `SOCIAL` grant publishes a private reward event for an online
 * commander; focus and stream reconnection also resync after any missed event.
 */
export function useRewards(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.rewards, queryFn: api.rewards, enabled, ...READ });
}

/**
 * TAKE ONE TIER. Answers with both surfaces it moved, so neither refetches.
 *
 * NOT PREDICTED, and that is the rule rather than an omission: an optimistic
 * predictor DECLINES whenever the answer is not certain (D53), and this one is
 * not. The server re-counts progress under the planet lock and can legitimately
 * refuse a tier this client believes is claimable — a second tab took it, a run
 * this phone has not heard about yet. The flicker of a reward un-happening is
 * exactly the failure D53 forbids, and the round trip it would save is one the
 * player is already watching a number count up through.
 */
export function useClaimReward() {
  const api = useApi();
  const client = useQueryClient();
  const { capitalPlanetId } = useWorld();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const lane = usePlanetMutationLane(capitalPlanetId);
  return useMutation({
    mutationFn: (id: string) => api.claimReward(id),
    onMutate: lane.enter,
    onSuccess: async (result) => {
      // Both writes come out of one answer, so both need the same protection.
      await Promise.all([apply(result.planet), client.cancelQueries({ queryKey: keys.rewards })]);
      client.setQueryData(keys.rewards, result.rewards);
      // Wealth moved with the grant, and a store that just crossed a tier changes
      // this world's silhouette on everybody else's disc.
      invalidate(keys.leaderboard, keys.galaxy, keys.v2Base);
    },
    onSettled: (_data, _error, _id, turn) => { lane.leave(turn); },
  });
}

/**
 * GÜNLÜK GÖREVLER (owner, 2026-11-24): today's four quests, counted by the server from what was done today.
 * A launch, a landing or a private reward event refreshes it; a stale read costs one request when the panel opens.
 */
export function useDailyQuests(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: keys.dailyQuests, queryFn: api.dailyQuests, ...READ, enabled, retry: false,
    // The galaxy's daily key lives on this read, so the new day arrives by itself, just past the reset.
    refetchInterval: (query) => dailyRefetchDelay(query.state.data?.resetsAt, serverNow()),
  });
}

/** SENTEZ LABORATUVARI (plan 2026-11-24): the laboratory, its stock and the next storm. */
export function useSynthesis(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.synthesis, queryFn: api.synthesis, ...READ, retry: false, enabled });
}

/** The capsules a launch may wear, or null where the galaxy has no laboratory (plan 2026-11-24 §3.5). */
export function useCapsuleStock() {
  const season = useSeason();
  const synthesis = useSynthesis(season.data?.features?.synthesis === true);
  return synthesis.data?.enabled ? synthesis.data.capsules : null;
}

/** Start or cancel a batch: the laboratory and the capital that paid, out of one answer. */
export function useSynthesisOrder() {
  const api = useApi();
  const client = useQueryClient();
  const { capitalPlanetId } = useWorld();
  const apply = useApplyPlanet();
  const lane = usePlanetMutationLane(capitalPlanetId);
  return useMutation({
    mutationFn: (order: { kind: 'start'; capsuleId: CapsuleIdView; quantity: number } | { kind: 'cancel' }) =>
      order.kind === 'start' ? api.startSynthesis(order.capsuleId, order.quantity) : api.cancelSynthesis(),
    onMutate: lane.enter,
    onSuccess: async (result) => {
      await Promise.all([apply(result.planet), client.cancelQueries({ queryKey: keys.synthesis })]);
      client.setQueryData(keys.synthesis, result.synthesis);
    },
    onSettled: (_data, _error, _order, turn) => { lane.leave(turn); },
  });
}

/** Take one purse: the same two writes as a reward claim — the panel and the capital — out of one answer. */
export function useClaimDailyQuest() {
  const api = useApi();
  const client = useQueryClient();
  const { capitalPlanetId } = useWorld();
  const baseGame = useBaseGame() !== null;
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const lane = usePlanetMutationLane(capitalPlanetId);
  return useMutation({
    mutationFn: (id: string) => api.claimDailyQuest(id),
    onMutate: lane.enter,
    onSuccess: async (result) => {
      await Promise.all([apply(result.planet), client.cancelQueries({ queryKey: keys.dailyQuests })]);
      client.setQueryData(keys.dailyQuests, result.quests);
      if (baseGame) invalidate(keys.v2Base); else invalidate(keys.leaderboard, keys.galaxy);
    },
    // Taken on another screen, or its day is over: the list says how it stands.
    onError: () => { if (baseGame) invalidate(keys.dailyQuests); },
    onSettled: (_data, _error, _id, turn) => { lane.leave(turn); },
  });
}

/** Every waiting tier in one move (plan 2026-11-06 §7.1 R4): the same two writes as a single claim. */
export function useClaimAllRewards() {
  const api = useApi();
  const client = useQueryClient();
  const { capitalPlanetId } = useWorld();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const lane = usePlanetMutationLane(capitalPlanetId);
  return useMutation({
    mutationFn: () => api.claimAllRewards(),
    onMutate: lane.enter,
    onSuccess: async (result) => {
      await Promise.all([apply(result.planet), client.cancelQueries({ queryKey: keys.rewards })]);
      client.setQueryData(keys.rewards, result.rewards);
      invalidate(keys.leaderboard, keys.galaxy, keys.v2Base);
    },
    onSettled: (_data, _error, _variables, turn) => { lane.leave(turn); },
  });
}

export function useLeaderboard(enabled = true, ranking: 'HONOR' | 'DOMINION' = 'HONOR') {
  const api = useApi();
  return useQuery({
    queryKey: ranking === 'HONOR' ? keys.leaderboard : [...keys.leaderboard, ranking],
    queryFn: ranking === 'HONOR' ? api.honorLeaderboard : api.leaderboard,
    staleTime: 60_000,
    enabled,
  });
}

export function useSeasonArchive(enabled = true) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.seasonArchive,
    queryFn: ({ pageParam }) => api.seasonArchive(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function useArchivedLeaderboard(seasonId: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: seasonId === null ? ['season-archive', 'leaderboard', 'none'] : keys.archivedLeaderboard(seasonId),
    queryFn: () => api.archivedLeaderboard(seasonId ?? ''),
    // Frozen gameplay is immutable, but account deletion can remove old identity.
    // A bounded cache plus focus refetch prevents a deleted name living forever.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    enabled: seasonId !== null,
  });
}

export function useSeasonCommanderProfile(resultId: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: resultId === null ? ['season-archive', 'profile', 'none'] : keys.seasonCommanderProfile(resultId),
    queryFn: () => api.seasonCommanderProfile(resultId ?? ''),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    enabled: resultId !== null,
  });
}

/* ── clans ─────────────────────────────────────────────────── */

export function useClanBadge(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.clanBadge, queryFn: api.clanBadge, enabled, ...READ });
}

export function useClanHome(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.clanHome, queryFn: api.clanHome, enabled, ...READ });
}

export function useClanStrength(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: keys.clanStrength,
    queryFn: api.clanStrength,
    enabled,
    ...READ,
    // Another member can build or lose ships without producing a private event
    // for this commander. The query exists only while this tab is visible, so a
    // one-minute safety refresh keeps the shared total honest at bounded cost.
    refetchInterval: NET_MS,
  });
}

export function useClanDirectory(search: string, enabled = true) {
  const api = useApi();
  const normalised = search.trim();
  return useInfiniteQuery({
    queryKey: keys.clanDirectory(normalised),
    queryFn: ({ pageParam }) => api.clans(normalised, pageParam, 30),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((total, page) => total + page.clans.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
    enabled,
    staleTime: 30_000,
  });
}

/**
 * ONE CLAN'S PUBLIC PROFILE, INCLUDING WHO IS IN IT. D183.
 *
 * Read only while a profile is open — `enabled` is the sheet — because a roster
 * per row would be a request per row on a scrolling directory. Cached like the
 * directory itself: a clan's membership moves in hours, not in seconds.
 */
export function useClanProfile(clanId: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: keys.clanProfile(clanId ?? ''),
    queryFn: () => api.clan(clanId!),
    enabled: clanId !== null,
    staleTime: 30_000,
  });
}

/** New Commander 7 Days: the next box. Its readiness is read off `readyAt`, so a slow refresh is enough. */
export function useWelcome(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.welcome, queryFn: api.welcome, staleTime: 60_000, enabled });
}

/** What the gift icon counts: the goal tiers waiting, and the welcome week's box when it is ready. */
export function useGoalRewardsWaiting(): number {
  const tiers = useRewards().data?.claimable ?? 0;
  const welcome = useWelcome().data?.welcome;
  const box = welcome?.box != null && welcome.readyAt !== null && welcome.readyAt.getTime() <= serverNow() ? 1 : 0;
  return tiers + box;
}

export function useTrophyRoad(enabled = true) {
  const api = useApi();
  const baseGame = useBaseGame() !== null;
  return useQuery({
    queryKey: keys.v2TrophyRoad,
    queryFn: async () => {
      try {
        return await api.v2TrophyRoad();
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    enabled: enabled && baseGame && typeof api.v2TrophyRoad === 'function',
    staleTime: 30_000,
  });
}

export function useClaimTrophyStop() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (stop: number) => api.v2ClaimTrophyStop(stop),
    onSuccess: (result) => {
      client.setQueryData(keys.v2TrophyRoad, result.road);
      void client.invalidateQueries({ queryKey: keys.v2Base });
      void client.invalidateQueries({ queryKey: keys.planet });
      if (result.granted.cosmeticId) {
        void client.invalidateQueries({ queryKey: keys.skins });
        void client.invalidateQueries({ queryKey: keys.galaxy });
      }
    },
  });
}

export function useVictoryChest(enabled = true) {
  const api = useApi();
  const baseGame = useBaseGame() !== null;
  return useQuery({
    queryKey: keys.v2VictoryChest,
    queryFn: async () => {
      try {
        return await api.v2VictoryChest();
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    enabled: enabled && baseGame && typeof api.v2VictoryChest === 'function',
    staleTime: 30_000,
    refetchInterval: (query) => dailyRefetchDelay(query.state.data?.resetsAt, serverNow()),
  });
}

export function useClaimVictoryChest() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.v2ClaimVictoryChest(),
    onSuccess: (result) => {
      client.setQueryData(keys.v2VictoryChest, result.chest);
      void client.invalidateQueries({ queryKey: keys.v2Base });
      void client.invalidateQueries({ queryKey: keys.planet });
      void client.invalidateQueries({ queryKey: keys.ads });
    },
  });
}

/**
 * Everything waiting under Rewards, goals and daily purses alike: what the menu and the status bar mark. The
 * galaxy keeps the two apart (the gift counts goals, the daily key its own purses), so one waiting thing is never
 * counted by two neighbouring keys.
 */
export function useRewardsWaiting(): number {
  const trophyRoad = useTrophyRoad().data?.claimable ?? 0;
  const victoryChest = useVictoryChest().data?.state === 'claimable' ? 1 : 0;
  return useGoalRewardsWaiting() + (useDailyQuests().data?.claimable ?? 0) + (useReferrals().data?.claimable ?? 0) + trophyRoad + victoryChest;
}

/** What the galaxy's gift counts: all of it on the base game, all but the daily purses where those have their own key. */
export function useGiftWaiting(): number {
  const baseGame = useBaseGame() !== null;
  const daily = useDailyQuests().data?.claimable ?? 0;
  return useRewardsWaiting() - (baseGame ? 0 : daily);
}

/** Opens the next box; the store it fell into (the ship's or the capital's) is read again. */
export function useOpenWelcome() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.openWelcome(),
    onSuccess: (result) => {
      client.setQueryData(keys.welcome, { welcome: result.welcome });
      void client.invalidateQueries({ queryKey: keys.planet });
      void client.invalidateQueries({ queryKey: keys.v2Base });
      if (result.granted.cosmeticId) {
        void client.invalidateQueries({ queryKey: keys.skins });
        void client.invalidateQueries({ queryKey: keys.galaxy });
      }
    },
  });
}

/** The landing day's suggested clan (Faz 4.5); it changes in hours, so a minute's staleness is fine. */
export function useClanSuggestion(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.clanSuggestion, queryFn: api.clanSuggestion, enabled, staleTime: 60_000 });
}

export function useClanLeaderboard(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: keys.clanLeaderboard,
    queryFn: api.clanLeaderboard,
    enabled,
    staleTime: 30_000,
  });
}

export function useClanDepot(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.clanDepot, queryFn: api.clanDepot, enabled, ...READ });
}

export function useClanAid(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.clanAid, queryFn: api.clanAid, enabled, ...READ });
}

export function useClanWar(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.clanWar, queryFn: api.clanWar, enabled, ...READ });
}

/** F2 P6 Katkı Defteri: every current member's season for the clan. */
export function useClanLedger(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.clanLedger, queryFn: api.clanLedger, enabled, ...READ });
}

/** Native waves have indefinite HOLD, and distinct arrival, cargo and HP boundaries. */
export function useMonuments(enabled = true) {
  const api = useApi();
  const result = useQuery({ queryKey: keys.monuments, queryFn: api.monuments, enabled, ...READ, refetchInterval: safetyNetMs });
  const moments = useMemo(() => [
    ...(result.data?.waves.flatMap((wave) => [wave.arriveAt, wave.fillsAt, wave.nextLossAt, wave.fadeAt ?? null]) ?? []),
    ...(result.data?.probes.flatMap((probe) => [probe.arriveAt, probe.homeAt]) ?? []),
  ].flatMap((moment) => moment === null ? [] : [moment.getTime()]).sort((a, b) => a - b), [result.data]);
  useRefetchOnArrival(moments, [keys.monuments, keys.planet, keys.planets, keys.pending, keys.reports, keys.galaxy]);
  return result;
}

export function useUnknownSignals(enabled = true) {
  const api = useApi();
  const result = useQuery({ queryKey: keys.unknownSignals, queryFn: ({ signal }) => api.unknownSignals({ signal }), ...READ, refetchInterval: safetyNetMs, enabled });
  const moments = useMemo(() => (result.data?.signals ?? []).flatMap(signal =>
    signal.status === 'open' ? [signal.expiresAt.getTime()]
      : signal.status === 'outbound' && signal.arriveAt ? [signal.arriveAt.getTime()]
      : (signal.status === 'returning' || signal.status === 'recalled') && signal.returnAt ? [signal.returnAt.getTime()] : []).sort((a, b) => a - b), [result.data]);
  useRefetchOnArrival(moments, [keys.unknownSignals, keys.pending, keys.planet, keys.planets, keys.notifications, keys.skins]);
  return result;
}

export function useUnknownSignalActions() {
  const api = useApi();
  const invalidate = useInvalidator();
  const refresh = () => { invalidate(keys.unknownSignals, keys.pending, keys.planet, keys.planets, keys.notifications, keys.skins); };
  return {
    send: useMutation({ mutationFn: ({ id, originPlanetId, fleet, key }: { id: string; originPlanetId: string; fleet: Fleet; key: string }) =>
      api.dispatchUnknownSignal(id, originPlanetId, fleet, key), onSuccess: refresh }),
    recall: useMutation({ mutationFn: ({ id, key }: { id: string; key: string }) => api.recallUnknownSignal(id, key), onSuccess: refresh }),
  };
}

export function useUnknownSignalDetail(id: string | null, enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: [...keys.unknownSignals, id], queryFn: ({ signal }) => api.unknownSignal(id!, { signal }), enabled: enabled && id !== null, ...READ });
}

/** The base game's own signals (owner 2026-12-26). `retry: false`: a server from before them answers 404, and there are none. */
export function useBaseSignals(enabled = true) {
  const api = useApi();
  const result = useQuery({ queryKey: BASE_SIGNALS, queryFn: () => api.baseSignals(), ...READ, retry: false, enabled, refetchInterval: (query) => (query.state.status === 'error' ? false : safetyNetMs()) });
  const moments = useMemo(() => (result.data?.signals ?? []).flatMap((signal) => {
    const next = signal.status === 'open' ? signal.expiresAt : signal.status === 'outbound' ? signal.arriveAt : signal.returnAt;
    return next ? [next.getTime()] : [];
  }).sort((a, b) => a - b), [result.data]);
  useRefetchOnArrival(moments, SIGNAL_READS);
  return result;
}
const BASE_SIGNALS = [...keys.unknownSignals, 'base'] as const;
const SIGNAL_READS = [keys.unknownSignals, keys.pending, keys.planet, keys.planets, keys.notifications, keys.v2Base];

export function useBaseSignalActions() {
  const api = useApi();
  const invalidate = useInvalidator();
  // Refused too: whatever took the Prospector or the signal is what the screen should show.
  const onSettled = () => { invalidate(...SIGNAL_READS); };
  return {
    send: useMutation({ mutationFn: (id: string) => api.launchBaseSignal(id), onSettled }),
    recall: useMutation({ mutationFn: (id: string) => api.recallBaseSignal(id), onSettled }),
  };
}

export function useNewcomerScenario(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: keys.newcomerScenario,
    queryFn: ({ signal }) => api.newcomerScenario({ signal }),
    enabled,
    ...READ,
    // A finished or absent task list never changes again: only a live one is polled (review 2026-11-23).
    refetchInterval: (query) => {
      const step = query.state.data?.scenario?.step;
      return step !== undefined && isScenarioActive(step) ? safetyNetMs() : false;
    },
  });
}

export function useNewcomerScenarioActions() {
  const api = useApi();
  const client = useQueryClient();
  const apply = (data: { scenario: NewcomerScenario | null }) => {
    client.setQueryData(keys.newcomerScenario, data);
    void refreshQueries(client, { queryKey: keys.pirates });
    void refreshQueries(client, { queryKey: keys.traffic });
  };
  return {
    start: useMutation({ mutationFn: () => api.startNewcomerScenario(), onSuccess: apply }),
    complete: useMutation({ mutationFn: () => api.completeNewcomerScenario(), onSuccess: apply }),
    dismiss: useMutation({ mutationFn: () => api.dismissNewcomerScenario(), onSuccess: apply }),
  };
}

export function useMonumentActions() {
  const api = useApi();
  const client = useQueryClient();
  const lane = usePlanetInputLane();
  const refresh = async (): Promise<void> => {
    await Promise.all([keys.monuments, keys.galaxy, keys.planet, keys.planets, keys.pending,
      keys.traffic, keys.notifications, keys.reports, keys.clanWar, keys.season, keys.commanderShip].map((queryKey) => refreshQueries(client, { queryKey })));
  };
  return {
    send: useMutation({
      mutationFn: ({ monumentId, input, key }: { monumentId: string; input: MonumentSendInput; key: string }) => api.sendMonument(monumentId, input, key),
      onMutate: ({ input }) => lane.enter(input.originPlanetId),
      onSuccess: refresh,
      onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
    }),
    probe: useMutation({
      mutationFn: ({ monumentId, originPlanetId, key }: { monumentId: string; originPlanetId: string; key: string }) => api.probeMonument(monumentId, originPlanetId, key),
      onMutate: ({ originPlanetId }) => lane.enter(originPlanetId),
      onSuccess: refresh,
      onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
    }),
    recall: useMutation({ mutationFn: ({ waveId, selections, key }: { waveId: string; selections: readonly MonumentRecallSelection[]; key: string }) => api.recallMonument(waveId, selections, key), onSuccess: refresh }),
  };
}

/** War writes affect a small set of reads; each response is parsed by Api. */
export function useClanWarActions() {
  const api = useApi();
  const client = useQueryClient();
  const { activePlanetId } = useWorld();
  const lane = usePlanetInputLane();
  const applyPlanet = useApplyPlanet();
  const refresh = (): void => {
    void refreshQueries(client, { queryKey: keys.clanWar });
    void refreshQueries(client, { queryKey: keys.pending });
    void refreshQueries(client, { queryKey: keys.traffic });
  };
  return {
    target: useMutation({ mutationFn: (planetId: string) => api.markClanWarTarget(planetId),
      onSuccess: refresh }),
    monumentTarget: useMutation({ mutationFn: (monumentId: string) => api.markClanWarMonumentTarget(monumentId),
      onSuccess: refresh }),
    cancel: useMutation({ mutationFn: () => api.cancelClanWar(), onSuccess: refresh }),
    start: useMutation({ mutationFn: ({ acknowledgeShieldLoss, pace, acknowledgeRadiationLoss, capsules = [] }: {
      acknowledgeShieldLoss: boolean; pace: MissionPace; acknowledgeRadiationLoss?: boolean;
      /** Sentez capsules for the whole combined strike, paid by the leader (owner 2026-11-25). */
      capsules?: readonly CapsuleIdView[];
    }) => capsules.length > 0 ? api.startClanWar(acknowledgeShieldLoss, pace, acknowledgeRadiationLoss, capsules)
      : acknowledgeRadiationLoss ? api.startClanWar(acknowledgeShieldLoss, pace, true)
        : api.startClanWar(acknowledgeShieldLoss, pace),
    onSuccess: () => { refresh(); void refreshQueries(client, { queryKey: keys.synthesis }); } }),
    quote: useMutation({ mutationFn: (input: { originPlanetId: string; fleet: Fleet }) =>
      api.quoteClanWar(input) }),
    contribute: useMutation({ mutationFn: (input: { originPlanetId: string; fleet: Fleet;
      acknowledgeShieldLoss: boolean; acknowledgeRadiationLoss?: boolean }) => api.contributeClanWar(input),
      onMutate: ({ originPlanetId }) => lane.enter(originPlanetId),
      onSuccess: async (result) => {
        await applyPlanet(result.planet);
        /*
          Pending and traffic are viewpoints from the contribution's origin.
          Only hand them to the global selected-world caches when that is the
          world the player is looking through. The null id is the supported
          capital alias used by legacy embeds and tests.
        */
        const resultIsActive = activePlanetId === null
          || result.planet.planet.id === activePlanetId;
        if (resultIsActive) {
          client.setQueryData(keys.pending, { pending: result.pending });
          client.setQueryData(keys.traffic, result.traffic);
        }
        client.setQueryData<ClanWar>(keys.clanWar, (current) =>
          current ? { ...current, operation: result.war } : current);
        refresh();
      },
      onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
    }),
    recall: useMutation({ mutationFn: (id: string) => api.recallClanWar(id), onSuccess: refresh }),
    donate: useMutation({
      mutationFn: (input: { planetId: string; resources: Resources }) => api.donateClanTreasury(input),
      onMutate: ({ planetId }) => lane.enter(planetId),
      onSuccess: () => Promise.all([keys.clanWar, keys.clanLedger, keys.planets, keys.planet]
        .map((queryKey) => refreshQueries(client, { queryKey }))),
      onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
    }),
    upgrade: useMutation({ mutationFn: (level: number) => api.upgradeClanLevel(level),
      onSuccess: () => {
        void refreshQueries(client, { queryKey: keys.clanWar });
        void refreshQueries(client, { queryKey: keys.clanLeaderboard });
        void refreshQueries(client, { queryKey: keys.clanLedger });
      } }),
  };
}

/* ── klan savunma desteği ─────────────────────────────────────── */

/** My waves still out — the Fleet page's "Klan desteği" group. */
export function useMySupport(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.clanSupport, queryFn: api.mySupport, enabled, ...READ });
}

/**
 * EVERY CLAN SUPPORT WRITE. A send answers with the origin world, written straight into
 * the cache (D53); a turn changes the host's bay and the sender's list, which the private
 * `clan-support` event also refetches on the other commander's screen.
 */
export function useClanSupportActions() {
  const api = useApi();
  const client = useQueryClient();
  const applyPlanet = useApplyPlanet();
  const lane = usePlanetInputLane();
  const refresh = (): void => {
    void refreshQueries(client, { queryKey: keys.clanSupport });
    void refreshQueries(client, { queryKey: keys.planet });
    void refreshQueries(client, { queryKey: keys.planets });
    void refreshQueries(client, { queryKey: keys.pending });
    void refreshQueries(client, { queryKey: keys.commanderShip });
  };
  return {
    quote: useMutation({ mutationFn: (input: { originPlanetId: string; hostPlanetId: string; fleet: Fleet; admiral?: boolean }) =>
      api.quoteClanSupport(input) }),
    send: useMutation({
      mutationFn: (input: { originPlanetId: string; hostPlanetId: string; fleet: Fleet; admiral?: boolean; alarmId?: string }) => api.sendClanSupport(input),
      onMutate: ({ originPlanetId }) => lane.enter(originPlanetId),
      onSuccess: async (result) => {
        await applyPlanet(result.planet);
        refresh();
      },
      onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
    }),
    recall: useMutation({ mutationFn: (waveId: string) => api.recallClanSupport(waveId), onSuccess: refresh }),
    sendBack: useMutation({ mutationFn: (waveId: string) => api.sendBackClanSupport(waveId), onSuccess: refresh }),
  };
}

/** Kaydet on the Hangar page's two toggles; the answer is the whole world. */
export function useSetDefencePosture() {
  const api = useApi();
  const client = useQueryClient();
  const applyPlanet = useApplyPlanet();
  const lane = usePlanetInputLane();
  return useMutation({
    mutationFn: ({ planetId, escape, support }: { planetId: string; escape: boolean; support: boolean }) =>
      api.setDefencePosture(planetId, { escape, support }),
    onMutate: ({ planetId }) => lane.enter(planetId),
    onSuccess: async (result) => {
      await applyPlanet(result.planet);
      if (result.returnedWaves > 0) void refreshQueries(client, { queryKey: keys.clanSupport });
    },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

export function useClanEvents(enabled = true) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.clanEvents,
    queryFn: ({ pageParam }) => api.clanEvents(pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextBefore,
    enabled,
    staleTime: 30_000,
  });
}

export function useClanChat(enabled = true) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.clanChat,
    queryFn: ({ pageParam }) => api.clanChat(pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextBefore,
    enabled,
    staleTime: 15_000,
  });
}

/**
 * All clan writes share one invalidation grammar. They are infrequent, explicit
 * decisions; prefix invalidation keeps the independently mounted tabs coherent.
 */
export function useClanActions() {
  const api = useApi();
  const client = useQueryClient();
  const applyPlanet = useApplyPlanet();
  const { capitalPlanetId } = useWorld();
  const capitalLane = usePlanetMutationLane(capitalPlanetId);
  const originLane = usePlanetInputLane();
  const refreshClan = (): void => {
    void refreshQueries(client, { queryKey: ['clan'] });
  };
  const refreshPublicClan = (): void => {
    refreshClan();
    void refreshQueries(client, { queryKey: keys.galaxy });
    void refreshQueries(client, { queryKey: keys.leaderboard });
    void refreshQueries(client, { queryKey: keys.season });
  };

  const create = useMutation({
    mutationFn: (input: Parameters<typeof api.createClan>[0]) => api.createClan(input),
    onMutate: capitalLane.enter,
    onSuccess: async (result) => {
      await applyPlanet(result.planet);
      void client.invalidateQueries({ queryKey: keys.v2Base });
      refreshPublicClan();
    },
    onSettled: (_data, _error, _vars, turn) => { capitalLane.leave(turn); },
  });
  const apply = useMutation({
    mutationFn: (clanId: string) => api.applyToClan(clanId),
    onSuccess: refreshClan,
  });
  const invite = useMutation({
    mutationFn: (playerId: string) => api.inviteToClan(playerId),
    onSuccess: refreshClan,
  });
  const accept = useMutation({
    mutationFn: ({ requestId, acknowledgeHostile }: { requestId: string; acknowledgeHostile: boolean }) =>
      api.acceptClanRequest(requestId, acknowledgeHostile),
    onSuccess: refreshPublicClan,
  });
  const reject = useMutation({
    mutationFn: (requestId: string) => api.rejectClanRequest(requestId),
    onSuccess: refreshClan,
  });
  const withdraw = useMutation({
    mutationFn: (requestId: string) => api.withdrawClanRequest(requestId),
    onSuccess: refreshClan,
  });
  const leave = useMutation({ mutationFn: () => api.leaveClan(), onSuccess: refreshPublicClan });
  const kick = useMutation({
    mutationFn: (memberId: string) => api.kickClanMember(memberId),
    onSuccess: refreshPublicClan,
  });
  const leadership = useMutation({
    mutationFn: (memberId: string) => api.transferClanLeadership(memberId),
    onSuccess: refreshPublicClan,
  });
  const settings = useMutation({
    mutationFn: ({ description, recruiting }: { description: string; recruiting: boolean }) =>
      api.updateClanSettings(description, recruiting),
    onSuccess: refreshPublicClan,
  });
  const aidPolicy = useMutation({
    mutationFn: (enabled: boolean) => api.setClanAidPolicy(enabled),
    onSuccess: refreshClan,
  });
  const disband = useMutation({ mutationFn: (acknowledgeTreasuryBurn: boolean) =>
    api.disbandClan(acknowledgeTreasuryBurn), onSuccess: refreshPublicClan });
  const claimDepot = useMutation({
    mutationFn: () => api.claimClanDepot(),
    onMutate: capitalLane.enter,
    onSuccess: async (result) => {
      await applyPlanet(result.planet);
      refreshClan();
      void refreshQueries(client, { queryKey: keys.leaderboard });
    },
    onSettled: (_data, _error, _vars, turn) => { capitalLane.leave(turn); },
  });
  const quoteAid = useMutation({ mutationFn: (input: ClanAidInput) => api.quoteClanAid(input) });
  const launchAid = useMutation({
    mutationFn: (input: ClanAidInput) => api.launchClanAid(input),
    onMutate: ({ originPlanetId }) => originLane.enter(originPlanetId),
    onSuccess: async (result) => {
      await applyPlanet(result.planet);
      refreshClan();
      void refreshQueries(client, { queryKey: keys.pending });
      void refreshQueries(client, { queryKey: keys.traffic });
    },
    onSettled: (_data, _error, _vars, turn) => { originLane.leave(turn); },
  });
  const postChat = useMutation({
    mutationFn: (body: string | { content: string; replyToMessageId?: string; media?: ChatMedia }) =>
      typeof body === 'string' ? api.postClanChat(body) : body.media ? api.postClanChat(body.content, body.replyToMessageId, body.media) : api.postClanChat(body.content, body.replyToMessageId),
    onMutate: async () => {
      await client.cancelQueries({ queryKey: keys.clanChat });
    },
    onSuccess: ({ message }) => {
      client.setQueryData<InfiniteData<ClanChatPage, string | null>>(keys.clanChat, (current) => {
        if (!current) {
          return { pages: [{ messages: [message], nextBefore: null }], pageParams: [null] };
        }
        const first = current.pages[0];
        if (!first || first.messages.some((row) => row.id === message.id)) return current;
        return {
          ...current,
          pages: [{ ...first, messages: [...first.messages, message] }, ...current.pages.slice(1)],
        };
      });
      void refreshQueries(client, { queryKey: keys.clanBadge });
    },
  });
  const markClanChatRead = useMemo(() => coalesceLatest((messageId: string) => api.markClanChatRead(messageId),
    CHAT_READ_COALESCE_MS), [api]);
  const readChat = useMutation({
    mutationFn: markClanChatRead,
    retry: 1,
    onMutate: async () => {
      await client.cancelQueries({ queryKey: keys.clanBadge });
      const previous = client.getQueryData(keys.clanBadge);
      client.setQueryData(keys.clanBadge, (current: unknown) => {
        if (!current || typeof current !== 'object' || !('clanChatUnread' in current)) return current;
        const badge = current as {
          clanChatUnread: number;
          attentionCount: number;
          attention: boolean;
        };
        const attentionCount = Math.max(0, badge.attentionCount - badge.clanChatUnread);
        return { ...badge, clanChatUnread: 0, attentionCount, attention: attentionCount > 0 };
      });
      return { previous };
    },
    onError: (_error, _messageId, context) => {
      if (context?.previous !== undefined) client.setQueryData(keys.clanBadge, context.previous);
    },
    // A mark still waiting to be sent would read the badge back unread.
    onSettled: () => { if (!markClanChatRead.queued()) void refreshQueries(client, { queryKey: keys.clanBadge }); },
  });
  const seen = useMutation({
    mutationFn: () => api.markClanSeen(),
    onSuccess: () => { void refreshQueries(client, { queryKey: keys.clanBadge }); },
  });

  return {
    create,
    apply,
    invite,
    accept,
    reject,
    withdraw,
    leave,
    kick,
    leadership,
    settings,
    aidPolicy,
    disband,
    claimDepot,
    quoteAid,
    launchAid,
    postChat,
    readChat,
    seen,
  };
}

export function useSetRival() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (planetId: string | null) => api.setRival(planetId),
    /*
      THE WHOLE SET COMES BACK, so the cache is replaced rather than patched. D183.

      With one mark a press was "set this field"; with up to `RIVAL.max` it can add,
      clear, or free a slot for the next mark to take — and a client working out
      which of those happened would be a second implementation of the rule the
      server just applied.
    */
    onSuccess: async ({ rivals }) => {
      await client.cancelQueries({ queryKey: keys.season });
      client.setQueryData<SeasonInfo>(keys.season, (current) =>
        current ? { ...current, rivals } : current,
      );
    },
  });
}

export function useChatMessages(language: ChatLanguage = currentLanguage()) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.chatMessagesFor(language),
    queryFn: ({ pageParam }) => api.chatMessages(language, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextBefore,
    staleTime: 15_000,
  });
}

export function useChatUnread(language: ChatLanguage = currentLanguage(), enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: keys.chatUnreadFor(language),
    queryFn: () => api.chatUnread(language),
    enabled,
    ...READ,
  });
}

export function useDmUnread(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.dmUnread, queryFn: api.dmUnread, enabled, ...READ });
}

export function useDmConversations(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.dmConversations, queryFn: api.dmConversations, enabled, ...READ });
}

export function useDmContacts(query: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: keys.dmContacts(query), queryFn: () => api.dmContacts(query),
    enabled, staleTime: 15_000,
  });
}

export function useDmMessages(conversationId?: string) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.dmMessagesFor(conversationId ?? ''),
    queryFn: ({ pageParam }) => api.dmMessages(conversationId!, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextBefore,
    enabled: conversationId !== undefined,
    staleTime: 15_000,
  });
}

export function usePostDm() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ recipientPlayerId, content, replyToMessageId, media }: { recipientPlayerId: string; content: string; replyToMessageId?: string; media?: ChatMedia }) =>
      media ? api.postDm(recipientPlayerId, content, replyToMessageId, media) : replyToMessageId ? api.postDm(recipientPlayerId, content, replyToMessageId) : api.postDm(recipientPlayerId, content),
    onSuccess: ({ conversationId, message }) => {
      client.setQueryData<InfiniteData<DmPage, string | null>>(keys.dmMessagesFor(conversationId), (current) => {
        if (!current) return {
          pages: [{ messages: [message], nextBefore: null, canSend: true, unavailableReason: null }],
          pageParams: [null],
        };
        const first = current.pages[0];
        if (!first || first.messages.some((row) => row.id === message.id)) return current;
        return { ...current, pages: [{ ...first, messages: [...first.messages, message] }, ...current.pages.slice(1)] };
      });
      void refreshQueries(client, { queryKey: keys.dmConversations });
      void refreshQueries(client, { queryKey: keys.dmUnread });
    },
  });
}

export function useMessageReaction() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ channel, messageId, emoji }: {
      channel: 'general' | 'clan' | 'dm'; messageId: string; emoji: ReactionEmoji | null;
    }) => api.reactToMessage(channel, messageId, emoji),
    onSuccess: (_result, { channel }) => {
      const key = channel === 'general' ? keys.chatMessages
        : channel === 'clan' ? keys.clanChat : keys.dmMessages;
      void refreshQueries(client, { queryKey: key });
    },
  });
}

export function useMarkDmRead() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, messageId }: { conversationId: string; messageId: string }) =>
      api.markDmRead(conversationId, messageId),
    onSettled: () => {
      void refreshQueries(client, { queryKey: keys.dmConversations });
      void refreshQueries(client, { queryKey: keys.dmUnread });
    },
  });
}

export function useSetDmBlock() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ targetPlayerId, blocked }: { targetPlayerId: string; blocked: boolean }) =>
      blocked ? api.blockDm(targetPlayerId) : api.unblockDm(targetPlayerId),
    onSettled: () => {
      void refreshQueries(client, { queryKey: keys.dmConversations });
      void refreshQueries(client, { queryKey: keys.dmMessages });
      void refreshQueries(client, { queryKey: ['dm', 'contacts'] });
    },
  });
}

export function useChronicle() {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: keys.chronicle,
    queryFn: ({ pageParam }) => api.chronicle(pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextBefore,
    staleTime: 60_000,
  });
}

export function useAnnouncements(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: keys.announcements,
    queryFn: api.announcements,
    enabled,
    staleTime: 30_000,
    refetchInterval: ANNOUNCEMENT_FALLBACK_MS,
  });
}

export function useMarkAnnouncementsRead() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.markAnnouncementsRead(ids),
    retry: 1,
    onMutate: async (ids) => {
      await client.cancelQueries({ queryKey: keys.announcements });
      const read = new Set(ids);
      client.setQueryData<AnnouncementsPage>(keys.announcements, (current) => current
        ? {
            announcements: current.announcements.map((announcement) =>
              read.has(announcement.id) ? { ...announcement, seen: true } : announcement),
          }
        : current);
    },
    onSettled: () => { void refreshQueries(client, { queryKey: keys.announcements }); },
  });
}

export function useSendFeedback() {
  const api = useApi();
  return useMutation({
    mutationFn: ({ kind, message }: { kind: FeedbackKind; message: string }) =>
      api.sendFeedback(kind, message),
  });
}

export function useAdminFeedback(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.adminFeedback, queryFn: api.adminFeedback, enabled, ...READ });
}

export function usePublishAnnouncement() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ title, bodyHtml }: { title: string; bodyHtml: string }) =>
      api.publishAnnouncement(title, bodyHtml),
    onSuccess: async () => {
      await refreshQueries(client, { queryKey: keys.announcements });
    },
  });
}

export function usePostChat(language: ChatLanguage = currentLanguage()) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string | { content: string; replyToMessageId?: string; media?: ChatMedia }) =>
      typeof body === 'string' ? api.postChat(language, body) : body.media ? api.postChat(language, body.content, body.replyToMessageId, body.media) : api.postChat(language, body.content, body.replyToMessageId),
    onMutate: async () => {
      // A GET started before Send cannot be allowed to land after the
      // authoritative POST response and erase the new message from the cache.
      await client.cancelQueries({ queryKey: keys.chatMessagesFor(language) });
    },
    onSuccess: ({ message }) => {
      client.setQueryData<InfiniteData<ChatPage, string | null>>(keys.chatMessagesFor(language), (current) => {
        if (!current) {
          return { pages: [{ messages: [message], nextBefore: null }], pageParams: [null] };
        }
        const first = current.pages[0];
        if (!first || first.messages.some((row) => row.id === message.id)) return current;
        return {
          ...current,
          pages: [{ ...first, messages: [...first.messages, message] }, ...current.pages.slice(1)],
        };
      });
      void refreshQueries(client, { queryKey: keys.chatUnreadFor(language) });
    },
  });
}

export function useMarkChatRead(language: ChatLanguage = currentLanguage()) {
  const api = useApi();
  const client = useQueryClient();
  const markChatRead = useMemo(() => coalesceLatest((messageId: string) => api.markChatRead(language, messageId),
    CHAT_READ_COALESCE_MS), [api, language]);
  return useMutation({
    mutationFn: markChatRead,
    retry: 1,
    onMutate: async () => {
      await client.cancelQueries({ queryKey: keys.chatUnreadFor(language) });
      client.setQueryData(keys.chatUnreadFor(language), { count: 0 });
    },
    // A mark still waiting to be sent would read the count back unread.
    onSettled: () => {
      if (!markChatRead.queued()) void refreshQueries(client, { queryKey: keys.chatUnreadFor(language) });
    },
  });
}

export function useUnlocks() {
  const api = useApi();
  return useQuery({ queryKey: keys.unlocks, queryFn: api.unlocks, ...READ });
}

/**
 * `enabled` IS NOT OPTIONAL DECORATION HERE.
 *
 * `useLiveAlerts(ready)` passed its flag to the effect and not to the query, so
 * this ran on every screen in front of the galaxy: once signed out on the landing
 * page (401, plus a refresh attempt that could only fail) and again on the server
 * list after registering but before taking a planet (404 — `/api/notifications`
 * resolves a PLANET, and a commander who has not joined one has none). Three
 * wasted round trips and two errors in the console of every cold start, for a list
 * that is empty by definition until the player is placed.
 */
export function useNotifications(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.notifications, queryFn: api.notifications, enabled, ...READ });
}

/**
 * READING THE NEWS, AS A MUTATION RATHER THAN A SHOUT INTO THE DARK. D45.
 *
 * `Signals` called `api.markSeen(ids)` directly and dropped the promise. Nothing
 * invalidated the list afterwards, and nothing else was going to: the query is
 * mounted permanently, so React Query had no mount to refetch on, no focus event
 * fires when a sheet closes, and there is no interval. The badge stayed lit with
 * its count intact after the player had read every line in it — until an unrelated
 * stream event happened along. The one control whose entire job is to go to zero
 * could not.
 *
 * Optimistic, because the honest latency here is zero: the player HAS read them,
 * and the server is being informed rather than asked. `onSettled` reconciles
 * whichever way the request went, so a failure puts the badge back rather than
 * leaving the interface lying in the other direction.
 */
export function useMarkSeen() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.markSeen(ids),
    retry: 1,
    onMutate: async (ids: string[]) => {
      await client.cancelQueries({ queryKey: keys.notifications });
      const read = new Set(ids);
      client.setQueryData<NotificationList>(keys.notifications, (current) =>
        current === undefined
          ? current
          : {
              ...current,
              notifications: current.notifications.map((n) =>
                read.has(n.id) ? { ...n, seen: true } : n,
              ),
            },
      );
    },
    onSettled: () => {
      void refreshQueries(client, { queryKey: keys.notifications });
    },
  });
}

/** Anything that spends resources moves the planet, the ladder and the map. */
/**
 * REFETCH THE MOMENT A FLIGHT IS DUE, not on the next poll. D48.
 *
 * Every leg in the galaxy is drawn by an interpolation that CLAMPS at its own end,
 * so a craft whose payload has not caught up is not missing — it is PARKED on its
 * destination. On a raid that reads as a squadron hanging over a world; on a
 * mining run it reads as a drill sitting at an empty point in space while the rock
 * it was sent to sails past, which is exactly what it was reported as.
 *
 * Polling faster is the wrong fix: the interesting instant is KNOWN — the payload
 * carries it — so the client can simply wake up on it. One timer per pending
 * arrival, cleared on every change of the list.
 *
 * The extra second is deliberate. Firing exactly on `arriveAt` races the worker,
 * which resolves on its own poll; landing just after it means the refetch sees the
 * new state rather than the old one and needing a second round trip to find out.
 */
const ARRIVAL_SETTLE_OFFSETS = [1000] as const;

function useRefetchOnArrival(
  moments: readonly number[],
  groups: readonly (readonly string[])[],
  settleOffsets: readonly number[] = ARRIVAL_SETTLE_OFFSETS,
) {
  const client = useQueryClient();
  // Joined into a primitive so the effect re-arms when the SET of instants
  // changes, rather than on every refetch that returns an equal-but-new array.
  const signature = moments.join(',');
  const targets = useRef(groups);
  targets.current = groups;

  useEffect(() => {
    const now = serverNow();
    const timers = signature
      .split(',')
      .filter((v) => v !== '')
      .map(Number)
      .filter((at) => at > now && at - now < 2_147_483_647)
      .flatMap((at) => settleOffsets.map((offset) =>
        setTimeout(
          () => {
            for (const key of targets.current) void refreshQueries(client, { queryKey: key });
          },
          at - now + offset,
        ),
      ));
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [signature, client, settleOffsets]);
}

/**
 * Wake up when one of your own mining craft is due at its rock, or home again.
 *
 * Both edges matter: at the first the run turns for home and the drill must stop
 * being drawn at a point the rock has already left, and at the second the craft
 * lands and the ore arrives.
 */
export function useMiningArrivals(runs: readonly MiningRun[] | undefined): void {
  const moments = useMemo(() => {
    const out: number[] = [];
    for (const run of runs ?? []) {
      if (run.status === 'outbound') out.push(run.arriveAt.getTime());
      if (run.status === 'returning' && run.homeAt) out.push(run.homeAt.getTime());
    }
    return out.sort((a, b) => a - b);
  }, [runs]);
  useRefetchOnArrival(moments, [keys.mining, keys.planet, keys.planets, keys.pending, keys.galaxy]);
}

/**
 * A CONTACT'S PUBLISHED WINDOW RUNNING OUT IS NOT AN ARRIVAL.
 *
 * Somebody else's craft carries a BEARING WINDOW — where it is and where it will be
 * a little later — and the client interpolates inside it. When the window ends the
 * client is out of published motion, so it has to ask for the next one, or the
 * craft coasts on a guess and then stops.
 *
 * That wake used to be mixed in with the real arrivals, which refetch nine
 * payloads: the planet, the galaxy, the reports, the notifications. None of those
 * can have moved because a STRANGER'S bearing window expired — the only thing that
 * changed is the window itself. In a busy galaxy every contact has one ending
 * inside the next minute, so the most expensive read in the game was being pulled
 * on a schedule set by other people's traffic.
 *
 * One key, and the same timer mechanism. What the window says is public and the
 * refetch is the same fog-enforced query it always was.
 */
export function useContactWindows(
  contacts: readonly Contact[] | undefined,
  /**
   * The caller's own sensor posts, so a boundary crossing can be woken for. D125.
   *
   * The zone a contact is in is decided by the server per request, so a craft that
   * crosses one of these circles mid-window would otherwise keep its old
   * appearance until the next scheduled read and then pop — and the crossing is
   * the one moment the ladder exists to sell. Solving for the instant and asking
   * again exactly then puts the transition on the right second without the server
   * sending anything early.
   */
  sensors: readonly SensorSphere[] = [],
): void {
  const moments = useMemo(() => {
    const out: number[] = [];
    for (const contact of contacts ?? []) {
      out.push(contact.endAt.getTime());
      // This is a public event anchored to the target centre, not a published
      // craft window. Its synthetic point must never participate in a sensor
      // crossing solve; the engagement end above is the only wake it needs.
      if (contact.effectOnly === true) continue;
      /**
       * ONE SOLVE, BOTH CIRCLES, EVERY KIND OF CRAFT.
       *
       * This used to run two solves against two hand-built arrays and skip
       * everything that was not a fleet, a probe or an unknown — on the reasoning
       * that mining and strategic contacts were published galaxy-wide and so could
       * not change at a boundary. Under the three-zone model EVERY craft changes
       * at a boundary, including a drill: outside the circles it is not published
       * at all. `nextCrossing` reads the same `sensorZone` the server does.
       */
      const crossing = nextCrossing(contact, sensors);
      if (crossing) out.push(crossing.getTime());
    }
    // One timer chain only. Its refetch replaces all bearing windows and this
    // effect then arms the next boundary, avoiding contacts × sensors × retries
    // timers on a busy full galaxy.
    const next = out.sort((a, b) => a - b).find((at) => at > serverNow());
    return next === undefined ? [] : [next];
  }, [contacts, sensors]);
  // The first read is immediate because traffic is projected, not worker-owned.
  // The bounded follow-ups cover a stale replica/cache without parking the craft.
  useRefetchOnArrival(moments, [keys.traffic], CONTACT_WINDOW_SETTLE_OFFSETS);
}

/**
 * Wake up when one of your own fleets lands, and again when its battle is settled.
 *
 * A raid is over its target for `COMBAT.engagementSeconds` before anything is
 * decided (D44), so the arrival alone is not the interesting instant — the END of
 * the engagement is. Both are armed: the first is when the bombardment starts, the
 * second is when the squadron should turn for home or be gone.
 */
export function useFleetArrivals(pending: readonly PendingThread[] | undefined): void {
  const moments = useMemo(() => {
    const out = new Set<number>();
    for (const thread of pending ?? []) {
      const at = thread.arriveAt.getTime();
      out.add(at);
      if (thread.kind === 'fleet' && thread.leg !== 'return') out.add(engagementEndsAt(at));
      if (thread.kind === 'intergalactic_convoy') {
        if (thread.engagementEndsAt) out.add(thread.engagementEndsAt.getTime());
        if (thread.homeAt) out.add(thread.homeAt.getTime());
      }
    }
    return [...out].sort((a, b) => a - b);
  }, [pending]);
  // The base season's stores live in the base's own view: a haul that lands is read there too (owner 2026-12-04, L6).
  useRefetchOnArrival(moments, [keys.pending, keys.planet, keys.planets, keys.galaxy, keys.reports, keys.traffic, keys.v2Base]);
}

function useInvalidator() {
  const client = useQueryClient();
  return (...groups: readonly (readonly string[])[]) => {
    for (const key of groups) void refreshQueries(client, { queryKey: key });
  };
}

/**
 * TAKE THE ANSWER THE SERVER ALREADY GAVE. D53.
 *
 * Every mutation used to end in `invalidate(keys.planet)`, which is a request for a
 * SECOND round trip to learn what the first one did. Construction in this game is
 * instant on payment — no build timers, by design — and the interface was making a
 * player wait twice the network latency to see a decision the design promises is
 * immediate. On a phone that is a visibly dead button after every tap.
 *
 * The server now answers with the whole authoritative view, built inside the same
 * transaction under the same row lock, so it is exactly what the refetch would have
 * returned and there is nothing to go back for. `setQueryData` writes it, every
 * subscriber re-renders on the frame the response lands, and the request count for
 * an upgrade goes from two to one.
 *
 * The other keys still invalidate: they are payloads this action moved that the
 * response does not carry.
 *
 * AND THE WRITE HAS TO WIN AGAINST A READ THAT IS ALREADY IN THE AIR. D72.
 *
 * `setQueryData` puts the authoritative view in the cache; a `GET /api/planet`
 * that was issued BEFORE the tap and lands after it overwrites that view with the
 * pre-tap world, and React Query has no way to know which of the two is newer —
 * the response it is holding is simply the most recent one to arrive.
 *
 * It is not hypothetical. `useArrivals` invalidates `planet` and `pending` every
 * time a flight is due, and a player pressing LAUNCH in that same second sees the
 * fleet appear on the disc and then vanish for up to a minute — the exact "entity
 * spawned and then disappeared" failure, and it needs no network trouble at all to
 * reproduce.
 *
 * `cancelQueries` aborts the outstanding fetch and reverts its state, so the value
 * written here is the last word. `useOptimisticPlanet` already did this on the way
 * IN, for the same reason and with the same comment; the way out was missing it.
 */
export function useApplyPlanet() {
  const client = useQueryClient();
  const { activePlanetId } = useWorld();
  return async (planet: PlanetView, allowCapitalAlias = true) => {
    const id = planet.planet.id;
    const explicitKey = keys.planetById(id);
    const alias = client.getQueryData<PlanetView>(keys.planet);
    const capitalId = client.getQueryData<PlanetsView>(keys.planets)?.capitalPlanetId ?? alias?.planet.id;
    const seedAlias = alias?.planet.id === id
      || (activePlanetId === null && allowCapitalAlias && (!capitalId || capitalId === id));
    await Promise.all([
      client.cancelQueries({ queryKey: explicitKey }),
      ...(seedAlias
        ? [client.cancelQueries({ queryKey: keys.planet, exact: true })]
        : []),
    ]);
    const current = client.getQueryData<PlanetView>(explicitKey);
    const capital = seedAlias ? client.getQueryData<PlanetView>(keys.planet) : undefined;
    const held = capital ? latestPlanetSnapshot(current, capital) : current;
    const latest = latestPlanetSnapshot(held, planet);
    settlePlanetPrediction(current);
    settlePlanetPrediction(capital);
    client.setQueryData(explicitKey, latest);
    // The alias only follows its known physical world, never another colony.
    if (seedAlias) client.setQueryData(keys.planet, latest);
    client.setQueryData(keys.planets, (current: PlanetsView | undefined) =>
      current
        ? { ...current, planets: current.planets.map((world) => world.planet.id === id ? latest : world) }
        : current);
  };
}

/**
 * WHAT THE PLAYER SEES BETWEEN THE TAP AND THE ANSWER. D53.
 *
 * Answering with the whole view took an action from two round trips to one. This
 * takes the last one out of the player's way: the prediction is written on the
 * tap, the server's own answer overwrites it when it lands, and a refusal puts
 * back exactly what was there before.
 *
 * NOT A DECISION — a prediction, reconciled. See `lib/predict.ts` for what is and
 * is not predicted, and why the list is deliberately short.
 *
 * `cancelQueries` first, because an in-flight `/api/planet` that resolves after
 * this would overwrite the prediction with the pre-tap world and the interface
 * would appear to undo the action.
 */
interface MutationTurn {
  release: () => void;
}

interface Rollback extends MutationTurn {
  key: readonly unknown[];
  previous: PlanetView | undefined;
  optimistic: PlanetView | undefined;
}

/**
 * One client may send many kinds of write to the same world. The database orders
 * them under the planet lock; the browser must preserve that order too, otherwise
 * an older whole-planet response can overwrite a newer one.
 *
 * TanStack's mutation scope serialises mutation functions, but deliberately runs
 * every `onMutate` immediately. That is wrong for stacked snapshots: the second
 * rollback can restore the first mutation's optimistic frame after both requests
 * failed. This small turnstile includes prediction and reconciliation in the same
 * lane, while keeping unrelated planets independent.
 * Do not combine it with mutation scopes: observer options follow world selection,
 * while TanStack's registered scope membership stays at the original world. A
 * queued mutation can then pause behind another world's write and never resume.
 */
const mutationTurns = new WeakMap<QueryClient, Map<string, Promise<void>>>();

async function enterMutationTurn(client: QueryClient, id: string): Promise<MutationTurn> {
  let lanes = mutationTurns.get(client);
  if (!lanes) {
    lanes = new Map();
    mutationTurns.set(client, lanes);
  }
  const ahead = lanes.get(id) ?? Promise.resolve();
  let open!: () => void;
  const gate = new Promise<void>((resolve) => { open = resolve; });
  const tail = ahead.then(() => gate);
  lanes.set(id, tail);
  await ahead;

  let released = false;
  return {
    release: () => {
      if (released) return;
      released = true;
      open();
      void tail.then(() => {
        if (lanes.get(id) === tail) lanes.delete(id);
      });
    },
  };
}

const planetLaneId = (client: QueryClient, planetId: string | null): string => {
  const id = planetId
    ?? client.getQueryData<PlanetsView>(keys.planets)?.capitalPlanetId
    ?? client.getQueryData<PlanetView>(keys.planet)?.planet.id
    ?? 'capital';
  return `planet:${id}`;
};

/** TanStack captures this context before a queued mutation waits or the world changes. */
function planetMutationOrigin({ meta }: MutationFunctionContext): string | null {
  const id = meta?.planetId;
  if (id === null || typeof id === 'string') return id;
  throw new Error('Planet mutation has no captured origin');
}

function requiredPlanetMutationOrigin(context: MutationFunctionContext): string {
  const id = planetMutationOrigin(context);
  if (id === null) throw new Error('Select a world before sending this mutation');
  return id;
}

function usePlanetMutationLane(planetId: string | null) {
  const client = useQueryClient();
  const id = planetLaneId(client, planetId);
  return {
    id,
    meta: { planetId },
    enter: () => enterMutationTurn(client, id),
    leave: (turn: MutationTurn | undefined): void => { turn?.release(); },
  };
}

/** A sheet can spend from a world other than the selected one. */
function usePlanetInputLane() {
  const client = useQueryClient();
  return {
    enter: (planetId: string) => enterMutationTurn(client, planetLaneId(client, planetId)),
    leave: (turn: MutationTurn | undefined): void => { turn?.release(); },
  };
}

/** Mining POSTs replace one commander-wide roster, even from different worlds. */
async function enterMiningTurn(client: QueryClient, planetLaneId: string): Promise<MutationTurn> {
  const roster = await enterMutationTurn(client, 'mining:commander');
  try {
    const world = await enterMutationTurn(client, planetLaneId);
    return { release: () => { world.release(); roster.release(); } };
  } catch (error) {
    roster.release();
    throw error;
  }
}

function useMiningMutationLane(planetId: string | null) {
  const client = useQueryClient();
  const lane = usePlanetMutationLane(planetId);
  return { ...lane, enter: () => enterMiningTurn(client, lane.id) };
}

function useOptimisticPlanet() {
  const client = useQueryClient();
  const { activePlanetId } = useWorld();
  const key = activePlanetId ? keys.planetById(activePlanetId) : keys.planet;
  const lane = usePlanetMutationLane(activePlanetId);
  return {
    meta: lane.meta,
    predict: async (of: (view: PlanetView) => PlanetView | null): Promise<Rollback> => {
      const turn = await lane.enter();
      try {
        await client.cancelQueries({ queryKey: key });
        const previous = client.getQueryData<PlanetView>(key);
        if (!previous) return { ...turn, key, previous: undefined, optimistic: undefined };
        /**
         * THE WORKS COME FORWARD FIRST, AND MISSING THIS PUT A DIP IN THE METER.
         *
         * The works are not stored, they are PROJECTED: `useProjected` takes the
         * figure in the cache and adds production since `dataUpdatedAt`. Writing
         * here re-anchors `dataUpdatedAt` to now — so a payload carrying a works
         * figure from five minutes ago makes the projection restart from the older
         * number, and the meter visibly drops and is then corrected when the
         * server answers. Small on a new planet and hundreds of alloy on a
         * developed one, and exactly the "number that changes without a cause"
         * `projection.ts` exists to prevent.
         *
         * `/api/planet` does not poll, so `dataUpdatedAt` can be minutes old by the
         * time somebody taps something. Advancing to now first makes the predicted
         * view what the server is about to return, less the spend.
         */
        const fetchedAt = client.getQueryState(key)?.dataUpdatedAt ?? Date.now();
        const now = serverNow();
        const settled: PlanetView = {
          ...previous,
          planet: {
            ...previous.planet,
            ...worksAt(previous.planet, fetchedAt, now),
            ...(previous.planet.snapshotAt ? { snapshotAt: new Date(now) } : {}),
          },
        };
        const predicted = of(settled);
        /**
         * `null` is the predictor declining — the server is about to refuse, or the
         * answer is not certain from what this client holds. Nothing is written, so
         * there is nothing to undo either: handing back a rollback here would move
         * `dataUpdatedAt` on a failure for a tap that changed nothing.
         */
        if (!predicted) return { ...turn, key, previous: undefined, optimistic: undefined };
        const optimistic = client.setQueryData<PlanetView>(key, predicted);
        if (optimistic) markPlanetPrediction(optimistic);
        /**
         * AND THE UNDO IS THE SETTLED VIEW, NOT THE ONE THAT CAME OUT OF THE CACHE.
         *
         * Rolling back writes too, which re-anchors `dataUpdatedAt` again — so
         * restoring the pre-settlement figure would put the dip back on the way
         * out. The settled view is the honest world to return to: the same planet,
         * with production that really did happen counted.
         */
        return { ...turn, key, previous: settled, optimistic };
      } catch (error) {
        turn.release();
        throw error;
      }
    },
    rollback: (context: Rollback | undefined): void => {
      if (!context?.previous || !context.optimistic) return;
      client.setQueryData<PlanetView>(context.key, (current) =>
        current === context.optimistic ? context.previous : current);
    },
    settle: async (context: Rollback | undefined): Promise<void> => {
      settlePlanetPrediction(context?.optimistic);
      try {
        if (context && takeDeferredPlanetRead(context.optimistic)) {
          await Promise.all([
            refreshQueries(client, { queryKey: context.key, exact: true }),
            refreshQueries(client, { queryKey: keys.planets }),
          ]);
        }
      } finally {
        lane.leave(context);
      }
    },
  };
}

export function useUpgrade() {
  const api = useApi();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const { meta, predict, rollback, settle } = useOptimisticPlanet();
  return useMutation({
    meta,
    mutationFn: (input: BuildingId | { type: BuildingId; confirmedLevel: number }, context) => {
      const type = typeof input === 'string' ? input : input.type;
      const confirmedLevel = typeof input === 'string' ? undefined : input.confirmedLevel;
      const planetId = planetMutationOrigin(context);
      return planetId ? api.upgrade(planetId, type, confirmedLevel) : api.upgrade(type, undefined, confirmedLevel);
    },
    onMutate: (input: BuildingId | { type: BuildingId; confirmedLevel: number }) => predict((view) => predictUpgrade(view, typeof input === 'string' ? input : input.type)),
    onError: (_error, _type, context) => {
      rollback(context);
    },
    onSuccess: async (result) => {
      // The five-minute rule finished it in this answer (owner, 2026-11-20): the building rises now.
      if ((result.planet.buildings[result.type] ?? 0) >= result.level) { playSound('confirm'); haptic('commit'); }
      await apply(result.planet);
      // The ladder because Wealth moved. The order only joined a queue: the galaxy
      // moves when it completes, and `build_complete` reads it then.
      invalidate(keys.leaderboard);
    },
    onSettled: (_data, _error, _type, context) => settle(context),
  });
}

export function useBuild() {
  const api = useApi();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const { meta, predict, rollback, settle } = useOptimisticPlanet();
  return useMutation({
    meta,
    mutationFn: ({ hull, count }: { hull: HullId; count: number }, context) => {
      const planetId = planetMutationOrigin(context);
      return planetId ? api.build(planetId, hull, count) : api.build(hull, count);
    },
    onMutate: ({ hull, count }: { hull: HullId; count: number }) =>
      predict((view) => predictBuild(view, hull, count)),
    onError: (_error, _vars, context) => {
      rollback(context);
    },
    onSuccess: async (result) => {
      await apply(result.planet);
      invalidate(keys.leaderboard);
    },
    onSettled: (_data, _error, _vars, context) => settle(context),
  });
}

/** Cancelling is authoritative because the refund and queue reflow are one transaction. */
/**
 * START A REPAIR. Koloni arızaları.
 *
 * INVALIDATES RATHER THAN APPLYING A PAYLOAD, unlike the build mutations beside it. The
 * repair route answers with the repair, not with a whole world — one fault moving from
 * "broken" to "a crew is on it" changes four surfaces (the strip, the tab mark, the row
 * and the sheet) and re-reading the world is both cheaper to write and impossible to
 * get subtly wrong.
 *
 * There is no cancelling counterpart. The server has no route and the sheet says so.
 */
export function useRepairFault() {
  const api = useApi();
  const client = useQueryClient();
  const lane = usePlanetInputLane();
  return useMutation({
    mutationFn: ({ planetId, faultId }: { planetId: string; faultId: string }) =>
      api.repairFault(planetId, faultId),
    onMutate: ({ planetId }) => lane.enter(planetId),
    onSuccess: () => Promise.all([keys.planet, keys.planets]
      .map((queryKey) => refreshQueries(client, { queryKey }))),
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

export function useCancelBuildOrder() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const lane = usePlanetMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (orderId: string, context) => {
      const planetId = planetMutationOrigin(context);
      return planetId ? api.cancelBuildOrder(planetId, orderId) : api.cancelBuildOrder(orderId);
    },
    onMutate: lane.enter,
    onSuccess: async (result) => {
      await apply(result.planet);
      invalidate(keys.leaderboard);
    },
    onSettled: (_data, _error, _orderId, turn) => { lane.leave(turn); },
  });
}

/**
 * THE REPAIR STATION, at any world the commander holds — the dock a fight left damaged
 * ships in is as often a colony as the capital. Authoritative rather than predicted: the
 * price is the server's, and the answer is the whole world, applied where it belongs.
 */
export function useStartRepair() {
  const api = useApi();
  const apply = useApplyPlanet();
  const lane = usePlanetInputLane();
  const invalidate = useInvalidator();
  return useMutation({
    mutationFn: ({ planetId, request, key }: { planetId: string; request: RepairRequest; key?: string }) =>
      api.startRepair(planetId, request, key),
    onMutate: ({ planetId }) => lane.enter(planetId),
    onSuccess: async (result) => { await apply(result.planet, false); },
    onError: error => {
      if (error instanceof ApiError && error.code === 'HONOR_QUOTE_CHANGED') invalidate(keys.planet, keys.planets, keys.leaderboard);
    },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

export function useMaintenance() {
  const api = useApi();
  const apply = useApplyPlanet();
  const lane = usePlanetInputLane();
  const invalidate = useInvalidator();
  return useMutation({
    mutationFn: ({ planetId, action, selection, key }: { planetId: string; action: MaintenanceAction;
      selection: MaintenanceSelection; key: string }) => api.maintenance(planetId, action, selection, key),
    onMutate: ({ planetId }) => lane.enter(planetId),
    onSuccess: async (result) => { await apply(result.planet, false); invalidate(keys.leaderboard); },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

/** A repair job cancelled from the Repair Station, at the world it runs at: half back, floored. */
export function useCancelRepair() {
  const api = useApi();
  const apply = useApplyPlanet();
  const lane = usePlanetInputLane();
  return useMutation({
    mutationFn: ({ planetId, orderId }: { planetId: string; orderId: string }) =>
      api.cancelBuildOrder(planetId, orderId),
    onMutate: ({ planetId }) => lane.enter(planetId),
    onSuccess: async (result) => { await apply(result.planet, false); },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

/** Discovery is history-derived, so only placement of an already-visible project is predicted. */
export function useCompleteResearch() {
  const api = useApi();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const { meta, predict, rollback, settle } = useOptimisticPlanet();
  return useMutation({
    meta,
    mutationFn: (projectId: ResearchProjectId, context) => {
      const planetId = planetMutationOrigin(context);
      return planetId ? api.completeResearch(planetId, projectId) : api.completeResearch(projectId);
    },
    onMutate: (projectId: ResearchProjectId) =>
      predict((view) => predictResearch(view, projectId)),
    onError: (_error, _projectId, context) => {
      rollback(context);
    },
    onSuccess: async (result) => {
      playSound('confirm');
      await apply(result.planet);
      invalidate(keys.mining, keys.leaderboard);
    },
    onSettled: (_data, _error, _projectId, context) => settle(context),
  });
}

export function useRaiseInstrument() {
  const api = useApi();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const { meta, predict, rollback, settle } = useOptimisticPlanet();
  return useMutation({
    meta,
    mutationFn: (type: InstrumentId, context) => {
      const planetId = planetMutationOrigin(context);
      return planetId ? api.raiseInstrument(planetId, type) : api.raiseInstrument(type);
    },
    onMutate: (type: InstrumentId) => predict((view) => predictInstrument(view, type)),
    onError: (_error, _type, context) => {
      rollback(context);
    },
    // A new Telescope level changes what every reading is allowed to say.
    onSuccess: async (result) => {
      // The five-minute rule finished it in this answer, as for a building.
      if ((result.planet.instruments[result.type] ?? 0) >= result.level) { playSound('confirm'); haptic('commit'); }
      await apply(result.planet);
      invalidate(keys.intel, keys.galaxy, keys.leaderboard);
    },
    onSettled: (_data, _error, _type, context) => settle(context),
  });
}

export function useInstallSatellite() {
  const api = useApi();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const { meta, predict, rollback, settle } = useOptimisticPlanet();
  return useMutation({
    meta,
    mutationFn: (type: SatelliteId, context) => {
      const planetId = planetMutationOrigin(context);
      return planetId ? api.installSatellite(planetId, type) : api.installSatellite(type);
    },
    onMutate: (type: SatelliteId) => predict((view) => predictSatellite(view, type)),
    onError: (_error, _type, context) => {
      rollback(context);
    },
    /**
     * The galaxy too: hardware in orbit is public (D15), so a satellite going up
     * changes what every other player can see around this world — including the
     * body they will watch appear.
     */
    onSuccess: async (result) => {
      await apply(result.planet);
      invalidate(keys.intel, keys.galaxy, keys.leaderboard);
    },
    onSettled: (_data, _error, _type, context) => settle(context),
  });
}

export function useWatch() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const invalidate = useInvalidator();
  return useMutation({
    mutationFn: ({ targetPlanetId, slot }: { targetPlanetId: string; slot: number }) =>
      api.watch(targetPlanetId, slot, activePlanetId ?? undefined),
    onSuccess: () => {
      invalidate(keys.intel, keys.galaxy, keys.unlocks);
    },
  });
}

export function useProbe() {
  const api = useApi();
  const client = useQueryClient();
  const { activePlanetId } = useWorld();
  const invalidate = useInvalidator();
  const lane = usePlanetMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (targetPlanetId: string, context) => api.probe(targetPlanetId, planetMutationOrigin(context) ?? undefined),
    onMutate: lane.enter,
    onSuccess: async () => {
      playSound('launch');
      if (isStarterMode()) firstTimeOnly('ship', 'vessel_first_probe_sent');
      await Promise.all([keys.planet, keys.planets]
        .map((queryKey) => refreshQueries(client, { queryKey })));
      invalidate(keys.intel, keys.pending, keys.rewards, keys.dailyQuests, keys.v2Base);
    },
    onSettled: (_data, _error, _targetPlanetId, turn) => { lane.leave(turn); },
  });
}

/** Empty the works. D16. Nothing on the shared galaxy reads a commander's stores. */
export function useCollect() {
  const api = useApi();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const { meta, predict, rollback, settle } = useOptimisticPlanet();
  return useMutation({
    meta,
    mutationFn: (_vars, context) => api.collect(planetMutationOrigin(context) ?? undefined),
    onMutate: () => predict(predictCollect),
    onError: (_error, _vars, context) => {
      rollback(context);
    },
    onSuccess: async (result) => {
      await apply(result.planet);
      invalidate(keys.leaderboard);
    },
    onSettled: (_data, _error, _vars, context) => settle(context),
  } satisfies UseMutationOptions<Awaited<ReturnType<typeof api.collect>>, Error, void, Rollback>);
}

/**
 * Apply every authoritative view a mining/salvage launch moved. D120.
 *
 * The status key is per selected world, while the old capital-only client still
 * reads the unqualified alias. Always seed the explicit key and seed the alias only
 * when it is the surface this tree is using. Each older GET is cancelled before
 * the POST answer is written, or a pre-launch run list can erase the new craft.
 */
function useApplyMiningResult(activePlanetId: string | null) {
  const client = useQueryClient();
  const applyPlanet = useApplyPlanet();
  return async (result: MiningLaunchResult | MiningRecallResult) => {
    const planetId = result.planet.planet.id;
    const statusKey = keys.miningStatusById(planetId);
    const capitalId = client.getQueryData<PlanetsView>(keys.planets)?.capitalPlanetId
      ?? client.getQueryData<PlanetView>(keys.planet)?.planet.id;
    // A recall can originate at another colony even on the legacy capital-only
    // surface. Only the roster is commander-wide; hardware and stock are not.
    const seedAlias = activePlanetId === null && (!capitalId || capitalId === planetId);
    await Promise.all([
      applyPlanet(result.planet, seedAlias),
      // Every per-world status carries the commander's complete run roster. An
      // older read for any selected colony must not erase this launch later.
      client.cancelQueries({ queryKey: keys.miningStatus }),
      client.cancelQueries({ queryKey: keys.pending }),
    ]);
    client.setQueriesData<MiningStatusView>(
      { queryKey: keys.miningStatus },
      (current) => current
        ? { ...current, runs: result.mining.runs, isotopes: result.mining.isotopes }
        : current,
    );
    client.setQueryData(statusKey, result.mining);
    if (seedAlias) client.setQueryData(keys.miningStatus, result.mining);
    client.setQueryData(keys.pending, { pending: result.pending });
  };
}

/**
 * THE PIRATES THIS COMMANDER CAN SEE. D150.
 *
 * Keyed by the world it is measured FROM, because `reachMinutes` is a rendezvous
 * solved from that world's coordinates — reusing another world's answer would put
 * a flight time on the screen that no launch from here could keep.
 *
 * A current reading of pirates identified once by Telescope. Discovery persists
 * after they leave sight, but the roster, rendezvous and deadline keep changing.
 * A dead pirate leaves the list, so no earlier read may be merged forward.
 */
export function usePirates(options: { live?: boolean } = {}) {
  const api = useApi();
  const { activePlanetId } = useWorld();
  return useQuery({
    queryKey: activePlanetId ? keys.piratesFrom(activePlanetId) : keys.pirates,
    queryFn: ({ signal }) => api.pirates(activePlanetId ?? undefined, { signal }),
    /*
      AT THE TRAFFIC PACE WHILE SOMEBODY IS AIMING, NOT THE ORDINARY ONE. D183.

      This payload carries a RENDEZVOUS TABLE — an instantaneous solve against a
      moving target — and at a minute's staleness it can name a different lap of
      the orbit than the launch will. `TRAFFIC_MS` is the pace everything else that
      moves on the disc is read at, and a pirate is one of the things that moves.
      The launch still carries the quote and the server still refuses a drifted one;
      this is what keeps that refusal rare rather than routine.

      That only matters while a pirate's focus or its launch sheet is open, so only
      those observers ask for `live`. Every other one — the disc tally — rides the
      `shard:pirate` events and the one-minute net: solving the table every five
      seconds for every commander was 10% of production requests (resource analysis
      2026-10-13). Observers share the query; each keeps its own interval.
    */
    staleTime: 5_000,
    refetchInterval: options.live === true ? TRAFFIC_MS : safetyNetMs,
  });
}

/**
 * Send a fleet at a pirate. IRREVERSIBLE — the confirmation is in the UI. P3.
 *
 * The answer carries the strip and the world from inside the launch transaction,
 * so the craft is drawn on the frame the response lands rather than one round trip
 * later, and an older read already in flight cannot land afterwards and erase it.
 */
export function useRaidPirate() {
  const api = useApi();
  const client = useQueryClient();
  const { activePlanetId } = useWorld();
  const invalidate = useInvalidator();
  const applyPlanet = useApplyPlanet();
  const lane = usePlanetMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (
      { pirateId, fleet, quotedMinutes, acknowledgeRadiationLoss, admiral }:
      { pirateId: string; fleet: Fleet; quotedMinutes?: number; acknowledgeRadiationLoss?: boolean; admiral?: boolean },
      context,
    ) => api.raidPirate(pirateId, fleet, planetMutationOrigin(context) ?? undefined, quotedMinutes, acknowledgeRadiationLoss, admiral),
    onMutate: lane.enter,
    onSuccess: async (result) => {
      playSound('launch');
      await Promise.all([
        applyPlanet(result.planet),
        client.cancelQueries({ queryKey: keys.pending }),
      ]);
      client.setQueryData(keys.pending, { pending: result.pending });
      // The lane the raid flew at is one fewer target and one fewer bay; an escort is away.
      invalidate(keys.pirates, keys.galaxy, keys.commanderShip);
    },
    /*
      A REFUSED LAUNCH LEAVES A STALE QUOTE ON SCREEN. D183.

      `RENDEZVOUS_MOVED` means this client's rendezvous table has drifted onto a
      different lap of the orbit — so the first thing the player needs is the fresh
      one, before they read the refusal and press again.
    */
    onError: () => { invalidate(keys.pirates); },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

/**
 * SEND A CONVOY TO THE MERCHANT. D156 · D53.
 *
 * The same lane, the same cancel and the same three invalidations `useTransfer`
 * uses, because a convoy is a launch like any other: craft leave a world, its
 * store drops by the offer AND by both legs of fuel, and a flight bay closes.
 *
 * `applyPlanet` plus `setQueryData(keys.pending)` are what put the convoy on the
 * disc on the frame the response lands rather than one round trip later — and the
 * `cancelQueries` is what stops an older pending read, already in the air when the
 * button was pressed, landing afterwards and erasing it.
 */
export function useLaunchTrade(originPlanetId: string) {
  const api = useApi();
  const client = useQueryClient();
  const apply = useApplyPlanet();
  const invalidate = useInvalidator();
  const lane = usePlanetMutationLane(originPlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: ({ occurrenceId, fleet, give, want, acknowledgeRadiationLoss, expectedHonorTier }: {
      occurrenceId: string;
      fleet: Fleet;
      give: { alloy: number; crystal: number; deuterium: number };
      want: { alloy: number; crystal: number; deuterium: number };
      acknowledgeRadiationLoss?: boolean;
      expectedHonorTier?: HonorBenefitTier;
    }, context) => api.trade(occurrenceId, fleet, give, want, requiredPlanetMutationOrigin(context), acknowledgeRadiationLoss, expectedHonorTier),
    onMutate: lane.enter,
    onSuccess: async (result) => {
      playSound('cargo');
      await Promise.all([
        apply(result.planet),
        client.cancelQueries({ queryKey: keys.pending }),
      ]);
      client.setQueryData(keys.pending, { pending: result.pending });
      invalidate(keys.traffic, keys.galaxy, keys.planets);
    },
    onError: error => {
      if (error instanceof ApiError && error.code === 'HONOR_QUOTE_CHANGED') invalidate(keys.planet, keys.planets, keys.leaderboard);
    },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

/** Launch one irreversible strike from a specific physical world. */
export function useLaunchIntergalacticConvoy(originPlanetId: string) {
  const api = useApi();
  const client = useQueryClient();
  const apply = useApplyPlanet();
  const invalidate = useInvalidator();
  const lane = usePlanetMutationLane(originPlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (
      { idempotencyKey, ...input }:
      Omit<IntergalacticConvoyLaunchInput, 'originPlanetId'> & { idempotencyKey: string },
      context,
    ) => api.launchIntergalacticConvoy({ ...input, originPlanetId: requiredPlanetMutationOrigin(context) }, idempotencyKey),
    onMutate: async () => {
      const turn = await lane.enter();
      try {
        await Promise.all([
          client.cancelQueries({ queryKey: keys.planetById(originPlanetId) }),
          client.cancelQueries({ queryKey: keys.pending }),
        ]);
        return turn;
      } catch (error) {
        turn.release();
        throw error;
      }
    },
    onSuccess: async (result) => {
      playSound('launch');
      await apply(result.planet);
      client.setQueryData(keys.pending, { pending: result.pending });
      invalidate(
        keys.traffic,
        keys.galaxy,
        keys.galaxyEvents,
        keys.planets,
        keys.notifications,
      );
    },
    onError: (error) => {
      invalidate(keys.galaxyEvents, keys.planetById(originPlanetId), keys.pending);
      if (error instanceof ApiError && error.code === 'HONOR_QUOTE_CHANGED') invalidate(keys.planet, keys.planets, keys.leaderboard);
    },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

export function useMine() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const apply = useApplyMiningResult(activePlanetId);
  const lane = useMiningMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: ({ asteroidId, craft }: { asteroidId: string; craft: number }, context) =>
      api.mine(asteroidId, craft, planetMutationOrigin(context) ?? undefined),
    onMutate: lane.enter,
    onSuccess: (result) => { playSound('launch'); haptic('commit'); return apply(result); },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

/** Send craft to a wreck field. Invalidates the same things a mining run does. */
export function useHarvest() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const apply = useApplyMiningResult(activePlanetId);
  const lane = useMiningMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: ({ fieldId, craft }: { fieldId: string; craft: number }, context) =>
      api.harvest(fieldId, craft, planetMutationOrigin(context) ?? undefined),
    onMutate: lane.enter,
    onSuccess: (result) => { playSound('launch'); return apply(result); },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

/** Turn only an outbound Prospector run around and apply its physical return leg. */
/**
 * Call an owned outbound fleet through its native recall lane.
 *
 * NO OPTIMISTIC UPDATE, unlike the mining recall beside it. A turn-around rewrites the flight's
 * arrival and its whole drawn leg, and the honest version of that picture is the one the server
 * computes — guessing it here would put a squadron on the disc flying a line the server never
 * agreed to, for as long as the refetch takes.
 */
export function useRecallFlight() {
  const api = useApi();
  const invalidate = useInvalidator();
  return useMutation({
    mutationFn: async ({ missionId, pirate, monument, trade, unknownSignal, baseSignal }: FlightRecallInput) => {
      if (baseSignal) return api.recallBaseSignal(missionId);
      if (unknownSignal) return api.recallUnknownSignal(missionId);
      if (trade) return api.recallTrade(missionId);
      if (monument) return api.recallMonumentFlight(missionId);
      return pirate === true ? api.recallPirateRaid(missionId) : api.recallFlight(missionId);
    },
    onSuccess: (_result, { pirate, monument, trade, unknownSignal, baseSignal }) => {
      invalidate(keys.pending, keys.planet, keys.planets, ...(pirate === true ? [keys.pirates] : []),
        ...(unknownSignal || baseSignal ? [keys.unknownSignals] : []),
        ...(trade ? [keys.traffic, keys.notifications] : []),
        ...(monument ? [keys.monuments, keys.galaxy, keys.traffic, keys.notifications, keys.reports, keys.clanWar, keys.season] : []));
    },
  });
}

export function useRecallMining() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const apply = useApplyMiningResult(activePlanetId);
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ runId }: { runId: string; originPlanetId?: string }) =>
      api.recallMining(runId),
    onMutate: async ({ originPlanetId }) => {
      const originId = originPlanetId ?? activePlanetId;
      const capitalId = client.getQueryData<PlanetsView>(keys.planets)?.capitalPlanetId
        ?? client.getQueryData<PlanetView>(keys.planet)?.planet.id;
      const legacyCapital = activePlanetId === null && (!originId || originId === capitalId);
      const turn = await enterMiningTurn(
        client, planetLaneId(client, legacyCapital ? null : originId),
      );
      try {
        await Promise.all([
          client.cancelQueries({ queryKey: keys.miningStatus }),
          client.cancelQueries({ queryKey: keys.pending }),
        ]);
        return turn;
      } catch (error) {
        turn.release();
        throw error;
      }
    },
    onSuccess: apply,
    onSettled: (_data, _error, _vars, turn) => { turn?.release(); },
  });
}

/** IRREVERSIBLE. The confirmation lives in the UI; the server has no recall. */
export function useLaunch() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const client = useQueryClient();
  const invalidate = useInvalidator();
  const apply = useApplyPlanet();
  const lane = usePlanetMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (
      { targetPlanetId, fleet, acknowledgeShieldLoss, pace, acknowledgeRadiation, admiral, originBody, targetBody, capsules = [], expectedHonorTier, includeCommander }:
      {
        targetPlanetId: string; fleet: Fleet; acknowledgeShieldLoss?: boolean; pace?: MissionPace;
        acknowledgeRadiation?: boolean; admiral?: boolean; originBody?: WorldBody; targetBody?: WorldBody;
        /** Sentez capsules (v1) or battle capsule counts (v2) carried with this raid. */
        capsules?: readonly CapsuleIdView[] | CapsuleCounts;
        expectedHonorTier?: HonorBenefitTier;
        includeCommander?: boolean;
      },
      context,
    ) => {
      const planetId = planetMutationOrigin(context);
      const bodies = originBody || targetBody ? { originBody, targetBody } : undefined;
      return planetId
        ? api.launch(planetId, targetPlanetId, fleet, acknowledgeShieldLoss, pace, acknowledgeRadiation, admiral, bodies, capsules, expectedHonorTier, includeCommander)
        : api.launch(targetPlanetId, fleet, undefined, acknowledgeShieldLoss, pace, acknowledgeRadiation, admiral, bodies, capsules, expectedHonorTier, includeCommander);
    },
    onMutate: lane.enter,
    onSuccess: async (result, { targetPlanetId }) => {
      playSound('launch');
      if (isStarterMode() && client.getQueryData<GalaxyView>(keys.galaxy)?.planets.find(world => world.id === targetPlanetId)?.body === 'VESSEL') {
        firstTimeOnly('ship', 'vessel_first_pvp');
      }
      /**
       * THE SQUADRON IS ON THE DISC BEFORE THE SHEET HAS FINISHED CLOSING. D53.
       *
       * This is the tap the whole game is built around and it had the worst wait
       * in it: the fleet did not exist on screen until a second request came back
       * with it. Both lists are in the answer now, in the shape the cache already
       * holds, so the leg starts interpolating on the frame the response lands.
       */
      await Promise.all([
        apply(result.planet),
        /**
         * AND THE PENDING LIST, WHICH IS THE ONE THAT DRAWS THE SQUADRON.
         *
         * `useArrivals` invalidates this key on every due arrival, so a launch
         * pressed while one of those reads is in the air had its brand new fleet
         * overwritten by a list that predates it — the craft appeared on the disc
         * and then blinked out.
         */
        client.cancelQueries({ queryKey: keys.pending }),
      ]);
      client.setQueryData(keys.pending, { pending: result.pending });
      // The commander ship may have left with it (Y9); the base's parked fleet and raid clock follow too.
      invalidate(keys.galaxy, keys.intel, keys.rewards, keys.dailyQuests, keys.commanderShip, keys.synthesis, keys.v2Base, keys.v2Raids);
    },
    onError: () => {
      // A failed launch leaves the client cache aligned with the server at once: never leave ships vanished.
      invalidate(
        keys.planet,
        ...(activePlanetId ? [keys.planetById(activePlanetId)] : []),
        keys.planets,
        keys.pending,
        keys.v2Base,
        keys.v2Raids,
      );
    },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

export function useTransfer(originPlanetId: string) {
  const api = useApi();
  const client = useQueryClient();
  const apply = useApplyPlanet();
  const invalidate = useInvalidator();
  const lane = usePlanetMutationLane(originPlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: ({ targetPlanetId, fleet, cargo, pace, returnPlan, acknowledgeRadiation, originBody, targetBody, capsules, expectedHonorTier }: {
      targetPlanetId: string;
      fleet: Fleet;
      cargo: { alloy: number; crystal: number; deuterium: number };
      pace?: MissionPace;
      returnPlan: TransferReturnPlan;
      /** The commander has read what radiation on this route would take (plan D10). */
      acknowledgeRadiation?: boolean;
      originBody?: WorldBody;
      targetBody?: WorldBody;
      /** Sentez: Optik Örtü is the only capsule a transfer may wear. */
      capsules?: readonly CapsuleIdView[];
      expectedHonorTier?: HonorBenefitTier;
    }, context) => api.transfer(
      requiredPlanetMutationOrigin(context), targetPlanetId, fleet, cargo, pace, returnPlan, acknowledgeRadiation,
      originBody || targetBody ? { originBody, targetBody } : undefined, capsules,
      expectedHonorTier,
    ),
    onMutate: lane.enter,
    onSuccess: async (result) => {
      playSound('cargo');
      await Promise.all([
        apply(result.planet),
        client.cancelQueries({ queryKey: keys.pending }),
      ]);
      client.setQueryData(keys.pending, { pending: result.pending });
      invalidate(keys.traffic, keys.galaxy, keys.planets, keys.synthesis);
    },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

export function useSettlement() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const client = useQueryClient();
  const apply = useApplyPlanet();
  const invalidate = useInvalidator();
  const lane = usePlanetMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: ({ targetPlanetId, capsules = [] }: { targetPlanetId: string; capsules?: readonly CapsuleIdView[] }, context) =>
      api.settle(requiredPlanetMutationOrigin(context), targetPlanetId, capsules),
    onMutate: lane.enter,
    onSuccess: async (result) => {
      await Promise.all([
        apply(result.planet),
        client.cancelQueries({ queryKey: keys.pending }),
      ]);
      client.setQueryData(keys.pending, { pending: result.pending });
      invalidate(keys.traffic, keys.galaxy, keys.planets, keys.synthesis);
    },
    onSettled: (_data, _error, _targetPlanetId, turn) => { lane.leave(turn); },
  });
}

export function useBuildDeathStar() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const apply = useApplyPlanet();
  const invalidate = useInvalidator();
  const lane = usePlanetMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (_vars, context) => api.buildDeathStar(requiredPlanetMutationOrigin(context)),
    onMutate: lane.enter,
    onSuccess: async (result) => {
      await apply(result.planet);
      invalidate(keys.leaderboard);
    },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  } satisfies UseMutationOptions<Awaited<ReturnType<typeof api.buildDeathStar>>, Error, void, MutationTurn>);
}

export function useBuildRadiationBomb(planetId: string) {
  const api = useApi();
  const apply = useApplyPlanet();
  const lane = usePlanetMutationLane(planetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (level: 1 | 2 | 3, context) => api.buildRadiationBomb(requiredPlanetMutationOrigin(context), level),
    onMutate: lane.enter,
    onSuccess: async result => { await apply(result.planet); },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

export function useLaunchRadiationBomb(planetId: string) {
  const api = useApi();
  const invalidate = useInvalidator();
  const lane = usePlanetMutationLane(planetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (input: { level: 1 | 2 | 3; target: { kind: 'PLANET' | 'MONUMENT'; id: string; body?: WorldBody };
      key: string; acknowledgeShieldLoss: boolean }, context) => api.launchRadiationBomb(
      requiredPlanetMutationOrigin(context), input.level, input.target, input.key, input.acknowledgeShieldLoss),
    onMutate: lane.enter,
    onSuccess: () => {
      playSound('launch');
      invalidate(keys.planetById(planetId), keys.planets, keys.galaxy, keys.traffic, keys.pending);
    },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  });
}

/**
 * LOAD ONE INTERCEPTION CHARGE. T10, wired in T12.
 *
 * The weapon's own shape, because it is the same asset lifecycle — and it answers
 * with the full planet view (D53), so nothing is refetched to learn the charge is
 * building. No prediction: the server checks an EFFECTIVE Radar rung and a live
 * research row, and D53's rule is that only certain outcomes may be predicted.
 */
export function useBuildInterceptor() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const apply = useApplyPlanet();
  const lane = usePlanetMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (_vars, context) => api.buildInterceptor(requiredPlanetMutationOrigin(context)),
    onMutate: lane.enter,
    onSuccess: async (result) => { await apply(result.planet); },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  } satisfies UseMutationOptions<Awaited<ReturnType<typeof api.buildInterceptor>>, Error, void, MutationTurn>);
}

/** Install the active world's probe battery (2026-11-24). */
export function useInstallProbeBattery() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const apply = useApplyPlanet();
  const lane = usePlanetMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (_vars, context) => api.installProbeBattery(requiredPlanetMutationOrigin(context)),
    onMutate: lane.enter,
    onSuccess: async (result) => { await apply(result.planet); },
    onSettled: (_data, _error, _vars, turn) => { lane.leave(turn); },
  } satisfies UseMutationOptions<Awaited<ReturnType<typeof api.installProbeBattery>>, Error, void, MutationTurn>);
}

export function useLaunchDeathStar() {
  const api = useApi();
  const { activePlanetId } = useWorld();
  const client = useQueryClient();
  const apply = useApplyPlanet();
  const invalidate = useInvalidator();
  const lane = usePlanetMutationLane(activePlanetId);
  return useMutation({
    meta: lane.meta,
    mutationFn: (input: string | { targetPlanetId: string; targetBody?: WorldBody }, context) => {
      const targetPlanetId = typeof input === 'string' ? input : input.targetPlanetId;
      const targetBody = typeof input === 'string' ? undefined : input.targetBody;
      return api.launchDeathStar(requiredPlanetMutationOrigin(context), targetPlanetId, targetBody);
    },
    onMutate: lane.enter,
    onSuccess: async (result) => {
      playSound('launch');
      await Promise.all([
        apply(result.planet),
        client.cancelQueries({ queryKey: keys.pending }),
      ]);
      client.setQueryData(keys.pending, { pending: result.pending });
      invalidate(keys.traffic, keys.galaxy, keys.planets, keys.leaderboard);
    },
    onSettled: (_data, _error, _targetPlanetId, turn) => { lane.leave(turn); },
  });
}

/** Ay F5/F9: list this commander's Gözcü route scans. */
export function useMoonScans(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: ['moon-scans'] as const,
    queryFn: api.moonScans,
    enabled,
    staleTime: 30_000,
  });
}

/** Ay F3b/F9: switch an in-flight single raid between PLANET and MOON. */
export function useRetargetMission() {
  const api = useApi();
  const invalidate = useInvalidator();
  return useMutation({
    mutationFn: ({ missionId, body }: { missionId: string; body: WorldBody }) =>
      api.retargetMission(missionId, body),
    onSuccess: () => {
      invalidate(keys.pending, keys.traffic);
    },
  });
}
