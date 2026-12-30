import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RaidLogEntry, RaidView } from '../src/api/v2Schemas.js';
import { markAutoRaid } from '../src/v2base/autoRaid.js';
import { galaxyCover } from '../src/lib/galaxyCover.js';
import type { PushDestination } from '../src/platform/push.js';
import { useContext } from 'react';
import { BaseScreenContext, useBaseGame } from '../src/v2base/baseGame.js';

const api = vi.hoisted(() => ({ v2Raids: vi.fn(), v2RaidLog: vi.fn() }));
const felt = vi.hoisted(() => ({ playSound: vi.fn(), haptic: vi.fn() }));
vi.mock('../src/lib/sound.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), playSound: felt.playSound }));
vi.mock('../src/lib/haptics.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), haptic: felt.haptic }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => () => undefined }));
vi.mock('../src/v2base/V2Shell.js', () => ({ V2Shell: ({ shown, story, logAsk, onHands, onTaken }: { shown: boolean; story: string | null; logAsk?: boolean; onHands: (busy: boolean) => void; onTaken: (taken: boolean) => void }) => <><button type="button" onClick={() => { onTaken(false); }}>base drawn</button><button type="button" data-shown={shown} data-story={story ?? ''} data-log={logAsk ?? false}>base screen</button><button type="button" onClick={() => { onHands(true); }}>place</button></> }));
vi.mock('../src/v2base/GemPurchases.js', () => ({ GemPurchases: ({ ready }: { ready: boolean }) => <p>{`gems ${ready ? 'may come' : 'wait'}`}</p> }));
vi.mock('../src/v2base/LiveRaidScreen.js', () => ({ LiveRaidScreen: ({ raid, onDone, onHome }: { raid: RaidView; onDone: () => void; onHome: () => void }) => <><button type="button" onClick={onDone}>{`battle ${raid.id}`}</button><button type="button" onClick={onHome}>go home</button></> }));
vi.mock('../src/v2base/ReplayScreen.js', () => ({ ReplayScreen: ({ raidId }: { raidId: string }) => <div>{`replay ${raidId}`}</div> }));
vi.mock('../src/v2base/AutoRaidEnd.js', () => ({ AutoRaidEnd: ({ entry, onWatch, onDone }: { entry: RaidLogEntry; onWatch: () => void; onDone: () => void }) => <><button type="button" onClick={onDone}>{`end ${entry.id}`}</button><button type="button" onClick={onWatch}>watch it</button></> }));
vi.mock('../src/v2base/VisitScreen.js', () => ({ VisitScreen: ({ target, onClose }: { target: { planetId: string; title: string }; onClose: () => void }) => <button type="button" onClick={onClose}>{`visit ${target.planetId} ${target.title}`}</button> }));
const { BaseGameHost } = await import('../src/v2base/BaseGame.js');

/**
 * THE BASE OVER THE GALAXY (owner 2026-12-03: "evren → galaksi → üs", the base is a third screen). The galaxy stays
 * mounted under it, not drawn and not reachable; a battle covers both, and ends back where the commander stood.
 */
const raid: RaidView = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p1', opponent: 'Vega', arrivesAt: '2026-12-03T12:00:00.000Z',
  orbitExpiresAt: '2026-12-03T12:05:00.000Z', busy: false, aborted: null, result: null, fleet: [] };

function Galaxy() {
  const game = useBaseGame();
  return (
    <div>
      <p>{`galaxy ${String(game?.raids.length ?? 'old')}`}</p>
      <p>{`hands ${String(game?.handsOn ?? false)} on base ${String(game?.onBase ?? false)}`}</p>
      {useContext(BaseScreenContext)}
      <button type="button" onClick={() => { game?.attack(raid); }}>attack</button>
      <button type="button" onClick={() => { game?.watch('r9'); }}>watch</button>
      <button type="button" onClick={() => { game?.visit?.({ planetId: 'p7', title: 'Sable' }); }}>visit</button>
      <button type="button" onClick={() => { game?.openBase(); }}>to base</button>
      <button type="button" onClick={() => { game?.toGalaxy(); }}>to galaxy</button>
      <button type="button" onClick={() => { game?.openStore('ALLOY'); }}>alloy store</button>
      {game?.fought && <><button type="button" onClick={() => { void game.seeResult?.(game.fought?.id ?? ''); }}>{`result ${game.fought.id}`}</button><button type="button" onClick={() => { game.putAway?.(); }}>put away</button></>}
    </div>
  );
}
const host = (open: boolean, over: { onOpen?: () => void; onClose?: () => void; warm?: boolean; uncovered?: boolean; client?: QueryClient; tapped?: PushDestination; onTapped?: () => void } = {}) => (
  <QueryClientProvider client={over.client ?? new QueryClient()}>
    <BaseGameHost commander="Vega" open={open} warm={over.warm ?? false} uncovered={over.uncovered ?? false} onOpen={over.onOpen ?? (() => undefined)} onClose={over.onClose ?? (() => undefined)} tapped={over.tapped ?? null} {...(over.onTapped ? { onTapped: over.onTapped } : {})}><Galaxy /></BaseGameHost>
  </QueryClientProvider>
);

describe('v2 base over the galaxy', () => {
  beforeEach(() => { localStorage.clear(); api.v2Raids.mockResolvedValue([raid]); api.v2RaidLog.mockResolvedValue([]); });
  afterEach(() => { cleanup(); });

  it('a fleet come over its target beeps twice and buzzes lightly, once (owner 2026-12-18: "dıt dıt")', async () => {
    felt.playSound.mockClear();
    felt.haptic.mockClear();
    render(host(false));
    await screen.findByText('galaxy 1');
    await waitFor(() => { expect(felt.playSound).toHaveBeenCalledWith('call'); });
    expect(felt.playSound.mock.calls.filter(([cue]) => cue === 'call')).toHaveLength(1);
    expect(felt.haptic).toHaveBeenCalledWith('warn');
  });

  /** Paid gems (owner 2026-12-23). A visit opens on the base, and the galaxy under it is not drawn until the player goes there. */
  it('a paid pack waits for the screen the player is on, not for the galaxy under the base', async () => {
    render(host(true, { uncovered: true }));
    await screen.findByText('base screen');
    expect(screen.getByText('gems wait')).toBeTruthy();
    act(() => { screen.getByText('base drawn').click(); });
    expect(screen.getByText('gems may come')).toBeTruthy();
    act(() => { screen.getByText('attack').click(); });
    expect(screen.getByText('gems wait')).toBeTruthy();
  });

  /** The base was drawn under the opening screen and the whole delivery played there, unseen. */
  it.each([true, false])('a paid pack waits until the opening screen is gone (on the base: %s)', async (open) => {
    const view = render(host(open));
    await screen.findByText('galaxy 1');
    if (open) { await screen.findByText('base screen'); act(() => { screen.getByText('base drawn').click(); }); }
    expect(screen.getByText('gems wait')).toBeTruthy();
    view.rerender(host(open, { uncovered: true }));
    expect(screen.getByText('gems may come')).toBeTruthy();
  });

  it('a v1 server has no base game', () => {
    render(<Galaxy />);
    expect(screen.getByText('galaxy old')).toBeTruthy();
  });

  it('shows the galaxy, with the raids it must tell of, and draws it while the base is closed', async () => {
    render(host(false));
    await screen.findByText('galaxy 1');
    expect(galaxyCover()).toBeNull();
    expect(screen.queryByText('base screen')).toBeNull();
  });

  /** The base is left by the bottom menu only (owner 2026-12-08 chat, C7: no pinch out to the galaxy). */
  it('the base opens over the galaxy, which stays mounted, undrawn and out of reach', async () => {
    render(host(true));
    await screen.findByText('base screen');
    expect(galaxyCover()).toBe('whole');
    expect(screen.getByText(/^galaxy/).closest('[data-covered]')).not.toBeNull();
  });

  it('once the galaxy is drawn the base is made ready behind it, not shown (H4)', async () => {
    const client = new QueryClient();
    const view = render(host(false, { client }));
    await screen.findByText('galaxy 1');
    expect(screen.queryByText('base screen')).toBeNull();
    view.rerender(host(false, { client, warm: true }));
    const base = await screen.findByText('base screen', {}, { timeout: 4000 });
    expect(base.dataset.shown).toBe('false');
    expect(galaxyCover()).toBeNull();
  });

  it('a base opened once is kept: closing and opening it again rebuilds nothing (H4)', async () => {
    const client = new QueryClient();
    const view = render(host(true, { client }));
    const base = await screen.findByText('base screen');
    expect(base.dataset.shown).toBe('true');
    view.rerender(host(false, { client }));
    expect(screen.getByText('base screen')).toBe(base);
    expect(base.dataset.shown).toBe('false');
    expect(galaxyCover()).toBeNull();
    expect(screen.getByText(/^galaxy/).closest('[data-covered]')).toBeNull();
    view.rerender(host(true, { client }));
    expect(screen.getByText('base screen')).toBe(base);
    expect(base.dataset.shown).toBe('true');
  });

  it('the shell draws the base, so its dock and pages stand over it (owner 2026-12-04, K5)', async () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    render(host(true, { onOpen, onClose }));
    await screen.findByText('base screen');
    expect(screen.getByText('hands false on base true')).toBeTruthy();
    act(() => { screen.getByText('alloy store').click(); });
    expect(onOpen).toHaveBeenCalled();
    expect(screen.getByText('base screen').dataset.story).toBe('ALLOY');
    act(() => { screen.getByText('place').click(); });
    expect(screen.getByText('hands true on base true')).toBeTruthy();
    act(() => { screen.getByText('to galaxy').click(); });
    expect(onClose).toHaveBeenCalled();
  });

  it('a battle covers both and ends where the commander stood', async () => {
    render(host(false));
    await screen.findByText('galaxy 1');
    act(() => { screen.getByText('attack').click(); });
    const battle = await screen.findByText('battle r1');
    expect(galaxyCover()).toBe('whole');
    act(() => { battle.click(); });
    await waitFor(() => { expect(screen.queryByText('battle r1')).toBeNull(); });
    expect(galaxyCover()).toBeNull();
  });

  /** Opened from the galaxy, "back to base" left the player there and they missed the goal card (coordinator 2026-12-27). */
  it('its "back to base" opens the own base, from the galaxy too', async () => {
    const onOpen = vi.fn();
    render(host(false, { onOpen }));
    await screen.findByText('galaxy 1');
    act(() => { screen.getByText('attack').click(); });
    const home = await screen.findByText('go home');
    expect(onOpen).not.toHaveBeenCalled();
    act(() => { home.click(); });
    expect(onOpen).toHaveBeenCalledOnce();
    expect(screen.queryByText('battle r1')).toBeNull();
  });

  it('a clan mate’s base opens over the galaxy and ends back on it (owner 2026-12-26)', async () => {
    render(host(false));
    await screen.findByText('galaxy 1');
    act(() => { screen.getByText('visit').click(); });
    expect(await screen.findByText('visit p7 Sable')).toBeTruthy();
    expect(galaxyCover()).toBe('whole');
    act(() => { screen.getByText('visit p7 Sable').click(); });
    expect(screen.queryByText('visit p7 Sable')).toBeNull();
    expect(galaxyCover()).not.toBe('whole');
  });

  /** A tapped push opens what it speaks of (owner 2026-12-24). */
  it('a tapped "your fleet is ready" opens its battle, read anew, and is taken once', async () => {
    const onTapped = vi.fn();
    const client = new QueryClient();
    // The app was open in the background: what it knows is from before the fleet arrived.
    api.v2Raids.mockResolvedValueOnce([]);
    const view = render(host(true, { client }));
    await screen.findByText('galaxy 0');
    view.rerender(host(true, { client, tapped: { panel: 'planet', planetId: 'p0', open: 'battle', missionId: 'm1' }, onTapped }));
    expect(await screen.findByText('battle r1')).toBeTruthy();
    expect(onTapped).toHaveBeenCalledOnce();
  });

  it('a tapped push for a fleet that has gone home opens no battle, and none of another fleet', async () => {
    render(host(true, { tapped: { panel: 'planet', planetId: 'p0', open: 'battle', missionId: 'm-gone' } }));
    await screen.findByText('galaxy 1');
    await act(async () => { await new Promise((done) => { setTimeout(done, 30); }); });
    expect(screen.queryByText('battle r1')).toBeNull();
  });

  it('a tapped "your base was attacked" asks the base for its log', async () => {
    render(host(true, { tapped: { panel: 'planet', planetId: 'p0', open: 'log', missionId: 'm9' } }));
    await waitFor(() => { expect(screen.getByText('base screen').dataset.log).toBe('true'); });
    expect(screen.queryByText('battle r1')).toBeNull();
  });

  it('a replay opens over the base too', async () => {
    const onOpen = vi.fn();
    render(host(true, { onOpen }));
    await screen.findByText('base screen');
    act(() => { screen.getByText('watch').click(); });
    await screen.findByText('replay r9');
    expect(screen.queryByText('base screen')).toBeNull();
    act(() => { screen.getByText('to base').click(); });
    expect(onOpen).toHaveBeenCalled();
  });
});

