import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keys } from '../src/api/queries.js';
import {
  readsForPlayerEvent,
  COALESCE_MS,
  CONSISTENCY_MS,
  HEAVY_COALESCE_MS,
  isGlobalEvent,
  isPrivateEvent,
  isShardEvent,
  readsForGlobalEvent,
  readsForPrivateEvent,
  readsForShardEvent,
  shardCoalescer,
} from '../src/session/shardEvents.js';

/**
 * WHAT A GALAXY-WIDE EVENT COSTS THIS CLIENT. D53.
 *
 * The broadcast is the thing that makes the disc live, and it is also the easiest
 * way to turn one launch into three hundred simultaneous reads. Both
 * halves are asserted here: that an event moves the right payload, and that a
 * burst of them moves it once.
 */
describe('what a shard event asks the client to read', () => {
  it('recognises the namespace, and only the namespace', () => {
    expect(isShardEvent('shard:launch')).toBe(true);
    expect(isShardEvent('shard:world')).toBe(true);
    expect(isShardEvent('shard:score')).toBe(true);
    expect(isShardEvent('shard:chat')).toBe(true);
    // Notification kinds share this string space and must never be mistaken for
    // one — a shard kind read as a notification would put a line in Signals that
    // nothing wrote, and vice versa.
    expect(isShardEvent('raided')).toBe(false);
    expect(isShardEvent('fleet_returned')).toBe(false);
    expect(isShardEvent('probe_report')).toBe(false);
  });

  it('sends a launch to the one list that carries craft in the air', () => {
    expect(readsForShardEvent('shard:launch')).toEqual([keys.traffic]);
  });

  it('refreshes open Honor target guidance when a season policy changes', () => {
    expect(readsForShardEvent('shard:season')).toContainEqual(['honor-target']);
  });

  /** A resolved raid empties the contact AND leaves a debris field behind. */
  it('sends an arrival to traffic and to the field it may have created', () => {
    expect(readsForShardEvent('shard:arrival')).toEqual([keys.traffic, keys.miningField]);
  });

  it('sends a mining run to both lists it appears on', () => {
    expect(readsForShardEvent('shard:mining')).toEqual([keys.miningField, keys.traffic]);
  });

  /**
   * A PIRATE RAID LEFT, LANDED, OR CAME HOME — AND THIS ROW DID NOT EXIST. D150.
   *
   * The server has published `shard:pirate` since the lane shipped and this table
   * had no case for it, so the kind fell through to the inert default and the whole
   * feature ran on the sixty-second safety net. Three separate things arrived late
   * because of it:
   *
   *   · THE WRECK. A pirate battle leaves a real field at the rendezvous and the
   *     public race to collect it is half of what makes the fight worth watching
   *     (D32). Nobody in the galaxy — including the commander who fought it — was
   *     told to go and look.
   *   · THE CONTACT. The squadron is in `traffic` for both of its legs.
   *   · THE LANE. Unlike the rock field this list SHRINKS: a pirate somebody else
   *     wiped has to leave the disc, and `usePirates` is the only read that says so.
   */
  it('sends a pirate raid to the lane, the contact list and the wreck it leaves', () => {
    expect(readsForShardEvent('shard:pirate')).toEqual([
      keys.traffic,
      keys.miningField,
      keys.pirates,
    ]);
  });

  it('refreshes asteroid entitlement when damage can shrink a sensor post', () => {
    expect(readsForShardEvent('shard:impact')).toContainEqual(keys.miningField);
  });

  it('refreshes asteroid entitlement when a controlled world changes hands', () => {
    expect(readsForShardEvent('shard:control')).toContainEqual(keys.miningField);
  });

  /**
   * THE EXPENSIVE ONE, AND THE REASON THE KINDS ARE THIS NARROW.
   *
   * `/api/galaxy` carries a telescope reading for every world the caller watches
   * and provokes a `lastConfirmedAt` write. Mapping flights to it would refetch
   * the costliest payload in the game on every launch in a fifty-player shard,
   * for a payload a flight cannot change.
   */
  /** Ay §6.22: a gate flash, a birth, a crack or a break all live in the galaxy payload's moon view. */
  it('sends a moon event to the map', () => {
    // The holder's own world view carries the moon too, as a battle's `impact` already refreshes it.
    expect(readsForShardEvent('shard:moons')).toEqual([keys.galaxy, keys.planet, keys.planets]);
  });

  it('never sends a flight to the galaxy payload', () => {
    for (const kind of ['shard:launch', 'shard:arrival', 'shard:mining']) {
      expect(readsForShardEvent(kind), kind).not.toContainEqual(keys.galaxy);
    }
    expect(readsForShardEvent('shard:world')).toEqual([keys.galaxy, keys.leaderboard]);
    expect(readsForShardEvent('shard:score')).toEqual([keys.leaderboard, keys.galaxy]);
    expect(readsForShardEvent('shard:chat')).toEqual([keys.chatMessages, keys.chatUnread]);
    expect(readsForShardEvent('shard:chronicle')).toEqual([keys.chronicle]);
    expect(readsForShardEvent('shard:galaxy-event')).toEqual([
      keys.galaxyEvents,
      keys.notifications,
      keys.chronicle,
      keys.miningField,
    ]);
  });

  /** F1.8 Q14: every map refresh used to re-read the event calendar through the `galaxy` prefix. */
  it('leaves the event calendar alone when the map refreshes', async () => {
    const client = new QueryClient();
    client.setQueryData(keys.galaxy, {});
    client.setQueryData(keys.galaxyEvents, { events: [] });
    await client.invalidateQueries({ queryKey: keys.galaxy });
    expect(client.getQueryState(keys.galaxy)?.isInvalidated).toBe(true);
    expect(client.getQueryState(keys.galaxyEvents)?.isInvalidated).toBe(false);
  });

  /**
   * A kind this client has never heard of must be INERT — not a crash, and not a
   * blanket refetch. Same reasoning as parsing a notification kind as a string:
   * one unknown value must never be able to cost more than it is worth.
   */
  it('does nothing at all with a kind it does not know', () => {
    expect(readsForShardEvent('shard:teleportation')).toEqual([]);
    expect(readsForShardEvent('shard:')).toEqual([]);
  });
});

