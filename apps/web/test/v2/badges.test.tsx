import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { COMMUNITY_POLICY_VERSION } from '@astera/rules';
import { settleDoc, starterBase } from '@astera/rules/base2d';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../../src/api/client.js';
import { ApiProvider } from '../../src/api/context.js';
import { keys } from '../../src/api/keys.js';
import { useGoalRewardsWaiting, useNotifications } from '../../src/api/queries.js';
import { baseViewSchema } from '../../src/api/v2Schemas.js';
import i18n from '../../src/i18n/index.js';
import { bellState } from '../../src/lib/bell.js';
import * as clock from '../../src/lib/clock.js';
import { ChatScreen } from '../../src/screens/ChatScreen.js';
import { IntelScreen } from '../../src/screens/IntelScreen.js';
import { readsForPlayerEvent } from '../../src/session/shardEvents.js';
import { SignalsFeed } from '../../src/shell/Signals.js';
import { BaseGameContext, type BaseGame } from '../../src/v2base/baseGame.js';
import { readLogSeen, unseenDefences, writeLogSeen } from '../../src/v2base/battleLog.js';
import { BattleLogSheet } from '../../src/v2base/BattleLogSheet.js';
import { useBaseCommand } from '../../src/v2base/useBaseCommand.js';
import { ChatDoor } from '../../src/v2/hud/GalaxyCorners.js';
import { HudDock } from '../../src/v2/shell/HudDock.js';

/**
 * THE RED COUNTS (owner 2026-12-23): each is lit by news, counts what the player will find behind it, and goes out
 * once that has been shown.
 */
vi.mock('../../src/v2base/RaidLogRow.js', () => ({ RaidLogRow: ({ entry }: { entry: { id: string } }) => <p>{entry.id}</p> }));

const at = new Date('2026-12-23T08:00:00.000Z');
const settle = () => act(async () => { await new Promise((r) => { setTimeout(r, 50); }); });
const setup = () => {
  const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const Wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><ApiProvider api={api}>{children}</ApiProvider></QueryClientProvider>;
  return { api, client, Wrapper };
};
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
beforeEach(async () => { await i18n.changeLanguage('en'); });
afterEach(() => { cleanup(); localStorage.clear(); });

const roundCount = () => document.querySelector('.gk-round__count')?.textContent ?? 'none';
const message = (id: string, language: string) => ({ id, authorPlayerId: 'other', planetId: 'x', username: 'Scout', content: id, language, createdAt: at, self: false });
const page = (id: string, language: string) => ({ pages: [{ messages: [message(id, language)], nextBefore: null }], pageParams: [null] });

function chat(clanUnread = 0) {
  const t = setup();
  vi.spyOn(t.api, 'markChatRead').mockResolvedValue({ ok: true, readAt: at });
  const markClan = vi.spyOn(t.api, 'markClanChatRead').mockResolvedValue({ readAt: at });
  t.client.setQueryData(keys.communityPolicy, { version: COMMUNITY_POLICY_VERSION, acceptedAt: at });
  t.client.setQueryData(keys.dmUnread, { count: 0 });
  t.client.setQueryData(keys.clanBadge, { available: true, membership: { clanId: 'mine', name: 'C', tag: 'C', role: 'MEMBER', matureAt: at, mature: true }, attention: clanUnread > 0, attentionCount: clanUnread, clanChatUnread: clanUnread });
  t.client.setQueryData(keys.chatUnreadFor('en'), { count: 0 });
  return { ...t, markClan };
}

