import { COMMUNITY_POLICY_VERSION } from '@astera/rules';
import { starterBase } from '@astera/rules/base2d';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { ClanScreen } from '../src/screens/ClanScreen.js';
import { ToastProvider } from '../src/ui/Toast.js';
import type { ClanHome } from '../src/api/schemas.js';
import { baseViewSchema, type BaseViewWire } from '../src/api/v2Schemas.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

const BASE_GAME: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };

const now = new Date(Date.now() - 1_000);
const later = new Date(now.getTime() + 6 * 60 * 60 * 1_000);

const outside = {
  state: 'OUTSIDE' as const,
  requests: [{
    id: 'invite-1',
    clanId: 'clan-orbit',
    clanName: 'Orbit Wardens',
    clanTag: 'ORB',
    kind: 'INVITATION' as const,
    status: 'PENDING' as const,
    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1_000),
    resolvedAt: null,
  }],
  depot: { alloy: 90, crystal: 30, deuterium: 0 },
  creation: {
    capitalPlanetId: 'planet-me',
    coreLevel: 6,
    intel: 'RESOLVED' as const,
    requiredCoreLevel: 7,
    cost: { alloy: 2_000, crystal: 1_000, deuterium: 0 },
    affordable: false,
    unlockedAt: null,
  },
};

const member = {
  state: 'MEMBER' as const,
  clan: {
    id: 'clan-orbit',
    name: 'Orbit Wardens',
    tag: 'ORB',
    description: 'Watch the rim. Bring everyone home.',
    recruiting: true,
    score: 840,
    role: 'LEADER' as const,
    matureAt: later,
    mature: false,
    aidEnabled: true,
  },
  members: [
    {
      playerId: 'player-me', username: 'Vantage', role: 'LEADER' as const, slot: 0,
      joinedAt: now, matureAt: now, mature: true, aidEnabled: true, lastActiveAt: now,
      activeRecently: true,
    },
    {
      playerId: 'player-ada', username: 'Ada', role: 'MEMBER' as const, slot: 1,
      joinedAt: now, matureAt: later, mature: false, aidEnabled: true, lastActiveAt: now,
      activeRecently: true,
    },
  ],
  requests: [],
};

const directory = {
  clans: [
    {
      id: 'clan-orbit', name: 'Orbit Wardens', tag: 'ORB',
      description: 'Watch the rim. Bring everyone home.', recruiting: true,
      leaderName: 'Vantage', memberCount: 2, score: 840, level: 3, members: [],
    },
    {
      id: 'clan-night', name: 'Night Couriers', tag: 'N7',
      description: 'Cargo before glory.', recruiting: false,
      leaderName: 'Ada', memberCount: 5, score: 120, level: null, members: [],
    },
  ],
  total: 2,
};