describe('what a global operator event asks the client to read', () => {
  it('refreshes announcements and nothing from the live galaxy', () => {
    expect(isGlobalEvent('global:announcement')).toBe(true);
    expect(isGlobalEvent('shard:announcement')).toBe(false);
    expect(readsForGlobalEvent('global:announcement')).toEqual([keys.announcements]);
  });

  it('keeps unknown global events inert', () => {
    expect(readsForGlobalEvent('global:something-new')).toEqual([]);
  });
});

describe('the coalescer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads once for a burst, not once per event', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);

    // Four commanders launching in the same second, which is a perfectly ordinary
    // evening in a fifty-player galaxy.
    for (let i = 0; i < 4; i += 1) c.note('shard:launch');
    expect(flush).not.toHaveBeenCalled();

    vi.advanceTimersByTime(COALESCE_MS);
    expect(flush).toHaveBeenCalledTimes(1);
    expect(flush.mock.calls[0]?.[0]).toEqual([keys.traffic]);
  });

  /** Different kinds in one window are merged, and each read appears once. */
  it('merges the reads and never repeats one', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);

    c.note('shard:launch'); // traffic
    c.note('shard:arrival'); // traffic, mining
    c.note('shard:mining'); // mining, traffic
    c.note('shard:impact'); // traffic, galaxy, planet, pending, mining

    vi.advanceTimersByTime(COALESCE_MS);
    expect(flush).toHaveBeenCalledTimes(1);
    const reads = flush.mock.calls[0]?.[0] as readonly (readonly string[])[];
    expect(reads).toHaveLength(5);
    expect(reads).toContainEqual(keys.traffic);
    expect(reads).toContainEqual(keys.miningField);
    expect(reads).toContainEqual(keys.galaxy);
  });

  /**
   * IT IS A COALESCING WINDOW, NOT A POLL.
   *
   * On a quiet galaxy a single event still lands within a quarter second of the
   * instant it names — which is the whole point of replacing a twenty-second
   * timer. A window that batched into fixed ticks would have traded one latency
   * for a smaller one instead of removing it.
   */
  it('still lands within its window on a quiet galaxy', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);
    c.note('shard:launch');
    vi.advanceTimersByTime(COALESCE_MS);
    expect(flush).toHaveBeenCalledTimes(1);
  });

  /** And the window re-arms, so a second burst is not swallowed by the first. */
  it('arms again for the next burst', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);

    c.note('shard:launch');
    vi.advanceTimersByTime(COALESCE_MS);
    c.note('shard:mining');
    vi.advanceTimersByTime(COALESCE_MS);

    expect(flush).toHaveBeenCalledTimes(2);
    expect(flush.mock.calls[1]?.[0]).toEqual([keys.miningField, keys.traffic]);
  });

  /**
   * An unknown kind must not arm a timer that will then flush nothing — that is a
   * wake-up bought for a message this client cannot act on.
   */
  it('does not arm a flush for a kind it cannot act on', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);
    c.note('shard:something-new');
    vi.advanceTimersByTime(COALESCE_MS * 4);
    expect(flush).not.toHaveBeenCalled();
  });

  /** A pending flush must not outlive the component that armed it. */
  it('cancels cleanly', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);
    c.note('shard:launch');
    c.cancel();
    vi.advanceTimersByTime(COALESCE_MS * 4);
    expect(flush).not.toHaveBeenCalled();
  });

  /** And a cancelled coalescer is reusable — the stream reconnects. */
  it('works again after being cancelled', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);
    c.note('shard:launch');
    c.cancel();
    c.note('shard:mining');
    vi.advanceTimersByTime(COALESCE_MS);
    expect(flush).toHaveBeenCalledTimes(1);
    // The launch was cancelled with the timer; only the new event survives.
    expect(flush.mock.calls[0]?.[0]).toEqual([keys.miningField, keys.traffic]);
  });
});

