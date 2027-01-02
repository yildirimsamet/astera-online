import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import {
  RECONNECT_RESYNC_MAX_MS,
  RESUME_RESYNC_MS,
  STRATEGIC_SIGHT_CONSISTENCY_MS,
  SUPERSEDED_RETRY_MS,
  useEventStream,
} from '../src/session/useEventStream.js';
import { EVENT_REFRESH_GAP_MS } from '../src/api/eventRefresh.js';
import { TRAFFIC } from '@astera/rules';
import { CALM_NET_MS, NET_MS, safetyNetMs, trafficPollMs } from '../src/api/liveChannel.js';
import { COALESCE_MS, HEAVY_COALESCE_MS } from '../src/session/shardEvents.js';

/**
 * TWO FAMILIES ON ONE STREAM, AND THEY MUST NOT COST THE SAME. D53.
 *
 * A PLAYER event happened to this commander — a battle resolving, a fleet inbound
 * — and almost anything can have moved, so it refreshes everything at once.
 *
 * A SHARD event happened to somebody ELSE in the same galaxy. It is the half no
 * event could ever announce before, and it is also the half that arrives fifty
 * times in a busy minute. Refreshing everything on each one would turn the feature
 * that makes the disc live into the thing that makes it expensive.
 */

let onEvent: ((kind: string) => void) | null = null;
/**
 * Held so a test can close the socket by hand.
 *
 * A real stream stays open until something breaks it; the fake has to be able to
 * break on demand, because half of what this file now tests is what happens
 * AFTER it does.
 */
let closeSocket: (() => void) | null = null;
/** How many times the loop has opened the socket. */
let opens = 0;
/** The next connections hang without ever opening, as they do with no route to the server. */
let unreachable = false;
let requested: unknown[] = [];

const fakeApi = (): Api =>
  ({
    stream: (handler: (kind: string) => void, _signal: AbortSignal, onOpen?: () => void, options?: { trafficWake: boolean }) => {
      opens += 1;
      requested.push(options);
      onEvent = handler;
      // Opens immediately, as a working connection does.
      if (!unreachable) onOpen?.();
      return new Promise<void>((resolve) => {
        closeSocket = resolve;
      });
    },
  }) as unknown as Api;

const wrapper = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <ApiProvider api={fakeApi()}>{children}</ApiProvider>
      </QueryClientProvider>
    );
  };