describe('the chat key', () => {
  it('counts the room the player reads, not the game’s language', async () => {
    const t = chat();
    localStorage.setItem('astera.chat.language.v1', 'tr');
    t.client.setQueryData(keys.chatUnreadFor('en'), { count: 3 });
    t.client.setQueryData(keys.chatUnreadFor('tr'), { count: 2 });
    t.client.setQueryData(keys.chatMessagesFor('tr'), page('m1', 'tr'));
    const { rerender } = render(<t.Wrapper><ChatDoor onOpen={vi.fn()} /></t.Wrapper>);
    expect(roundCount()).toBe('2');
    rerender(<t.Wrapper><ChatDoor onOpen={vi.fn()} /><ChatScreen onFocusPlanet={vi.fn()} /></t.Wrapper>);
    await waitFor(() => { expect(roundCount()).toBe('none'); });
  });

  it('follows the player into another room at once', () => {
    const t = chat();
    t.client.setQueryData(keys.chatUnreadFor('ja'), { count: 5 });
    t.client.setQueryData(keys.chatMessagesFor('en'), page('m1', 'en'));
    render(<t.Wrapper><ChatDoor onOpen={vi.fn()} /><ChatScreen onFocusPlanet={vi.fn()} /></t.Wrapper>);
    fireEvent.click(screen.getByRole('button', { name: /^Chat language/ }));
    fireEvent.click(screen.getByRole('radio', { name: '日本語' }));
    expect(roundCount()).toBe('5');
  });

  const adminRooms = (t: ReturnType<typeof chat>, clans: string[]) => {
    t.client.setQueryData(['admin', 'chatScopes'], { clans: clans.map((id) => ({ id, name: id, tag: 'T', galaxy: 'EU' })) });
    vi.spyOn(t.api, 'adminChatScopes').mockResolvedValue({ clans: clans.map((id) => ({ id, name: id, tag: 'T', galaxy: 'EU' })) } as never);
    vi.spyOn(t.api, 'adminClanChat').mockImplementation((id) => Promise.resolve({ messages: [message(`${id}-1`, 'en')], nextBefore: null } as never));
    render(<t.Wrapper><ChatScreen isAdmin initialChannel="clan" onFocusPlanet={vi.fn()} /></t.Wrapper>);
  };
  it('goes out for an admin who reads their own clan’s room', async () => {
    const t = chat(4);
    adminRooms(t, ['other', 'mine']);
    await waitFor(() => { expect(t.markClan).toHaveBeenCalledWith('mine-1'); });
  });
  it('goes out for them even when the membership answers after the messages', async () => {
    const t = chat(4);
    const badge = t.client.getQueryData(keys.clanBadge);
    t.client.removeQueries({ queryKey: keys.clanBadge });
    adminRooms(t, ['mine']);
    await settle();
    act(() => { t.client.setQueryData(keys.clanBadge, badge); });
    await waitFor(() => { expect(t.markClan).toHaveBeenCalledWith('mine-1'); });
  });
  it('is not moved by an admin looking into another clan’s room', async () => {
    const t = chat(4);
    adminRooms(t, ['other']);
    await screen.findByText('other-1');
    await settle();
    expect(t.markClan).not.toHaveBeenCalled();
  });
});

it('a closed private chat comes back with its next message', async () => {
  const t = chat();
  const talk = (last: string, unreadCount: number) => ({ totalUnread: unreadCount, conversations: [{ id: 'c1', peer: { playerId: 'p', username: 'Mira', country: 'TR' }, lastMessage: { id: last, content: 'x', createdAt: at }, unreadCount, blockedByMe: false, canSend: true, unavailableReason: null }] });
  t.client.setQueryData(keys.dmConversations, talk('a', 0));
  t.client.setQueryData(keys.dmMessagesFor('c1'), { pages: [{ messages: [], nextBefore: null, canSend: true, unavailableReason: null }], pageParams: [null] });
  render(<t.Wrapper><ChatScreen initialChannel="dm" onFocusPlanet={vi.fn()} /></t.Wrapper>);
  fireEvent.click(screen.getByRole('button', { name: 'Close Mira tab' }));
  expect(screen.queryByRole('tab', { name: /Mira/ })).toBeNull();
  act(() => { t.client.setQueryData(keys.dmConversations, talk('b', 1)); });
  expect(await screen.findByRole('tab', { name: /Mira/ })).toBeInTheDocument();
});

const note = (id: string, kind: string, refId: string | null, seen = false, when = new Date()) =>
  ({ id, kind, refId, payload: { targetPlanetName: 'Kestrel', targetUsername: 'A', targetPlanetId: 'p', detected: false }, seen, at: when });