/**
 * THE WHOLE GALAXY IS A HEAVY READ, AND GROWTH IS NOT URGENT. Owner's phone
 * recording, 2026-09-19: `/api/galaxy` is ~475 KB and the ladder ~194 KB in a full
 * thousand-seat galaxy, and every satellite a bot installed made every client read
 * both — twice, with the consistency re-read — which lined up second for second
 * with the recording's 140–214 ms stalls. Growth (`world`, `score`, `clan`) now
 * waits for one read at most every thirty seconds, never sooner than the
 * consistency window after the last event it covers.
 */
describe('the heavy lane', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the galaxy and the ladder once for a stream of growth, thirty seconds on', () => {
    expect(HEAVY_COALESCE_MS).toBe(30_000);
    const flush = vi.fn();
    const c = shardCoalescer(flush);
    for (let second = 0; second < 20; second += 1) {
      c.note(second % 2 === 0 ? 'shard:world' : 'shard:score');
      vi.advanceTimersByTime(1000);
    }
    expect(flush).not.toHaveBeenCalled();
    vi.advanceTimersByTime(HEAVY_COALESCE_MS - 20_000);
    expect(flush).toHaveBeenCalledTimes(1);
    expect(flush.mock.calls[0]?.[0]).toEqual([keys.galaxy, keys.leaderboard]);
  });

  it('never reads sooner than the consistency window after the last event', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);
    c.note('shard:world');
    vi.advanceTimersByTime(HEAVY_COALESCE_MS - 500);
    c.note('shard:world');
    vi.advanceTimersByTime(500);
    expect(flush).not.toHaveBeenCalled();
    vi.advanceTimersByTime(CONSISTENCY_MS);
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it('leaves the quick lane quick', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);
    c.note('shard:world');
    c.note('shard:launch');
    vi.advanceTimersByTime(COALESCE_MS);
    expect(flush).toHaveBeenCalledTimes(1);
    expect(flush.mock.calls[0]?.[0]).toEqual([keys.traffic]);
  });

  it('cancels its pending read too', () => {
    const flush = vi.fn();
    const c = shardCoalescer(flush);
    c.note('shard:world');
    c.cancel();
    vi.advanceTimersByTime(HEAVY_COALESCE_MS * 2);
    expect(flush).not.toHaveBeenCalled();
  });
});