function show(home: ClanHome, accepted = true, arena?: { credential: () => Promise<string | null>; onEnter: () => void },
  suggestion: { id: string; name: string; tag: string; members: number; neighbours: number } | null = null, base: BaseViewWire | null = null) {
  const api = new Api({ fetch: vi.fn() as unknown as typeof globalThis.fetch });
  vi.spyOn(api, 'clanSuggestion').mockResolvedValue({ clan: suggestion });
  vi.spyOn(api, 'clanHome').mockResolvedValue(home);
  vi.spyOn(api, 'v2ClanHelp').mockResolvedValue({ left: 10, max: 10, resetsAt: later.getTime(), opensAt: null, rows: [{ name: 'Ada', building: 'BASTION', level: 8, endsAt: later.getTime() }] });
  vi.spyOn(api, 'v2ClanWeek').mockResolvedValue({ here: null, owed: [] });
  vi.spyOn(api, 'clans').mockResolvedValue(directory);
  vi.spyOn(api, 'clanDepot').mockResolvedValue({
    resources: { alloy: 120, crystal: 40, deuterium: 5 },
    purseRemaining: { alloy: 500, crystal: 200, deuterium: 20 },
  });
  vi.spyOn(api, 'clanLeaderboard').mockResolvedValue({
    clans: directory.clans.map((clan, index) => ({
      ...clan,
      rank: index + 1,
      self: clan.id === 'clan-orbit',
      watches: clan.id === 'clan-orbit' ? 7 : 0,
    })),
  });
  vi.spyOn(api, 'clanStrength').mockResolvedValue({
    clan: { id: 'clan-orbit', name: 'Orbit Wardens', tag: 'ORB' },
    totals: {
      clanDominion: 840,
      memberDominion: 1_240,
      ships: 73,
      fleetValue: 98_400,
      groundDefences: 12,
      worlds: 3,
      activeFlights: 2,
    },
    composition: [{ hull: 'DART', count: 50 }, { hull: 'PIKE', count: 23 }],
    members: [
      { playerId: 'player-me', username: 'Vantage', role: 'LEADER', dominion: 800, ships: 50, worlds: 2 },
      { playerId: 'player-ada', username: 'Ada', role: 'MEMBER', dominion: 440, ships: 23, worlds: 1 },
    ],
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(keys.communityPolicy, { version: COMMUNITY_POLICY_VERSION, acceptedAt: accepted ? now : null });
  client.setQueryData(keys.clanHome, home);
  if (base) {
    vi.spyOn(api, 'v2Base').mockResolvedValue(base);
    client.setQueryData(keys.v2Base, base);
  }
  client.setQueryData(keys.clanBadge, {
    available: true,
    membership: home.state === 'MEMBER'
      ? { clanId: home.clan.id, name: home.clan.name, tag: home.clan.tag, role: home.clan.role, matureAt: home.clan.matureAt, mature: home.clan.mature }
      : null,
    attention: false,
    attentionCount: 0,
    clanChatUnread: 0,
  });
  client.setQueryData(keys.clanDirectory(''), { pages: [directory], pageParams: [0] });
  client.setQueryData(keys.clanDepot, {
    resources: { alloy: 120, crystal: 40, deuterium: 5 },
    purseRemaining: { alloy: 500, crystal: 200, deuterium: 20 },
  });
  client.setQueryData(keys.clanLeaderboard, {
    clans: directory.clans.map((clan, index) => ({
      ...clan,
      rank: index + 1,
      self: clan.id === 'clan-orbit',
      watches: clan.id === 'clan-orbit' ? 7 : 0,
    })),
  });
  client.setQueryData(keys.clanStrength, {
    clan: { id: 'clan-orbit', name: 'Orbit Wardens', tag: 'ORB' },
    totals: {
      clanDominion: 840, memberDominion: 1_240, ships: 73, fleetValue: 98_400,
      groundDefences: 12, worlds: 3, activeFlights: 2,
    },
    composition: [{ hull: 'DART', count: 50 }, { hull: 'PIKE', count: 23 }],
    members: [
      { playerId: 'player-me', username: 'Vantage', role: 'LEADER', dominion: 800, ships: 50, worlds: 2 },
      { playerId: 'player-ada', username: 'Ada', role: 'MEMBER', dominion: 440, ships: 23, worlds: 1 },
    ],
  });
  client.setQueryData(keys.leaderboard, {
    ladder: [
      { rank: 1, playerId: 'player-me', username: 'Vantage', score: 800, clan: { id: 'clan-orbit', name: 'Orbit Wardens', tag: 'ORB' } },
      { rank: 2, playerId: 'player-ada', username: 'Ada', score: 440, clan: { id: 'clan-orbit', name: 'Orbit Wardens', tag: 'ORB' } },
      { rank: 3, playerId: 'player-nova', username: 'Nova', score: 300, clan: null },
    ],
    you: { rank: 1, playerId: 'player-me', username: 'Vantage', score: 800, clan: { id: 'clan-orbit', name: 'Orbit Wardens', tag: 'ORB' } },
  });
  client.setQueryData(keys.clanEvents, { pages: [{ events: [], nextBefore: null }], pageParams: [null] });
  client.setQueryData(keys.clanAid, { transfers: [] });
  client.setQueryData(keys.clanChat, {
    pages: [{
      messages: [{
        id: 'message-1', authorPlayerId: 'player-ada', planetId: 'planet-ada', username: 'Ada',
        content: 'Rim temiz.', createdAt: now, self: false,
      }],
      nextBefore: null,
    }],
    pageParams: [null],
  });
  client.setQueryData(keys.galaxy, {
    you: { planetId: 'planet-me', playerId: 'player-me', capitalPlanetId: 'planet-me', planetIds: ['planet-me'] },
    planets: [
      {
        id: 'planet-me', name: 'Kestrel-12', owner: 'Vantage', position: { x: 0, y: 0, z: 0 },
        coreTier: 3, satellites: [], shielded: false, isSelf: true,
        controller: { kind: 'PLAYER' as const, playerId: 'player-me', displayName: 'Vantage' },
        clan: { id: 'clan-orbit', name: 'Orbit Wardens', tag: 'ORB' },
      },
      {
        id: 'planet-ada', name: 'Lantern', owner: 'Ada', position: { x: 1, y: 0, z: 0 },
        coreTier: 2, satellites: [], shielded: false, isSelf: false,
        controller: { kind: 'PLAYER' as const, playerId: 'player-ada', displayName: 'Ada' },
        clan: { id: 'clan-orbit', name: 'Orbit Wardens', tag: 'ORB' },
      },
    ],
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><BaseGameContext.Provider value={base ? BASE_GAME : null}>{children}</BaseGameContext.Provider></ToastProvider></ApiProvider></QueryClientProvider>
  );
  render(<Wrapper><ClanScreen {...(arena ? { arena } : {})} /></Wrapper>);
  return { api, client };
}

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await i18n.changeLanguage('en');
});

describe('clan command surface', () => {
  it('offers the clan flight preparation without launching or marking an unloaded ship ready', async () => {
    const id = '00000000-0000-4000-8000-000000000001';
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ playerId: id, clanId: id, capacity: 5,
      canCreate: false, claims: [], team: { id, leaderId: id, state: 'forming', joined: true,
        members: [{ playerId: id, name: 'Vantage', ready: false, tactic: 'radar', outcome: null, blocked: null,
          ship: { class: 'kilavuz', level: 3, fuel: 250, fuelMax: 250, readyAt: null } }] },
    })))));
    // The screen lazy-loads the panel; a cold transform of that graph outlasts findBy's one second.
    await import('../src/arena/TeamPanel.js');
    const onEnter = vi.fn(); show(member, true, { credential: () => Promise.resolve('tok'), onEnter });
    await userEvent.click(await screen.findByRole('button', { name: 'Prepare for flight' }));
    expect(onEnter).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Launch together' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ready' })).toBeNull();
  });
  it('answers why a clan matters and shows the exact founding gate', async () => {
    show(outside);
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Why join' }));

    expect(screen.getByText('Five commanders. Go further together.')).toBeInTheDocument();
    expect(screen.getByText(/Clanmates cannot attack each other/)).toBeInTheDocument();
    expect(screen.getByText(/10% of returned raid loot/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Found' }));
    expect(screen.getByText('Command Core 6 / 7')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Found a clan' })).toBeDisabled();
    expect(screen.getAllByText('2,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1,000').length).toBeGreaterThan(0);
  });

  // O5 (owner 2026-11-17): the two route links became the Find and Found pages; moving between them submits nothing.
  it('moves between finding and founding without submitting either action', async () => {
    const { api } = show(outside);
    const create = vi.spyOn(api, 'createClan');
    const apply = vi.spyOn(api, 'applyToClan');
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Found' }));
    await user.click(screen.getByRole('tab', { name: /Find/ }));
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it.each([outside, member])('explains shared combat, monuments and communication before choosing an action ($state)', async (home) => {
    show(home);
    if (home.state === 'OUTSIDE') await userEvent.setup().click(screen.getByRole('tab', { name: 'Why join' }));
    expect(screen.getByRole('heading', { name: 'Defend each other' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Strike as one fleet' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hold monuments together' })).toBeInTheDocument();
    expect(screen.getByText(/Support ships keep their owner/)).toBeInTheDocument();
    expect(screen.getByText(/The leader launches/)).toBeInTheDocument();
    expect(screen.getByText(/radiation damages stationed ships/)).toBeInTheDocument();
    expect(screen.getByText('Private clan chat')).toBeInTheDocument();
  });

  it('lets a clanless commander apply from the directory', async () => {
    const { api } = show({ ...outside, requests: [] });
    const apply = vi.spyOn(api, 'applyToClan').mockResolvedValue({ requestId: 'application-1', expiresAt: later });

    await userEvent.setup().click(screen.getByRole('button', { name: 'Apply to Orbit Wardens' }));

    await waitFor(() => { expect(apply).toHaveBeenCalledWith('clan-orbit'); });
    expect(screen.getByText('Application sent. The leader has 24 hours to answer.')).toBeInTheDocument();
  });

  /**
   * A CLAN IS A PUBLIC INSTITUTION AND ITS ROSTER IS PART OF IT. D183, owner
   * report: *"Klan menüsünde klanların sıralandığı sectionda bir klan'a tıklayıp
   * incelenmiyor. Sıradan bir kullanıcı bir klanda kimler var onu bile göremiyor."*
   *
   * The directory offered a member COUNT and an Apply button, which asks a
   * commander to join five strangers on the strength of a number. The roster is the
   * one fact that decision actually turns on, and it reveals nothing new — identity
   * and Dominion are already galaxy-wide on the ladder (D76). WORLDS are the line
   * and stay off it: where a member lives is a probe's product (D127).
   */
  it('opens a clan from the directory and names who is in it', async () => {
    const { api } = show({ ...outside, requests: [] });
    const profile = vi.spyOn(api, 'clan').mockResolvedValue({
      ...directory.clans[0]!,
      members: [
        { playerId: 'p-1', username: 'Vantage', role: 'LEADER' as const, dominion: 640 },
        { playerId: 'p-2', username: 'Ada', role: 'MEMBER' as const, dominion: 200 },
      ],
    });

    await userEvent.setup().click(screen.getByRole('button', { name: /inspect orbit wardens/i }));

    await waitFor(() => { expect(profile).toHaveBeenCalledWith('clan-orbit'); });
    expect(await screen.findByText('Vantage')).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(screen.getAllByText('Clan level 3').length).toBeGreaterThanOrEqual(1);
    // No world, no position: a roster is not an address book.
    expect(screen.queryByText(/Kestrel|Orrery/)).toBeNull();
  });

  // Plan 2026-11-06 §7.3 (Faz 4.5): on the landing day one clan is suggested, first where old neighbours are.
  it('suggests a clan with a seat on the landing day, and opens it', async () => {
    const { api } = show({ ...outside, requests: [] }, true, undefined, { id: 'clan-orbit', name: 'Orbit Wardens', tag: 'ORB', members: 2, neighbours: 1 });
    const profile = vi.spyOn(api, 'clan').mockResolvedValue({ ...directory.clans[0]!, members: [] });
    const card = await screen.findByTestId('clan-suggestion');
    expect(card).toHaveTextContent(/Orbit Wardens/u);
    expect(card).toHaveTextContent(/1 of your old neighbours/u);
    await userEvent.setup().click(within(card).getByRole('button', { name: /See/u }));
    await waitFor(() => { expect(profile).toHaveBeenCalledWith('clan-orbit'); });
  });

  it('suggests nothing when the server has nothing to suggest', async () => {
    show({ ...outside, requests: [] });
    await screen.findByRole('button', { name: /inspect orbit wardens/i });
    expect(screen.queryByTestId('clan-suggestion')).toBeNull();
  });

  it('offers Apply from inside the profile, so the decision and the reason are together', async () => {
    const { api } = show({ ...outside, requests: [] });
    vi.spyOn(api, 'clan').mockResolvedValue({
      ...directory.clans[0]!,
      members: [
        { playerId: 'p-1', username: 'Vantage', role: 'LEADER' as const, dominion: 640 },
      ],
    });
    const apply = vi.spyOn(api, 'applyToClan')
      .mockResolvedValue({ requestId: 'application-1', expiresAt: later });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /inspect orbit wardens/i }));
    await screen.findByText('Vantage');
    // The directory's own row still carries one, so press the SHEET's control.
    const sheet = document.querySelector('[data-sheet-panel]');
    if (!(sheet instanceof HTMLElement)) throw new Error('the profile opened no sheet');
    await user.click(within(sheet).getByRole('button', { name: 'Apply to Orbit Wardens' }));

    await waitFor(() => { expect(apply).toHaveBeenCalledWith('clan-orbit'); });
  });

  it('states exactly what adaptation changes and shows the crew strength together', async () => {
    show(member);

    expect(screen.getByText('Adapting to the crew')).toBeInTheDocument();
    expect(screen.getByText(/Chat and friendly-fire protection work now/)).toBeInTheDocument();
    expect(screen.getByText(/Aid, shared loot and clan history open/)).toBeInTheDocument();

    expect(screen.queryByRole('tab', { name: 'Chat' })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Forces' }));
    expect(screen.getByText('How strong are we together?')).toBeInTheDocument();
    expect(screen.getByText('1,240')).toBeInTheDocument();
    expect(screen.getByText('73')).toBeInTheDocument();
    expect(screen.getByText('Vantage')).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
    // G7-d: the forces on the kit — the two headline figures and the totals in kit wells, no old look.
    const panel = screen.getByRole('tabpanel');
    const old = [panel, ...panel.querySelectorAll('[class]')].map((el) => el.getAttribute('class') ?? '')
      .filter((name) => /(^|\s)(text|bg|border|font)-v2-|rounded-control|(^|\s)text-(micro|body|caption|label)(\s|$)/.test(name));
    expect(old).toEqual([]);
    expect(panel.querySelectorAll('.gk-well .gk-figure').length).toBeGreaterThanOrEqual(7);
  });

  it('counts the watches each clan stood for its members on the ladder (F2 E3)', async () => {
    show(member);
    const row = (await screen.findByText(/Orbit Wardens/, { selector: 'li *' })).closest('li')!;
    expect(row).toHaveTextContent('2/5 crew · 7 watches');
    // Level 3: the tag is bronze on the ladder.
    expect(row.querySelector('[data-tier="BRONZE"]')).toHaveTextContent('[ORB]');
    const other = screen.getByText(/Night Couriers/, { selector: 'li *' }).closest('li')!;
    expect(other).not.toHaveTextContent(/watch/);
  });

  it('unlocks adaptation at its timestamp while the clan room stays open', async () => {
    const matureAt = new Date(Date.now() + 100);
    show({
      ...member,
      clan: { ...member.clan, mature: false, matureAt },
      members: member.members.map((entry) => entry.playerId === 'player-me'
        ? { ...entry, mature: false, matureAt }
        : entry),
    });

    expect(screen.getByText('Adapting to the crew')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Fully linked')).toBeInTheDocument();
    }, { timeout: 1_000 });
  });

  it('keeps leader removals and leadership transfer behind a second explicit press', async () => {
    const { api } = show({ ...member, clan: { ...member.clan, mature: true, matureAt: now } });
    const kick = vi.spyOn(api, 'kickClanMember').mockResolvedValue({ kickedPlayerId: 'player-ada', lockedUntil: later });

    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Members' }));
    await user.click(screen.getByRole('button', { name: 'Remove Ada' }));

    expect(kick).not.toHaveBeenCalled();
    expect(screen.getByText('Remove Ada from the clan?')).toBeInTheDocument();
    // G7-e: the second press is the kit's hold (owner 2026-11-14: a former confirm holds 0.6 s).
    const hold = screen.getByRole('button', { name: /Yes, remove Ada/ });
    expect(hold).toHaveClass('gk-hold');
    expect(hold.style.getPropertyValue('--gk-hold-ms')).toBe('600ms');
    fireEvent.keyDown(hold, { key: 'Enter' });
    fireEvent.keyDown(hold, { key: 'Enter' });
    await waitFor(() => { expect(kick).toHaveBeenCalledWith('player-ada'); });
  });

  it('offers clanless commanders from the public ladder even when sight has not resolved them', async () => {
    show({ ...member, clan: { ...member.clan, mature: true, matureAt: now } });

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Members' }));
    // G7-e: the kit's picker, not a browser select: its list drops on a press.
    await userEvent.setup().click(screen.getByRole('button', { name: /Choose a commander/ }));

    expect(screen.getByRole('option', { name: 'Nova' })).toBeInTheDocument();
  });

  it('gives only the leader applications, invitations, settings and disband controls', async () => {
    show({ ...member, clan: { ...member.clan, mature: true, matureAt: now } });

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Members' }));

    expect(screen.getByText('Applications')).toBeInTheDocument();
    expect(screen.getByText('Invite a commander')).toBeInTheDocument();
    expect(screen.getByText('Clan settings')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disband clan' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Leave clan' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Ada' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Transfer leadership to Ada' })).toBeInTheDocument();
    // G7-e: the members tab on the kit, no browser select or checkbox, none of the old look.
    const panel = screen.getByRole('tabpanel');
    expect(panel.querySelector('select, input[type="checkbox"]')).toBeNull();
    const old = [panel, ...panel.querySelectorAll('[class]')].map((el) => el.getAttribute('class') ?? '')
      .filter((name) => /(^|\s)(text|bg|border|font)-v2-|rounded-control|(^|\s)text-(micro|body|caption|label)(\s|$)/.test(name));
    expect(old).toEqual([]);
  });

  /** Design audit 2026-12-30 (B6): "11 h 59 …" stood there cut and unnamed. */
  it('a seat still settling in says so, with the hours left', () => {
    show({ ...member, members: member.members.map((entry) => entry.playerId === 'player-ada' ? { ...entry, mature: false, matureAt: new Date(Date.now() + 11.5 * 3_600_000) } : entry) });
    const seat = screen.getByRole('listitem', { name: i18n.t('clan.seats.memberLabel', { slot: 2, name: 'Ada' }) });
    expect(seat).toHaveTextContent(i18n.t('clan.seats.settling'));
    expect(seat).toHaveTextContent('11h');
  });

  /** B7: three keys of one weight stood on every mate. What a leader seldom does is quiet beside the battle. */
  it('on a mate the friendly battle is the one full key; what a leader does stands quiet beside it', async () => {
    show(member, true, undefined, null, baseViewSchema.parse({ km: 5, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'planet-me', version: 1, serverNow: now.getTime(), doc: starterBase(now.getTime()) }));
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Members' }));
    const quiet = [screen.getByRole('button', { name: 'Remove Ada' }), screen.getByRole('button', { name: 'Transfer leadership to Ada' })];
    for (const key of quiet) expect(key.className).toContain('gk-btn--ghost');
    expect(screen.getByRole('button', { name: `${i18n.t('base2.friendly.title')}: Ada` }).className).not.toContain('gk-btn--ghost');
  });

  it('names the treasury that disbanding burns and sends explicit acknowledgement', async () => {
    const { api, client } = show({ ...member, clan: { ...member.clan, mature: true, matureAt: now } });
    client.setQueryData(keys.clanWar, {
      available: true, level: 2, maxLevel: false,
      treasury: { alloy: 100, crystal: 20, deuterium: 3 },
      nextCost: { alloy: 200, crystal: 40, deuterium: 6 },
      room: { alloy: 100, crystal: 20, deuterium: 3 }, canUpgrade: false,
      hangar: { used: 0, reserved: 0, total: 360 },
      serverNow: new Date(), operation: null,
    });
    const disband = vi.spyOn(api, 'disbandClan').mockResolvedValue({ disbanded: true, lockedUntil: later });
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Members' }));
    await user.click(screen.getByRole('button', { name: 'Disband clan' }));
    expect(screen.getByText(/100 alloy.*20 crystal.*3 deuterium/i)).toBeInTheDocument();
    expect(disband).not.toHaveBeenCalled();
    const hold = screen.getByRole('button', { name: /Yes, disband clan/ });
    fireEvent.keyDown(hold, { key: 'Enter' });
    fireEvent.keyDown(hold, { key: 'Enter' });
    await waitFor(() => { expect(disband).toHaveBeenCalledWith(true); });
  });

  it('disbands at once in the base game, which has no treasury to wait for or to burn', async () => {
    const { api } = show({ ...member, clan: { ...member.clan, mature: true, matureAt: now } }, true, undefined, null,
      baseViewSchema.parse({ km: 5, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'planet-me', version: 1, serverNow: now.getTime(), doc: starterBase(now.getTime()) }));
    const war = vi.spyOn(api, 'clanWar');
    const disband = vi.spyOn(api, 'disbandClan').mockResolvedValue({ disbanded: true, lockedUntil: later });
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Members' }));
    await user.click(screen.getByRole('button', { name: 'Disband clan' }));
    const asked = screen.getByRole('complementary', { name: 'Disband this clan for everyone?' });
    expect(asked).toHaveTextContent('Membership, applications and clan chat close now.');
    expect(asked.textContent).not.toMatch(/treasury|burn|alloy|crystal|deuterium/iu);
    const hold = screen.getByRole('button', { name: /Yes, disband clan/ });
    expect(hold).toBeEnabled();
    fireEvent.keyDown(hold, { key: 'Enter' });
    fireEvent.keyDown(hold, { key: 'Enter' });
    await waitFor(() => { expect(disband).toHaveBeenCalledWith(false); });
    expect(war).not.toHaveBeenCalled();
  });

  it('keeps a maximum-length clan identity readable on a phone-sized header', () => {
    const name = 'ABCDEFGHIJKLMNOPQRSTUVWX';
    show({ ...member, clan: { ...member.clan, name } });

    const heading = screen.getByRole('heading', { name });
    // G7-b: the kit's head wraps the name anywhere (`.gk-clan__name h3`), never cuts it.
    expect(heading.closest('.gk-clan__name')).not.toBeNull();
    expect(heading).not.toHaveClass('truncate');
  });

  it('keeps a regular member out of leader controls and gives them a leave route', async () => {
    show({
      ...member,
      clan: { ...member.clan, role: 'MEMBER', mature: true, matureAt: now },
      members: member.members.map((entry) => entry.playerId === 'player-me'
        ? { ...entry, role: 'MEMBER' as const }
        : { ...entry, role: 'LEADER' as const }),
    });

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Members' }));

    expect(screen.queryByText('Applications')).not.toBeInTheDocument();
    expect(screen.queryByText('Invite a commander')).not.toBeInTheDocument();
    expect(screen.queryByText('Clan settings')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove Ada/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Transfer leadership/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leave clan' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Disband clan' })).not.toBeInTheDocument();
  });

  it('enables founding only for an eligible clanless commander with a valid identity', async () => {
    const { api } = show({
      ...outside,
      requests: [],
      creation: {
        ...outside.creation,
        coreLevel: 7,
        affordable: true,
      },
    });
    const create = vi.spyOn(api, 'createClan').mockImplementation(
      () => new Promise<never>(() => undefined),
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Found' }));

    const submit = screen.getByRole('button', { name: 'Found a clan' });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText('Clan name'), 'Nova Guard');
    await user.type(screen.getByLabelText('Short tag'), 'nvg');
    expect(submit).toBeEnabled();
    await user.click(submit);

    await waitFor(() => {
      expect(create).toHaveBeenCalledWith({
        name: 'Nova Guard',
        tag: 'NVG',
        description: '',
        recruiting: true,
      });
    });
  });

  it('localises the simple entry points in Turkish', async () => {
    await i18n.changeLanguage('tr');
    show(outside);

    expect(screen.getByText('Beş komutan. Birlikte daha ileri.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Orbit Wardens klanına başvur' })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Kur' }));
    expect(screen.getByRole('button', { name: 'Klan kur' })).toBeDisabled();
  });
});