describe('the event stream', () => {
  let client: QueryClient;
  /** Which keys were asked to refetch, in order. */
  let asked: string[];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    onEvent = null;
    closeSocket = null;
    opens = 0;
    unreachable = false;
    requested = [];
    asked = [];
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.invalidateQueries = (filters?: { queryKey?: readonly unknown[] }) => {
      asked.push(String(filters?.queryKey?.[0]));
      return Promise.resolve();
    };
  });

  afterEach(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const mount = (onRollover?: () => void) => renderHook(() => {
    useEventStream(true, onRollover);
  }, { wrapper: wrapper(client) });

  /** Start an assertion after the mandatory first-open catch-up has completed. */
  const mountCaughtUp = (onRollover?: () => void) => {
    const view = mount(onRollover);
    asked = [];
    return view;
  };

  const setVisibility = (value: 'hidden' | 'visible'): void => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  };
  const hide = (): void => { setVisibility('hidden'); };
  const show = (): void => { setVisibility('visible'); };

  const fire = (kind: string): void => {
    act(() => {
      onEvent?.(kind);
    });
  };


  /**
   * ONE READ FOR A BURST, AND THE NET ONLY UNDER A DEAD CHANNEL. Query plan, 2026-11-03.
   */
  it('answers the first event of a burst at once and the rest with one read after the gap', () => {
    mountCaughtUp();
    fire('raided');
    expect(asked.filter(key => key === 'planets')).toHaveLength(1);
    fire('raided');
    fire('fleet_returned');
    expect(asked.filter(key => key === 'planets')).toHaveLength(1);
    act(() => { vi.advanceTimersByTime(EVENT_REFRESH_GAP_MS); });
    expect(asked.filter(key => key === 'planets')).toHaveLength(2);
  });

  /**
   * THE COMMON EVENTS NAME THEIR READS. Query plan, 2026-11-03.
   *
   * About one production request in five was a read answering a single notification: a
   * fleet landing re-read the DM count, the clan badge and the 193 KB galaxy, 23 reads in
   * all. Those have events of their own, so a landing asks only for what a landing moves.
   */
  const OWN_LANDING = ['notifications', 'pending', 'planet', 'planets', 'reports', 'rewards', 'traffic', 'mining'];
  const WALLED_OFF = ['dm', 'chat', 'galaxy', 'monuments', 'pirates', 'intel', 'galaxy-events', 'unknown-signals'];

  it.each(['fleet_returned', 'target_gone', 'mining_arrival'])('%s reads what a landing moves, and no more', (kind) => {
    mountCaughtUp();
    fire(kind);
    for (const key of OWN_LANDING) expect(asked.some(each => each.startsWith(key))).toBe(true);
    for (const key of WALLED_OFF) expect(asked).not.toContain(key);
  });

  it('a probe report also reads the intel and the galaxy that remembers the world', () => {
    mountCaughtUp();
    fire('probe_report');
    for (const key of [...OWN_LANDING, 'intel', 'galaxy']) expect(asked.some(each => each.startsWith(key))).toBe(true);
    expect(asked).not.toContain('dm');
  });

  it.each(['raided', 'colony_lost', 'a_kind_from_a_newer_server'])('%s still refreshes everything', (kind) => {
    mountCaughtUp();
    fire(kind);
    for (const key of ['galaxy', 'monuments', 'intel']) expect(asked).toContain(key);
  });

  /**
   * THE CHANNEL TAKES OVER FROM THE FIVE-SECOND POLL, ONCE THE SERVER SAYS IT WILL. Query plan, 2026-11-03.
   */
  it('asks the server to wake it for traffic', () => {
    const view = mountCaughtUp();
    expect(requested).toEqual([{ trafficWake: true }]);
    view.unmount();
  });

  it('keeps polling traffic until the server says it will wake this client', () => {
    const view = mountCaughtUp();
    expect(trafficPollMs()).toBe(TRAFFIC.refreshMs);
    fire('shard:traffic-wake-on');
    expect(trafficPollMs()).toBe(CALM_NET_MS);
    view.unmount();
    expect(trafficPollMs()).toBe(TRAFFIC.refreshMs);
  });

  it('goes back to polling, and arms it now, when the channel drops', async () => {
    const view = mountCaughtUp();
    fire('shard:traffic-wake-on');
    asked = [];
    unreachable = true;
    await act(async () => {
      closeSocket?.();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(trafficPollMs()).toBe(TRAFFIC.refreshMs);
    expect(asked).toContain('traffic');
    view.unmount();
  });

  it('polls for itself while the server cannot watch', () => {
    const view = mountCaughtUp();
    fire('shard:traffic-wake-on');
    asked = [];
    fire('shard:traffic-wake-off');
    expect(trafficPollMs()).toBe(TRAFFIC.refreshMs);
    expect(asked).toEqual(['traffic']);
    fire('shard:traffic-wake-on');
    expect(trafficPollMs()).toBe(CALM_NET_MS);
    view.unmount();
  });

  it('calls off a burst\'s waiting read when it is taken down', () => {
    const view = mountCaughtUp();
    fire('raided');
    fire('raided');
    asked = [];
    view.unmount();
    act(() => { vi.advanceTimersByTime(EVENT_REFRESH_GAP_MS * 2); });
    expect(asked).toEqual([]);
  });

  it('reads traffic when woken, and nothing else', () => {
    mountCaughtUp();
    fire('shard:traffic');
    act(() => { vi.advanceTimersByTime(HEAVY_COALESCE_MS + 1_000); });
    expect(asked).toEqual(['traffic']);
  });

  it('does not count the promise of a wake as anything to read', () => {
    mountCaughtUp();
    fire('shard:traffic-wake-on');
    act(() => { vi.advanceTimersByTime(HEAVY_COALESCE_MS + 1_000); });
    expect(asked).toEqual([]);
  });

  it('leaves a wake for when the player is back, as the poll it replaces stopped too', () => {
    mountCaughtUp();
    hide();
    fire('shard:traffic');
    act(() => { vi.advanceTimersByTime(100); });
    expect(asked).toEqual([]);
    show();
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(asked).toEqual(['traffic']);
  });

  it('does not hold the first event back behind the catch-up read of an opening', () => {
    mountCaughtUp();
    fire('private:clan-aid');
    expect(asked.length).toBeGreaterThan(0);
  });

  it('slows the safety net while the stream is open and restores it when it closes', async () => {
    const view = mountCaughtUp();
    expect(safetyNetMs()).toBe(CALM_NET_MS);
    unreachable = true;
    await act(async () => {
      closeSocket?.();
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(safetyNetMs()).toBe(NET_MS);
    view.unmount();
  });

  it('restores the safety net when the stream is taken down', () => {
    const view = mountCaughtUp();
    view.unmount();
    expect(safetyNetMs()).toBe(NET_MS);
  });

  it('refreshes only chat recognition reads after a manual supporter change', () => {
    mountCaughtUp();
    fire('global:chat-badges');
    act(() => { vi.advanceTimersByTime(COALESCE_MS + 1); });
    expect([...asked].sort()).toEqual(['chat', 'clan', 'dm']);
  });

  it('refreshes everything when something happens to you', () => {
    mountCaughtUp();
    fire('raided');
    // Every read a resolved event can change, immediately and with no window.
    expect(asked).toContain('planet');
    expect(asked).toContain('reports');
    expect(asked).toContain('notifications');
    expect(asked).toContain('traffic');
    expect(asked.length).toBeGreaterThan(6);
  });

  /** v2 G5 + V-04: a fleet reaching a base, or one reaching yours, moves only the raids, base, pending and rewards — never the 22-read resync. */
  it('reads only the raids, the base, pending, rewards and the day’s jobs on a v2 raid event, without the blanket resync', () => {
    client.setQueryData(keys.v2Raids, []);
    mountCaughtUp();
    fire('raid');
    // The base, its raids, its log, Trophy Road and Victory Chest all sit under `v2`, plus `pending`, `rewards` and `dailyQuests`.
    expect(asked.filter((k) => k === 'v2')).toHaveLength(5);
    expect(asked).toContain('pending');
    expect(asked).toContain('rewards');
    expect(asked).toContain('dailyQuests');
    expect(asked).toHaveLength(8);
    for (const key of ['galaxy', 'chat', 'dm', 'clan', 'planets']) expect(asked).not.toContain(key);
  });

  /** V-05: v2 build_complete refreshes the base, its own world (the galaxy's launch sheet), pending and rewards, not the v1 galaxy or planets. */
  it('refreshes v2Base, its world, pending, rewards, the welcome box and the day’s jobs on build_complete when on a v2 server', () => {
    client.setQueryData(keys.v2Base, {});
    mountCaughtUp();
    fire('build_complete');
    expect([...new Set(asked)].sort()).toEqual(['dailyQuests', 'pending', 'planet', 'rewards', 'v2', 'welcome']);
  });

  it('a commander on the old game asks for no raids', () => {
    mountCaughtUp();
    fire('raid');
    expect(asked).not.toContain('v2');
  });

  /**
   * A FINISHED BUILD OR RESEARCH IS ABOUT ONE WORLD. Resource analysis 2026-10-13.
   * They arrived unrouted and re-read all twenty-seven payloads; sensor and public
   * world changes already have their own events (`private:sensors`, `shard:world`).
   */
  it.each([
    // `planets` writes every world's own view as it lands (F1.8 Q15): no second `planet` read.
    ['build_complete', ['galaxy', 'pending', 'planets', 'rewards']],
    ['research_complete', ['mining', 'pending', 'planets', 'rewards']],
    ['death_star_ready', ['pending', 'planets']],
  ])('refreshes only the world reads when %s', (kind, expected) => {
    mountCaughtUp();
    fire(kind);
    expect([...new Set(asked)].sort()).toEqual(expected);
  });

  /** The galaxy's readings are copied off `intel` as it lands (F1.8 Q15): one telescope read, not two. */
  it('reads a watched world\'s new reading once', () => {
    mountCaughtUp();
    fire('private:sight');
    act(() => { vi.advanceTimersByTime(COALESCE_MS + 1); });
    expect([...new Set(asked)]).toEqual(['intel']);
  });

  /** A lost stream can have lost a `shard:galaxy-event`; a map refresh no longer covers the calendar (F1.8 Q14). */
  it('re-reads the event calendar on a resync', () => {
    mountCaughtUp();
    fire('raided');
    expect(asked).toContain('galaxy-events');
  });

  it('puts a returned probe onto both the Intel screen and the galaxy immediately', () => {
    mountCaughtUp();
    fire('probe_report');
    expect(asked).toContain('intel');
    expect(asked).toContain('galaxy');
    expect(asked).toContain('notifications');
  });

  it('refreshes monument waves and dispatch access when a participant enters the personal cycle', () => {
    mountCaughtUp();
    fire('private:monument');
    act(() => { vi.advanceTimersByTime(COALESCE_MS + 1); });
    expect(asked).toContain('monuments');
    expect(asked).toContain('planet');
    expect(asked).toContain('pending');
    expect(asked).toContain('clan');
    expect(asked).not.toContain('leaderboard');
  });

  it('refreshes only announcements immediately when an operator publishes', () => {
    mountCaughtUp();
    fire('global:announcement');
    expect(asked).toEqual(['announcements']);
  });

  it('refreshes only sight projections when a private sensor epoch changes', () => {
    mountCaughtUp();
    fire('private:sensors');
    expect(asked.sort()).toEqual(['galaxy', 'mining', 'pirates', 'traffic']);
  });

  it('rechecks strategic sight after replica caches have observed the interception', () => {
    mountCaughtUp();
    fire('private:strategic-sight');
    expect(asked.toSorted()).toEqual(['pending', 'traffic']);

    act(() => {
      vi.advanceTimersByTime(STRATEGIC_SIGHT_CONSISTENCY_MS);
    });
    expect(asked.toSorted()).toEqual(['pending', 'traffic', 'traffic']);
  });

  /**
   * THE WEAPON THAT WAS SHOT AT LEAVES YOUR OWN LIST WHEN THE INTERCEPTOR LEAVES ITS WORLD.
   * Owner, 2026-10-16: *"Patlayan füzeler zamanı gelince patlamamış gibi hedef gezegende yanlış
   * animasyon oynatıyor mu?"* The attacker's own Death Star or bomb is drawn from `pending`,
   * the defender's siren is a `pending` row too, and the server resolves the weapon the
   * instant the interceptor launches. Refreshing only `traffic` left the own copy flying
   * beside the interceptor scene's copy, on through the fireball, until the collision's
   * shard eight seconds later.
   */
  it('drops the shot-at weapon from the participants’ own list as the interceptor launches', () => {
    mountCaughtUp();
    fire('private:strategic-sight');
    expect(asked).toContain('pending');
  });

  /**
   * THE ONE THAT KEEPS A LIVENESS FEATURE FROM BECOMING A LOAD PROBLEM.
   *
   * A neighbour launching changes exactly one list. If a shard event took the
   * blanket path, three hundred clients would each refetch the whole live set — including
   * `/api/galaxy`, which carries a telescope reading per watched world — every
   * time anybody in the galaxy pressed launch.
   */
  it('reads one list for a neighbour launching, not eight', () => {
    mountCaughtUp();
    fire('shard:launch');
    // Nothing yet: shard events are gathered before they are acted on.
    expect(asked).toEqual([]);

    act(() => {
      vi.advanceTimersByTime(STRATEGIC_SIGHT_CONSISTENCY_MS);
    });
    expect(asked).toEqual(['traffic']);
  });

  it('reads traffic once after replica caches observe a shard launch', () => {
    mountCaughtUp();
    fire('shard:launch');

    act(() => {
      vi.advanceTimersByTime(COALESCE_MS);
    });
    expect(asked).toEqual([]);

    act(() => {
      vi.advanceTimersByTime(STRATEGIC_SIGHT_CONSISTENCY_MS - COALESCE_MS);
    });
    expect(asked).toEqual(['traffic']);
  });

  /**
   * WOKEN, A LAUNCH COSTS NO READ (owner, 2026-11-04). These kinds were a quarter of all
   * requests and most of them are outside this commander's sight, which the server works
   * out for them right after hearing of the event and wakes them only if something changed.
   */
  it.each([
    ['shard:launch', []],
    ['shard:mining', ['mining']],
    ['shard:arrival', ['mining']],
    ['shard:pirate', ['mining', 'pirates']],
  ])('reads no traffic for %s while the server is watching for it', (kind, reads) => {
    mountCaughtUp();
    fire('shard:traffic-wake-on');
    asked = [];
    fire(kind);
    act(() => {
      vi.advanceTimersByTime(STRATEGIC_SIGHT_CONSISTENCY_MS + 250);
    });
    expect(asked.toSorted()).toEqual(reads);
  });

  it('keeps reading traffic for what the watch does not stand in for', () => {
    mountCaughtUp();
    fire('shard:traffic-wake-on');
    for (const kind of ['shard:traffic', 'shard:control', 'shard:impact', 'shard:transfer']) {
      asked = [];
      fire(kind);
      act(() => {
        vi.advanceTimersByTime(STRATEGIC_SIGHT_CONSISTENCY_MS + 250);
      });
      expect(asked, kind).toContain('traffic');
    }
  });

  it('reads traffic for a launch again once the server has stopped watching', () => {
    mountCaughtUp();
    fire('shard:traffic-wake-on');
    fire('shard:traffic-wake-off');
    act(() => {
      vi.advanceTimersByTime(STRATEGIC_SIGHT_CONSISTENCY_MS + 250);
    });
    asked = [];
    fire('shard:launch');
    act(() => {
      vi.advanceTimersByTime(STRATEGIC_SIGHT_CONSISTENCY_MS + 250);
    });
    expect(asked).toEqual(['traffic']);
  });

  it('collapses a burst from a busy galaxy into one pass', () => {
    mountCaughtUp();
    for (let i = 0; i < 6; i += 1) fire('shard:launch');
    fire('shard:arrival');

    act(() => {
      vi.advanceTimersByTime(STRATEGIC_SIGHT_CONSISTENCY_MS);
    });
    // Seven events, two lists, each read once.
    expect(asked.sort()).toEqual(['mining', 'traffic']);
  });

  /**
   * A player event must not be delayed by the coalescing window. A battle
   * resolving is the thing the player is actually waiting for, and a quarter of a
   * second is a quarter of a second too many when the answer already exists.
   */
  it('never puts a player event behind the shard window', () => {
    mountCaughtUp();
    fire('shard:launch');
    fire('raided');
    // The raid is already through; only the launch is still waiting.
    expect(asked).toContain('reports');
    expect(asked).not.toEqual([]);
  });

  it('moves the session at rollover instead of refetching a vanished world', () => {
    const onRollover = vi.fn();
    mountCaughtUp(onRollover);
    fire('shard:rollover');
    expect(onRollover).toHaveBeenCalledOnce();
    expect(asked).toEqual([]);
  });

  it('reconciles the session when an HTTP request detects a missed move', () => {
    const onPlacement = vi.fn();
    mountCaughtUp(onPlacement);
    act(() => { window.dispatchEvent(new Event('astera:placement-changed')); });
    expect(onPlacement).toHaveBeenCalledOnce();
  });

  it('reconciles the session when the commander changes galaxy', () => {
    const onPlacement = vi.fn();
    mountCaughtUp(onPlacement);
    fire('placement_changed');
    expect(onPlacement).toHaveBeenCalledOnce();
    expect(asked).toEqual([]);
  });

  const restored = (): Event => {
    const event = new Event('pageshow');
    Object.defineProperty(event, 'persisted', { value: true });
    return event;
  };

  it('resyncs immediately when a suspended page is restored from the back-forward cache', () => {
    mountCaughtUp();
    act(() => {
      window.dispatchEvent(restored());
      vi.advanceTimersByTime(0);
    });
    expect(asked).toContain('traffic');
    expect(asked).toContain('pending');
    expect(asked).toContain('galaxy');
  });

  /** The challenge's week turns by the clock, so no event tells a phone that slept through it. */
  it('re-reads the challenge after a sleep on a v2 server, and never on the old game', () => {
    const wake = (): readonly unknown[] => {
      const read = vi.spyOn(client, 'invalidateQueries');
      act(() => {
        window.dispatchEvent(restored());
        vi.advanceTimersByTime(300);
      });
      const seen = read.mock.calls.map(([filters]) => filters?.queryKey);
      read.mockRestore();
      return seen;
    };
    mountCaughtUp();
    expect(wake()).not.toContainEqual(keys.v2Challenge);
    client.setQueryData(keys.v2Base, {});
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(wake()).toContainEqual(keys.v2Challenge);
    // A shared battle may have been paid while the phone slept.
    expect(wake()).toContainEqual(keys.battleShare);
  });

  it('ignores focus and an ordinary pageshow while the page stays visible', () => {
    mountCaughtUp();
    act(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('pageshow'));
      vi.advanceTimersByTime(0);
    });
    expect(asked).toEqual([]);
  });

  it('does not resync after a hide shorter than the resume threshold', () => {
    mountCaughtUp();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    act(() => { vi.advanceTimersByTime(RESUME_RESYNC_MS - 1_000); });
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(0);
    });
    expect(asked).toEqual([]);
  });

  it('coalesces visible lifecycle edges and ignores them while hidden', () => {
    mountCaughtUp();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('online'));
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(0);
    });
    expect(asked).toEqual([]);
    act(() => { vi.advanceTimersByTime(RESUME_RESYNC_MS); });

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(restored());
      vi.advanceTimersByTime(0);
    });
    expect(asked.filter((key) => key === 'planet')).toHaveLength(1);
    expect(asked.filter((key) => key === 'traffic')).toHaveLength(1);
    expect(asked.filter((key) => key === 'galaxy')).toHaveLength(1);
  });

  it('removes lifecycle listeners when the galaxy view unmounts', () => {
    const view = mountCaughtUp();
    view.unmount();
    act(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(restored());
      vi.advanceTimersByTime(0);
    });
    expect(asked).toEqual([]);
  });

  /**
   * ONE READ OF THE WORLD, LATE ENOUGH TO BE CONSISTENT. It used to read at once and
   * again 1.5 s later; the heavy lane reads once, well after every replica's cache
   * has seen the commit (2026-09-19, see `shardEvents.ts`).
   */
  it('reads a changed world once, after the caches have observed it', () => {
    mountCaughtUp();
    fire('shard:world');
    act(() => { vi.advanceTimersByTime(COALESCE_MS); });
    expect(asked.filter((key) => key === 'galaxy')).toHaveLength(0);

    act(() => { vi.advanceTimersByTime(HEAVY_COALESCE_MS); });
    expect(asked.filter((key) => key === 'galaxy')).toHaveLength(1);
    expect(asked.filter((key) => key === 'leaderboard')).toHaveLength(1);
  });

  /* ── coming back after the channel was down ────────────────── */

  /**
   * THE STREAM HAS NO REPLAY, SO A RECONNECTION IS A RESYNC.
   *
   * Every event on this channel is fire-and-forget: no cursor, no backlog, no ids.
   * Whatever happened while the socket was down — a raid resolving, a neighbour
   * launching, a world growing — was simply never delivered, and nothing in the
   * payloads themselves says so.
   *
   * Before this, the only thing that closed the gap was the sixty-second safety-net
   * poll. A proxy dropping the socket, a deploy, or a phone waking from sleep left
   * the disc showing a world up to a minute out of date, with craft parked on their
   * destinations, and nothing on screen admitting it.
   */
  it('closes the initial query/subscription race with a first-open catch-up', () => {
    mount();
    expect(asked, 'the first socket open did not reconcile its query snapshots').toContain('planet');
    expect(asked).toContain('traffic');
    expect(asked).toContain('pending');
    expect(asked).toContain('galaxy');
    expect(asked.length).toBeGreaterThan(6);
  });

  /** Drop the socket and let the reconnect loop's backoff run out. */
  const reconnect = async (): Promise<void> => {
    await act(async () => {
      closeSocket?.();
      // Longer than the capped backoff, so the loop has certainly reopened.
      await vi.advanceTimersByTimeAsync(60_000);
    });
  };

  it('re-reads the whole world when the socket comes back', async () => {
    mountCaughtUp();
    expect(asked).toEqual([]);

    await reconnect();

    expect(asked, 'nothing was re-read after the channel came back').toContain('traffic');
    expect(asked).toContain('pending');
    expect(asked).toContain('planet');
    expect(asked).toContain('mining');
    expect(asked).toContain('galaxy');
  });

  /**
   * ONCE PER RECONNECTION — not once per event, and not on a timer.
   *
   * The cost of a resync is the whole read set, so it has to be tied to the thing
   * that actually loses events: the socket going down and coming back.
   */
  it('resyncs again on a second reconnection', async () => {
    mountCaughtUp();
    await reconnect();
    const first = asked.length;
    expect(first).toBeGreaterThan(6);

    asked = [];
    await reconnect();
    expect(asked).toHaveLength(first);
  });

  it('jitter-coalesces repeated reconnects into one catch-up pass', async () => {
    vi.spyOn(Math, 'random')
      // First reconnect backoff: reopen immediately.
      .mockReturnValueOnce(0)
      // Keep the expensive catch-up pass near the end of its jitter window.
      .mockReturnValueOnce(0.99)
      // A second short close also reopens immediately.
      .mockReturnValue(0);
    mountCaughtUp();

    await act(async () => {
      closeSocket?.();
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(asked, 'catch-up ignored its jitter window').toEqual([]);

    await act(async () => {
      closeSocket?.();
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(asked, 'a flapping socket started a duplicate catch-up').toEqual([]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(RECONNECT_RESYNC_MAX_MS);
    });
    expect(asked.filter((key) => key === 'planet')).toHaveLength(1);
    expect(asked.filter((key) => key === 'pending')).toHaveLength(1);
    expect(asked.filter((key) => key === 'traffic')).toHaveLength(1);
  });

  /** An unmounted tab must not flush a window it armed on the way out. */
  /**
   * A FIFTH TAB MUST NOT START A WAR BETWEEN THE OTHER FOUR. Scaling plan F1.1 (O5).
   *
   * The server keeps three streams per account and closes the oldest as `superseded`.
   * A loop that simply reconnected would supersede the next-oldest, which would
   * reconnect in turn — every tab closing another forever, each pass a full resync.
   * So a superseded tab waits: hidden, until it is shown; shown, until it is focused
   * or a minute has passed. Being superseded is not news about the commander either.
   */
  it('keeps a tab superseded while hidden closed until it is shown again', async () => {
    mountCaughtUp();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    fire('superseded');
    await act(async () => {
      closeSocket?.();
      await vi.advanceTimersByTimeAsync(10 * 60_000);
    });
    expect(opens).toBe(1);
    expect(asked).toEqual([]);

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(opens).toBe(2);
  });

  it('reopens a superseded visible tab only on focus or after a minute', async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    mountCaughtUp();
    fire('superseded');
    await act(async () => {
      closeSocket?.();
      await vi.advanceTimersByTimeAsync(SUPERSEDED_RETRY_MS - 1_000);
    });
    expect(opens).toBe(1);
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(opens).toBe(2);

    fire('superseded');
    await act(async () => {
      closeSocket?.();
      await vi.advanceTimersByTimeAsync(SUPERSEDED_RETRY_MS);
    });
    expect(opens).toBe(3);
  });

  it('drops a pending shard flush on unmount', () => {
    const view = mountCaughtUp();
    fire('shard:launch');
    view.unmount();

    act(() => {
      vi.advanceTimersByTime(COALESCE_MS * 4);
    });
    expect(asked).toEqual([]);
  });
});

// HTTP can detect a missed relocation notification when a suspended tab wakes.