/**
 * WHAT A PRIVATE CLAN EVENT COSTS THIS CLIENT. D114.
 *
 * These are player events, so they legitimately reach past the clan surface — but
 * they arrive at the chat's own ceiling of five per ten seconds per clanmate, and
 * nothing routed them at all: every one fell through to the blanket resync of all
 * twenty-two live reads, for five people at once.
 */
describe('what a private clan event asks the client to read', () => {
  it('reserves sky refresh for sight changes, not ordinary ship commands', () => {
    expect(readsForPrivateEvent('private:vessel')).not.toContainEqual(keys.galaxy);
    expect(readsForPrivateEvent('private:vessel-sight')).toContainEqual(keys.galaxy);
  });

  it('recognises its own namespace and never the shard one', () => {
    expect(isPrivateEvent('private:clan-chat')).toBe(true);
    expect(isPrivateEvent('shard:clan')).toBe(false);
    expect(isShardEvent('private:clan-chat')).toBe(false);
    // Notification kinds share this string space too.
    expect(isPrivateEvent('raided')).toBe(false);
  });

  it('sends a message to the conversation and the beacon, and nowhere else', () => {
    // A flight landing can lift the block on the jump panel, and a repair can change what it carries.
    expect(readsForPrivateEvent('private:vessel')).toContainEqual(keys.migration);
    expect(readsForPrivateEvent('private:vessel-sight')).toContainEqual(keys.migration);
    expect(readsForPrivateEvent('private:clan-chat')).toEqual([keys.clanBadge, keys.clanChat]);
  });

  it('a world written down is read on the galaxy; on a base season its report is on the Intel list too (owner 2026-12-26)', () => {
    expect(readsForPrivateEvent('private:memory')).toEqual([keys.galaxy]);
    expect(readsForPrivateEvent('private:memory', true)).toEqual([keys.galaxy, keys.intel]);
  });

  it('sends a roster change to every surface that names the roster', () => {
    expect(readsForPrivateEvent('private:clan-membership'))
      .toEqual([
        keys.clanBadge,
        // A member more or less moves the clan's week too.
        keys.v2ClanWeek,
        keys.clanHome,
        keys.clanStrength,
        keys.clanEvents,
        keys.galaxy,
        keys.leaderboard,
        keys.season,
      ]);
  });

  /**
   * The one kind that legitimately leaves the clan surface: a convoy that lands
   * puts real ships and real resources on a world, so the planet payload moved.
   */
  it('sends a convoy to the world it changes as well as to the clan surface', () => {
    expect(readsForPrivateEvent('private:clan-aid')).toEqual([
      keys.clanAid, keys.clanHome, keys.planet, keys.planets, keys.pending, keys.traffic,
    ]);
  });

  it('sends a mining launch to every private surface changed on another device', () => {
    expect(readsForPrivateEvent('private:mining')).toEqual([
      keys.miningStatus,
      keys.pending,
      keys.planet,
    ]);
  });

  it('refreshes a pirate U-turn route and the origin world on every device', () => {
    expect(readsForPrivateEvent('private:pirate')).toEqual([
      keys.pending,
      keys.planet,
      keys.planets,
    ]);
  });

  it('refreshes both Telescope surfaces through one read when a watched fleet moves', () => {
    expect(readsForPrivateEvent('private:sight')).toEqual([keys.intel]);
  });

  /**
   * The interceptor scene lives in `traffic`; the weapon it hunts is resolved at that same
   * instant and leaves the participants' own `pending` (owner, 2026-10-16) — or it flew on
   * beside the scene's copy and through the fireball.
   */
  it('refreshes traffic and the participants’ own list for a strategic interception', () => {
    expect(readsForPrivateEvent('private:strategic-sight')).toEqual([keys.traffic, keys.pending]);
  });

  it('refreshes only claimable rewards after a hand grant', () => {
    expect(readsForPrivateEvent('private:reward')).toEqual([keys.rewards]);
  });

  /** A Shopier look paid in another tab arrives (or a refund takes it) while the game is open. */
  it('refreshes only the looks the commander owns when a purchase lands or is refunded', () => {
    expect(readsForPrivateEvent('private:cosmetics')).toEqual([keys.skins]);
  });

  /** Paid gems arrive (owner 2026-12-23): the base holds them, and the delivery waits to be shown. */
  it('asks for the purchases to celebrate and the base when a gem pack is paid', () => {
    expect(readsForPrivateEvent('private:purchase')).toEqual([keys.v2GemPurchases, keys.v2Base]);
  });

  /**
   * The opposite default to the shard table's inert `[]`. A newer server naming a
   * kind this build has never heard of still described something that happened to
   * this commander, so `null` sends the caller to the full resync.
   */
  it('answers null for a kind it does not know, rather than nothing', () => {
    expect(readsForPrivateEvent('private:clan-unheard-of')).toBeNull();
    expect(readsForShardEvent('shard:unheard-of')).toEqual([]);
  });
});