it('offers community agreement before creating public clan text while keeping clan discovery available', async () => {
  show({ ...outside, creation: { ...outside.creation, coreLevel: 7, affordable: true } }, false);
  expect(screen.getByText('Orbit Wardens')).toBeInTheDocument();
  await userEvent.setup().click(screen.getByRole('tab', { name: 'Found' }));
  expect(await screen.findByRole('checkbox', { name: 'I agree to the community guidelines and terms of use.' })).not.toBeChecked();
  expect(screen.queryByLabelText('Clan name')).toBeNull();
});
it('offers community agreement for leader text edits while retaining membership controls', async () => {
  show(member, false);
  await userEvent.setup().click(screen.getByRole('tab', { name: 'Members' }));
  expect(await screen.findByRole('checkbox', { name: 'I agree to the community guidelines and terms of use.' })).not.toBeChecked();
  expect(screen.queryByRole('button', { name: 'Save settings' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Disband clan' })).toBeInTheDocument();
});

/**
 * G7-f (2026-11-15): A CLANLESS COMMANDER'S CLAN SCREEN ON THE GAME KIT. "Should I join, whom, or
 * found my own?" The pitch in the clan's hero with the exact founding price, the requests and the
 * directory as kit rows, a clan's profile on a kit sheet, and the founding form on kit fields and
 * the kit's switch — its button says what is still missing instead of lying dark.
 */
const V2_LOOK = /(^|\s)(text|bg|border|font)-v2-|rounded-control|clan-command-head|(^|\s)text-(micro|body|caption|label|title)(\s|$)/;
const oldPaint = (root: Element): string[] =>
  [root, ...root.querySelectorAll('[class]')].map((el) => el.getAttribute('class') ?? '').filter((name) => V2_LOOK.test(name));

describe('the clan’s outside on the kit', () => {
  it('draws the pitch, the requests, the directory and the founding with none of the old look', async () => {
    show({ ...outside, creation: { ...outside.creation, coreLevel: 7, affordable: true } });
    await screen.findByRole('button', { name: /inspect orbit wardens/i });
    const root = screen.getByTestId('clan-outside');
    expect(oldPaint(root)).toEqual([]);
    expect(screen.getByRole('button', { name: 'Apply to Orbit Wardens' })).toHaveClass('gk-btn');
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Found' }));
    expect(oldPaint(root)).toEqual([]);
    expect(root.querySelector('input[type="checkbox"]')).toBeNull();
    expect(screen.getByRole('switch', { name: /Accept applications/ })).toHaveClass('gk-toggle');
  });

  it('opens a clan’s profile on a kit sheet', async () => {
    const { api } = show({ ...outside, requests: [] });
    vi.spyOn(api, 'clan').mockResolvedValue({
      ...directory.clans[0]!,
      members: [{ playerId: 'p-1', username: 'Vantage', role: 'LEADER' as const, dominion: 640 }],
    });
    await userEvent.setup().click(screen.getByRole('button', { name: /inspect orbit wardens/i }));
    await screen.findByText('Vantage');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('gk-sheet');
    expect(oldPaint(dialog)).toEqual([]);
  });

  it('says on the founding button what is still missing', async () => {
    show({ ...outside, requests: [], creation: { ...outside.creation, coreLevel: 7, affordable: true } });
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Found' }));
    const submit = screen.getByRole('button', { name: 'Found a clan' });
    expect(submit).toHaveTextContent('Name it and tag it');
    await user.type(screen.getByLabelText('Clan name'), 'Nova Guard');
    // A tag that is typed but not allowed is named, not called missing (owner 2026-12-22).
    await user.type(screen.getByLabelText('Short tag'), 'şök');
    expect(submit).toHaveTextContent('Tag: 2–5 of A–Z, 0–9');
    await user.clear(screen.getByLabelText('Short tag'));
    await user.type(screen.getByLabelText('Short tag'), 'nvg');
    expect(submit).toHaveTextContent('Found a clan');
    await user.clear(screen.getByLabelText('Clan name'));
    await user.type(screen.getByLabelText('Clan name'), 'No');
    expect(submit).toHaveTextContent('Try another name (3–24)');
  });
});

/** G8 close (2026-11-15): the room's rules, asked before public clan text, stand on the kit too. */
it('asks for the community agreement on the kit', async () => {
  show({ ...outside, creation: { ...outside.creation, coreLevel: 7, affordable: true } }, false);
  await userEvent.setup().click(screen.getByRole('tab', { name: 'Found' }));
  const agree = await screen.findByRole('checkbox', { name: 'I agree to the community guidelines and terms of use.' });
  const gate = agree.closest('section')!;
  expect(gate).toHaveClass('gk-well');
  expect(oldPaint(gate)).toEqual([]);
});

/**
 * O5 / E4 (owner, 2026-11-17, item 5): "Klan sheet güncellenmeli. Her şey iç içe … tablara veya
 * sayfalara ayrılmalı (klan arama, klan listing, klan kurma …)". A clanless commander's screen was
 * one column — pitch, nine benefits, the old depot, the requests, the directory and the founding
 * form. It is now three pages under one bar: Find (the requests and the directory, where it opens),
 * Found (the gate, and the form only once the gate is met), Why (the benefits).
 */
describe('the clanless clan screen is three pages', () => {
  const eligible = { ...outside, requests: [], creation: { ...outside.creation, coreLevel: 7, affordable: true } };
  const tabs = () => within(screen.getByRole('tablist', { name: 'Clan options' }));

  it('opens on Find: the invitation and the directory, nothing of the pitch or the form', async () => {
    show(outside);
    expect(tabs().getByRole('tab', { name: /Find/, selected: true })).toBeInTheDocument();
    await screen.findByRole('button', { name: /inspect orbit wardens/i });
    expect(screen.getByText('[ORB] Orbit Wardens')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Defend each other' })).toBeNull();
    expect(screen.queryByLabelText('Clan name')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Find my crew' })).toBeNull();
  });

  it('counts the pending invitations on the Find tab', () => {
    show(outside);
    expect(tabs().getByRole('tab', { name: /Find/ })).toHaveTextContent('1');
  });

  it('keeps the old clan’s depot above the pages, where any page shows it', async () => {
    show(outside);
    await userEvent.setup().click(tabs().getByRole('tab', { name: 'Why join' }));
    expect(screen.getByRole('button', { name: 'Claim to capital' })).toBeInTheDocument();
  });

  it('locks the founding form until the gate is met, saying what is missing', async () => {
    show(outside);
    await userEvent.setup().click(tabs().getByRole('tab', { name: 'Found' }));
    expect(screen.getByText('Command Core 6 / 7')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Found a clan' })).toBeDisabled();
    expect(screen.queryByLabelText('Clan name')).toBeNull();
    expect(screen.queryByRole('switch', { name: /Accept applications/ })).toBeNull();
  });

  /** Owner 2026-12-22: the button stayed shut with every condition met. The page asked the server once; the base goes on earning. */
  it('on a base, a member finds the clan’s upgrades to help first of all; the old galaxy has none', async () => {
    const view = baseViewSchema.parse({ km: 5, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'planet-me', version: 1, serverNow: now.getTime(), doc: starterBase(now.getTime()) });
    show(member, true, undefined, null, view);
    const press = await screen.findByRole('button', { name: i18n.t('clan.help.all', { count: 1 }) });
    expect(press.closest('.gk-clan__parts')!.firstElementChild!.contains(press)).toBe(true);
    cleanup();
    show(member);
    await screen.findByText(i18n.t('clan.seats.heading'));
    expect(screen.queryByText(i18n.t('clan.help.title'))).toBeNull();
  });

  it('on a base, opens the form the moment the base holds the price and its Command Center is high enough', async () => {
    const T0 = Date.now();
    const holding = (alloy: number, level: number) => {
      const doc = starterBase(T0);
      return baseViewSchema.parse({ km: level, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'planet-me', version: 1, serverNow: T0,
        doc: { ...doc, econ: { ...doc.econ, resources: { ALLOY: alloy, CRYSTAL: 1_000, DEUTERIUM: 0 },
          buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level } : b)) } } });
    };
    const { client } = show({ ...outside, creation: { ...outside.creation, coreLevel: 2, requiredCoreLevel: 3, affordable: false } }, true, undefined, null, holding(1_999, 2));
    await userEvent.setup().click(tabs().getByRole('tab', { name: 'Found' }));
    expect(screen.getByRole('button', { name: 'Found a clan' })).toBeDisabled();
    expect(document.querySelector('[data-resource="alloy"]')).toHaveAttribute('data-short');
    expect(document.querySelector('[data-resource="crystal"]')).not.toHaveAttribute('data-short');

    act(() => { client.setQueryData(keys.v2Base, holding(2_000, 3)); });
    expect(await screen.findByLabelText('Clan name')).toBeInTheDocument();
    expect(document.querySelector('[data-short]')).toBeNull();
  });

  it('opens the form once the gate is met', async () => {
    show(eligible);
    await userEvent.setup().click(tabs().getByRole('tab', { name: 'Found' }));
    expect(screen.getByLabelText('Clan name')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Accept applications/ })).toBeInTheDocument();
  });

  it('keeps the reasons on Why', async () => {
    show(outside);
    await userEvent.setup().click(tabs().getByRole('tab', { name: 'Why join' }));
    expect(screen.getByRole('heading', { name: 'Defend each other' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /inspect orbit wardens/i })).toBeNull();
  });
});