/** A fleet that attacked on its own (owner 2026-12-26). */
describe('an attack nobody leads', () => {
  const alone: RaidView = { ...raid, status: 'ACTIVE', auto: true };
  const over: RaidLogEntry = { ...alone, status: 'RESOLVED', result: { stars: 2, percent: 64 }, resolvedAt: '2026-12-03T12:08:00.000Z' };
  const settle = () => act(async () => { await new Promise((done) => { setTimeout(done, 30); }); });
  beforeEach(() => { localStorage.clear(); felt.playSound.mockClear(); api.v2Raids.mockResolvedValue([alone]); api.v2RaidLog.mockResolvedValue([]); });
  afterEach(() => { cleanup(); });

  it('never opens its battle by itself; joined on this phone, a reload comes back to it', async () => {
    render(host(true));
    await screen.findByText('galaxy 1');
    await settle();
    expect(screen.queryByText('battle r1')).toBeNull();
    // It says so, as a fleet come over its target does.
    expect(felt.playSound).toHaveBeenCalledWith('call');
    cleanup();
    markAutoRaid('r1');
    render(host(true));
    expect(await screen.findByText('battle r1')).toBeTruthy();
  });

  it('its result is offered once: opened and closed, it does not come back, nor after a reload', async () => {
    api.v2Raids.mockResolvedValue([]);
    api.v2RaidLog.mockResolvedValue([over]);
    render(host(true));
    const card = await screen.findByText('result r1');
    act(() => { card.click(); });
    const end = await screen.findByText('end r1');
    // The base stays under it: only the replay needs a scene of its own.
    expect(screen.getByText('base screen')).toBeTruthy();
    expect(screen.queryByText('result r1')).toBeNull();
    act(() => { end.click(); });
    expect(screen.queryByText('end r1')).toBeNull();
    cleanup();
    render(host(true));
    await screen.findByText('galaxy 0');
    await settle();
    expect(screen.queryByText('result r1')).toBeNull();
  });

  it('its result goes back to the own base, from the galaxy too', async () => {
    api.v2Raids.mockResolvedValue([]);
    api.v2RaidLog.mockResolvedValue([over]);
    const onOpen = vi.fn();
    render(host(false, { onOpen }));
    const card = await screen.findByText('result r1');
    act(() => { card.click(); });
    const end = await screen.findByText('end r1');
    expect(onOpen).not.toHaveBeenCalled();
    act(() => { end.click(); });
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('from its result the battle may be watched', async () => {
    api.v2Raids.mockResolvedValue([]);
    api.v2RaidLog.mockResolvedValue([over]);
    render(host(true));
    const card = await screen.findByText('result r1');
    act(() => { card.click(); });
    const watch = await screen.findByText('watch it');
    act(() => { watch.click(); });
    expect(await screen.findByText('replay r1')).toBeTruthy();
    expect(screen.queryByText('end r1')).toBeNull();
  });

  it('put away unopened, it is gone too', async () => {
    api.v2Raids.mockResolvedValue([]);
    api.v2RaidLog.mockResolvedValue([over]);
    render(host(true));
    const away = await screen.findByText('put away');
    act(() => { away.click(); });
    expect(screen.queryByText('result r1')).toBeNull();
    cleanup();
    render(host(false));
    await screen.findByText('galaxy 0');
    await settle();
    expect(screen.queryByText('result r1')).toBeNull();
  });

  it('a battle joined here has shown its own end: no second result', async () => {
    markAutoRaid('r1');
    api.v2Raids.mockResolvedValue([]);
    api.v2RaidLog.mockResolvedValue([over]);
    render(host(true));
    await screen.findByText('galaxy 0');
    await settle();
    expect(screen.queryByText('result r1')).toBeNull();
  });

  it('a tapped push joins the battle while it lasts, and opens the result once it is over', async () => {
    const tapped: PushDestination = { panel: 'planet', planetId: 'p0', open: 'battle', missionId: 'm1' };
    render(host(true, { tapped }));
    expect(await screen.findByText('battle r1')).toBeTruthy();
    cleanup();
    localStorage.clear();
    api.v2Raids.mockResolvedValue([]);
    api.v2RaidLog.mockResolvedValue([over]);
    render(host(true, { tapped }));
    expect(await screen.findByText('end r1')).toBeTruthy();
  });
});