// A booked raid can turn the next launch into a repeat and moves the 24-hour peak (2026-11-12),
// so an open launch card refreshes its Honor guidance too.
it('refreshes Honor receipts, personal economic quotes and launch guidance without a blanket gameplay resync',()=>{
  expect(readsForPrivateEvent('private:honor')).toEqual([keys.reports, keys.planet, keys.planets, keys.leaderboard, ['honor-target']]);
});

/** Reads every open screen keeps mounted: a landing must not pay for them. Query plan, 2026-11-03. */
describe('a landing leaves the always-mounted reads alone', () => {
  it.each(['fleet_returned', 'target_gone', 'mining_arrival', 'probe_report'])('%s', (kind) => {
    const reads = readsForPlayerEvent(kind) ?? [];
    expect(reads.length).toBeGreaterThan(0);
    for (const key of [keys.clanBadge, keys.dmUnread, keys.chatUnread, keys.monuments, keys.pirates, keys.miningField, keys.galaxyEvents, keys.unknownSignals]) {
      expect(reads).not.toContainEqual(key);
    }
  });
});

// V-04 & V-05 (review 2026-12-11, MP-06): v2 `raid` and `build_complete` refresh only the base reads, never the 22-read blanket resync or v1 galaxy.
describe('v2 player events stay narrow', () => {
  it('maps raid to base, raids, log and pending on v2, and nothing on v1', () => {
    // A battle that ended is the day's raid (owner 2026-12-26).
    // The raids-won and trophy rewards open with the raid (owner 2026-12-22: a met reward stayed shut).
    expect(readsForPlayerEvent('raid', true)).toEqual([keys.v2Base, keys.v2Raids, keys.v2RaidLog, keys.pending, keys.rewards, keys.dailyQuests, keys.v2TrophyRoad, keys.v2VictoryChest]);
    expect(readsForPlayerEvent('raid', false)).toEqual([]);
  });

  it('maps build_complete to the base, its world, pending and rewards on v2 while keeping v1 reads unchanged', () => {
    // The Command Center reward opens with its level (owner 2026-12-22). The galaxy's launch sheet reads ships and
    // deuterium off the world, not the base; the gift counts the welcome box a second device may have opened: trained ships could not be sent for three minutes (review 2026-12-23).
    // A day's job pays by what stands on the base, and one taken on a second device says so with this kind (owner 2026-12-26).
    // The post's day is over: its gems, or the news that it is gone (owner 2026-12-25).
    expect(readsForPlayerEvent('battle_share', true)).toEqual([keys.battleShare, keys.notifications]);
    expect(readsForPlayerEvent('build_complete', true)).toEqual([keys.v2Base, keys.planet, keys.pending, keys.rewards, keys.welcome, keys.dailyQuests, keys.v2TrophyRoad, keys.v2VictoryChest]);
    expect(readsForPlayerEvent('build_complete', false)).toEqual([keys.planets, keys.pending, keys.rewards, keys.galaxy]);
  });
});

it('rereads the ad status (and Victory Chest on v2) when a watched ad was settled', () => {
  expect(readsForPrivateEvent('private:ad')).toEqual([keys.ads]);
  expect(readsForPrivateEvent('private:ad', true)).toEqual([keys.ads, keys.v2VictoryChest]);
});