describe('the bell', () => {
  it('news that lands under an open feed is read there, once, and stays lit', async () => {
    const t = setup();
    const markSeen = vi.spyOn(t.api, 'markSeen').mockResolvedValue({ marked: 1 });
    t.client.setQueryData(keys.notifications, { notifications: [note('a', 'probe_report', 'a')] });
    const Count = () => <output>{bellState(useNotifications().data?.notifications ?? [], clock.serverNow()).unseen}</output>;
    render(<t.Wrapper><Count /><SignalsFeed justRead={new Set(['a'])} onGo={vi.fn()} onFocusPlanet={vi.fn()} /></t.Wrapper>);
    await settle();
    expect(markSeen, 'the opening already marked it').not.toHaveBeenCalled();
    act(() => { t.client.setQueryData(keys.notifications, { notifications: [note('b', 'probe_report', 'b'), note('a', 'probe_report', 'a', true)] }); });
    await waitFor(() => { expect(markSeen).toHaveBeenCalledWith(['b']); });
    await settle();
    expect(markSeen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('0');
  });

  it('not while the app is in the background', async () => {
    const t = setup();
    const markSeen = vi.spyOn(t.api, 'markSeen').mockResolvedValue({ marked: 1 });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    t.client.setQueryData(keys.notifications, { notifications: [note('b', 'probe_report', 'b')] });
    render(<t.Wrapper><SignalsFeed justRead={new Set()} onGo={vi.fn()} onFocusPlanet={vi.fn()} /></t.Wrapper>);
    await settle();
    expect(markSeen).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await waitFor(() => { expect(markSeen).toHaveBeenCalledWith(['b']); });
  });
});

describe('Intel', () => {
  const intel = (notes: ReturnType<typeof note>[], losses: string[], open?: { stop: 'probes'; request: number }) => {
    const t = setup();
    const markSeen = vi.spyOn(t.api, 'markSeen').mockResolvedValue({ marked: 1 });
    t.client.setQueryData(['galaxy'], { you: { planetId: 'p1', playerId: 'pl1' }, planets: [] });
    t.client.setQueryData(['intel'], { watching: [], probeCooldowns: [], radarLog: [], probeCost: { alloy: 50, crystal: 50 }, probeReports: [],
      probeLosses: losses.map((missionId) => ({ missionId, targetPlanetId: 'q', targetName: 'Q', targetUsername: 'S', at: new Date() })) });
    t.client.setQueryData(['reports'], { reports: [] });
    t.client.setQueryData(keys.notifications, { notifications: notes });
    render(<t.Wrapper><IntelScreen {...(open ? { open } : {})} /></t.Wrapper>);
    return markSeen;
  };
  it('a probe shot down is read on the shelf that lists it', async () => {
    const markSeen = intel([note('n', 'probe_report', 'lost')], ['lost'], { stop: 'probes', request: 1 });
    await waitFor(() => { expect(markSeen).toHaveBeenCalledWith(['n']); });
  });
  it('a report too old for the list does not hold the count; a new one waits for its row', async () => {
    const old = note('old', 'probe_report', 'gone', false, new Date(Date.now() - 25 * 3_600_000));
    const markSeen = intel([old, note('new', 'probe_report', 'coming')], [], { stop: 'probes', request: 1 });
    await waitFor(() => { expect(markSeen).toHaveBeenCalledWith(['old']); });
    expect(markSeen).toHaveBeenCalledTimes(1);
  });
  it('the shelf a report waits on carries the count', async () => {
    const markSeen = intel([note('n', 'probe_report', 'x'), note('m', 'probe_report', 'y'), note('r', 'raided', 'z'), note('f', 'fleet_returned', 'w')], []);
    expect(document.querySelector('#intel-shelf-probes .gk-dot')).toHaveTextContent('2');
    expect(document.querySelector('#intel-shelf-battles .gk-dot')).toHaveTextContent('1');
    expect(document.querySelector('#intel-shelf-watch .gk-dot')).toBeNull();
    await settle();
    expect(markSeen).not.toHaveBeenCalled();
  });
});

describe('attacks on the base', () => {
  const T = Date.parse('2026-12-23T10:00:00Z');
  const row = (id: string, role: 'ATTACKER' | 'DEFENDER', ms: number) => ({ id, role, resolvedAt: new Date(ms).toISOString() });

  it('one that lands while the log is open is read there; one not shown yet stays news', async () => {
    const t = setup();
    writeLogSeen(T);
    t.client.setQueryData(keys.v2RaidLog, [row('late', 'DEFENDER', T + 5_000)]);
    render(<t.Wrapper><BattleLogSheet now={T + 60_000} onWatch={vi.fn()} onClose={vi.fn()} /></t.Wrapper>);
    await screen.findByText('late');
    expect(unseenDefences([row('late', 'DEFENDER', T + 5_000)], readLogSeen())).toBe(0);
    expect(unseenDefences([row('unshown', 'DEFENDER', T + 50_000)], readLogSeen())).toBe(1);
  });

  const dock = () => {
    const t = setup();
    t.client.setQueryData(keys.v2RaidLog, [row('a', 'DEFENDER', T + 1), row('b', 'DEFENDER', T + 2), row('c', 'ATTACKER', T + 3)]);
    render(<t.Wrapper><BaseGameContext.Provider value={{} as BaseGame}><HudDock active="galaxy" onSelect={vi.fn()} /></BaseGameContext.Provider></t.Wrapper>);
  };
  it('light the Base key on the galaxy', () => {
    dock();
    expect(screen.getByRole('button', { name: 'Base · New attacks on your base: 2' }).querySelector('.gk-dot')).toHaveTextContent('2');
  });
  it('not once the log has been read', () => {
    writeLogSeen(T + 10);
    dock();
    expect(screen.getByRole('button', { name: 'Base' }).querySelector('.gk-dot')).toBeNull();
  });
  it('nor in a season with no base', () => {
    const t = setup();
    const asked = vi.spyOn(t.api, 'v2RaidLog');
    render(<t.Wrapper><HudDock active="galaxy" onSelect={vi.fn()} /></t.Wrapper>);
    expect(screen.getByRole('button', { name: 'Base' }).querySelector('.gk-dot')).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('the gift', () => {
  it('asks again when an order raised the Command Center', async () => {
    const t = setup();
    const T0 = Date.now();
    const doc = settleDoc(starterBase(T0), T0);
    const held = baseViewSchema.parse({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'p1', version: 3, serverNow: T0, doc });
    const raised = { ...held, km: 2, version: 4, doc: { ...held.doc, econ: { ...held.doc.econ, buildings: held.doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b)) } } };
    vi.spyOn(t.api, 'v2Command').mockResolvedValue(raised);
    t.client.setQueryData(keys.v2Base, held, { updatedAt: T0 });
    t.client.setQueryData(keys.rewards, { chains: [], claimable: 0 });
    const { result } = renderHook(() => useBaseCommand(vi.fn()), { wrapper: t.Wrapper });
    act(() => { expect(result.current({ kind: 'CLEAR', id: held.doc.obstacles[0]!.id })).toBe(true); });
    await waitFor(() => { expect(t.client.getQueryState(keys.rewards)?.isInvalidated).toBe(true); });
  });

  it('opens its box by the server’s clock, not the phone’s', () => {
    const t = setup();
    vi.spyOn(clock, 'serverNow').mockReturnValue(Date.now() + 600_000);
    t.client.setQueryData(keys.rewards, { chains: [], claimable: 0 });
    t.client.setQueryData(keys.welcome, { welcome: { opened: 1, box: 2, readyAt: new Date(Date.now() + 540_000), preview: null } });
    expect(renderHook(() => useGoalRewardsWaiting(), { wrapper: t.Wrapper }).result.current).toBe(1);
  });

  it('hears of a box opened on another device', () => {
    expect(readsForPlayerEvent('build_complete', true)).toContainEqual(keys.welcome);
  });
});
