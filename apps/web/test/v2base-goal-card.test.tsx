import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyCommand, starterBase, type ArmyShip, type BaseCommand, type BaseDoc, type BaseItemType } from '@astera/rules/base2d';
import { LESSON, LESSON_IDS } from '@astera/rules/siege2d';
import { ApiError } from '../src/api/client.js';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';
import { countdown } from '../src/lib/time.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { freeSpot } from '../src/v2base/shopModel.js';

/** THE NEXT GOAL ON THE BASE (owner 2026-12-26): the whole shell, only the 3D scene is stubbed. */
const api = vi.hoisted(() => ({
  v2Base: vi.fn(), v2RaidLog: vi.fn(), v2Command: vi.fn(), welcome: vi.fn(), comebackQuote: vi.fn(), challenge: vi.fn(),
  rewards: vi.fn(), claimReward: vi.fn(), galaxy: vi.fn(), traffic: vi.fn(), season: vi.fn(), miningField: vi.fn(), miningStatus: vi.fn(), intel: vi.fn(),
  dailyQuests: vi.fn(), claimDailyQuest: vi.fn(), baseSignals: vi.fn(), v2Lessons: vi.fn(), v2Challenge: vi.fn(),
}));
const pending = vi.hoisted((): { list: unknown[] } => ({ list: [] }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/api/queries.js', async (actual) => ({
  ...await actual<Record<string, unknown>>(),
  usePending: () => ({ data: { pending: pending.list } }), useChatUnread: () => ({ data: { count: 0 } }), useDmUnread: () => ({ data: { count: 0 } }), useClanBadge: () => ({ data: { clanChatUnread: 0 } }),
  useChallenge: () => ({ data: undefined }),
}));
vi.mock('../src/v2base/BaseScene.js', () => ({
  BaseScene: ({ onWarm, children }: { onWarm?: () => void; children?: React.ReactNode }) => { useEffect(() => { onWarm?.(); }, [onWarm]); return <>{children}</>; },
}));
vi.mock('../src/v2base/sceneReady.js', () => ({ ArrivalCurtain: () => null, ScenePending: () => null }));
vi.mock('../src/v2base/MachineLayer.js', () => ({ MachineLayer: () => null }));
vi.mock('../src/v2base/ParkedFleet.js', () => ({ ParkedFleet: () => null }));
vi.mock('../src/v2base/PadRocket.js', () => ({ PadRocket: () => null }));
vi.mock('../src/v2base/NameTagMark.js', () => ({ NameTagMark: ({ name }: { name: string }) => <div data-testid="chosen">{name}</div> }));
vi.mock('../src/v2base/PlaceMarks.js', () => ({ PlaceMarks: ({ item, onConfirm }: { item: { type: string }; onConfirm: () => void }) => <button type="button" onClick={onConfirm}>place {item.type}</button> }));
vi.mock('../src/v2base/ArmySheet.js', () => ({ ArmySheet: ({ tab }: { tab: string }) => <div>army {tab}</div> }));
vi.mock('../src/v2base/BuilderSheet.js', () => ({ BuilderSheet: () => <div>drone list</div> }));
const { V2Shell } = await import('../src/v2base/V2Shell.js');

const BASICS: BaseItemType[] = ['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'SHIPYARD', 'FLEET_HANGAR'];
const RAIDING: BaseItemType[] = [...BASICS, 'LAUNCH_PAD', 'ALLOY_STORAGE', 'CRYSTAL_STORAGE'];
const KM1: BaseItemType[] = [...RAIDING, 'MINING_DOCK', 'BASTION', 'REPAIR_YARD'];
const swarms = (n: number): ArmyShip[] => Array.from({ length: n }, () => ({ ship: 'SWARM', level: 1, hpLost: 0 }));

function baseOf(types: readonly BaseItemType[], over: { km?: number; ships?: number; alloy?: number } = {}): BaseDoc {
  const start = starterBase(Date.now());
  let doc: BaseDoc = { ...start, army: swarms(over.ships ?? 5), tutorial: { skipped: true },
    econ: { ...start.econ, resources: { ALLOY: over.alloy ?? 1_900, CRYSTAL: 1_900, DEUTERIUM: 100 },
      buildings: start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: over.km ?? 1 } : b)) } };
  for (const type of types) {
    const at = freeSpot(doc, type);
    if (!at) throw new Error(`no room for ${type}`);
    const id = `n${String(doc.nextId)}`;
    doc = { ...doc, nextId: doc.nextId + 1, placed: { ...doc.placed, [id]: at }, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id, type, level: 1 }] } };
  }
  return doc;
}
type State = 'locked' | 'claimable' | 'claimed';
const rewardsOf = (over: Partial<Record<'RAID' | 'MINE' | 'PROBE' | 'CORE', State>> = {}) => ({
  chains: (['RAID', 'MINE', 'PROBE', 'CORE'] as const).map((id) => {
    const state = over[id] ?? 'locked';
    const goal = id === 'CORE' ? 2 : 1;
    return { id, metric: id, progress: state === 'locked' ? 0 : goal, tiers: [{ id: `${id}:${String(goal)}`, goal, alloy: 1500, crystal: 1500, deuterium: 0, gems: 5, state }] };
  }),
  claimable: 0,
});
const DAY = 86_400_000;
type Job = readonly [id: 'RAID' | 'MINE' | 'PROBE', state: State, progress?: number];
/** A day of the server's own list; its end is a day from now unless said. */
const dayOf = (jobs: readonly Job[], left = DAY) => ({ day: '2026-12-26', resetsAt: new Date(Date.now() + left), claimable: jobs.filter(([, state]) => state === 'claimable').length,
  quests: jobs.map(([id, state, progress]) => { const goal = id === 'MINE' ? 2 : 1; return { id, goal, progress: progress ?? (state === 'locked' ? 0 : goal), state,
    ...(id === 'PROBE' ? { alloy: 0, crystal: 0, deuterium: 15 } : { alloy: 3_900, crystal: 3_600, deuterium: 0 }), honor: 0 }; }) });
const rock = { id: 'rock-1', level: 1, ore: 500, oreRemaining: 500, crystalShare: 0.4, radius: 30, period: 1e9, phase: 0, inclination: 0, ascendingNode: 0, speed: 0, appearsAt: 0, expiresAt: 1e7, active: true, isotopeRich: false, deuteriumShare: null };

const showWorld = vi.fn<(id: string) => void>();
const showRock = vi.fn<(id: string) => void>();
const openProbes = vi.fn<() => void>();
const toGalaxy = vi.fn<() => void>();
const onShopShelf = vi.fn<(shelf: string | null) => void>();
let doc: BaseDoc;
let shown: QueryClient;
const show = (given: BaseDoc, over: { raids?: BaseGame['raids']; looked?: string[]; quickRaids?: number; notes?: object[] } = {}) => {
  doc = given;
  api.v2Base.mockImplementation(() => Promise.resolve({ planetId: 'p1', km: 1, version: 1, serverNow: Date.now(), trophies: 100, shieldUntil: null, guardUntil: null, empUntil: null, doc, quickRaids: over.quickRaids ?? 0 }));
  const game: BaseGame = { raids: over.raids ?? [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy, onBase: true, openStore: vi.fn(), openShop: vi.fn(),
    showWorld, showRock, openProbes, handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // The shell reads the reports for the whole game; the base only looks at what is there.
  if (over.looked) client.setQueryData(keys.intel, { probeReports: over.looked.map((targetPlanetId) => ({ targetPlanetId })) });
  if (over.notes) client.setQueryData(keys.notifications, { notifications: over.notes });
  shown = client;
  return render(
    <QueryClientProvider client={client}><ToastProvider><BaseGameContext.Provider value={game}>
      <V2Shell shown story={null} onStory={() => undefined} shopShelf={null} onShopShelf={onShopShelf} onHands={() => undefined} />
    </BaseGameContext.Provider></ToastProvider></QueryClientProvider>,
  );
};
const card = () => document.querySelector<HTMLElement>('.gk-goal');
const cardOf = async (title: string) => {
  await waitFor(() => { expect(card()).toHaveTextContent(title); });
  return card()!;
};
const press = (el: HTMLElement) => { fireEvent.pointerDown(el); fireEvent.click(el, { detail: 1 }); };
const settle = (ms = 80) => act(async () => { await new Promise((done) => { setTimeout(done, ms); }); });
const building = (type: BaseItemType) => i18n.t('base2.goal.build', { name: i18n.t(`base2.items.${type}` as 'base2.items.LAUNCH_PAD') });

beforeEach(() => {
  localStorage.clear();
  pending.list = [];
  for (const mock of [showWorld, showRock, openProbes, toGalaxy, onShopShelf, api.claimReward, api.v2Command, api.claimDailyQuest]) mock.mockReset();
  api.v2RaidLog.mockResolvedValue([]); api.welcome.mockResolvedValue({ welcome: null }); api.comebackQuote.mockResolvedValue(null);
  api.rewards.mockResolvedValue(rewardsOf());
  // An API one release behind answers with no jobs at all.
  api.dailyQuests.mockResolvedValue(dayOf([]));
  api.v2Lessons.mockRejectedValue(new ApiError('NOT_FOUND', 'no', 404));
  api.v2Challenge.mockRejectedValue(new ApiError('NOT_FOUND', 'no', 404));
  api.baseSignals.mockResolvedValue({ radar: 1, signals: [] });
  api.season.mockResolvedValue({ startsAt: new Date(Date.now() - 3_600_000), rulesetVersion: 40 });
  api.traffic.mockResolvedValue({ missions: [], underAttack: [] });
  api.galaxy.mockResolvedValue({ planets: [
    { id: 'p1', isSelf: true, position: { x: 0, y: 0, z: 0 } },
    { id: 'n1', kind: 'NEUTRAL', position: { x: 20, y: 0, z: 0 }, neutralBase: { km: 1, restUntil: null } },
    { id: 'n2', kind: 'NEUTRAL', position: { x: 60, y: 0, z: 0 }, neutralBase: { km: 1, restUntil: null } },
  ] });
  api.miningField.mockResolvedValue({ asteroids: [rock], debris: [], nextFieldChangeAt: null });
  api.miningStatus.mockResolvedValue({ derrick: false, craftSpeed: 5, craftHold: 100, derrickHold: 100, craftReadyAt: null, craftCooldowns: [], runs: [], isotopes: [] });
  api.v2Command.mockImplementation((cmd: BaseCommand) => {
    const next = applyCommand(doc, cmd, Date.now());
    if (next.ok) doc = next.doc;
    return Promise.resolve({ planetId: 'p1', km: 1, version: 2, serverNow: Date.now(), trophies: 100, shieldUntil: null, guardUntil: null, empUntil: null, doc });
  });
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('each goal is one press away', () => {
  it('puts the building in the hand', async () => {
    show(baseOf(BASICS));
    press(await cardOf(building('LAUNCH_PAD')));
    expect(await screen.findByText('place LAUNCH_PAD')).toBeInTheDocument();
    expect(card()).toBeNull();
  });
  it('opens the Army for a fleet', async () => {
    show(baseOf(RAIDING, { ships: 0 }));
    press(await cardOf(i18n.t('base2.goal.fleet.title')));
    expect(await screen.findByText('army SHIPYARD')).toBeInTheDocument();
  });
  it('leads to the nearest abandoned base for the first raid', async () => {
    show(baseOf(RAIDING));
    press(await cardOf(i18n.t('base2.goal.raid.title')));
    expect(showWorld).toHaveBeenCalledWith('n1');
  });
  it('leads to one more raid while quick flights are left, and says how many', async () => {
    await i18n.changeLanguage('tr');
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed', MINE: 'claimed' }));
    show(baseOf([...RAIDING, 'MINING_DOCK']), { quickRaids: 2 });
    const goal = await cardOf('Bir baskın daha yap');
    expect(goal).toHaveTextContent('Terk edilmiş bir üs, uçuş 1 dakika · 2 hak kaldı');
    press(goal);
    expect(showWorld).toHaveBeenCalledWith('n1');
    await i18n.changeLanguage('en');
  });
  it('leads to the rock for the first mining run', async () => {
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed' }));
    show(baseOf([...RAIDING, 'MINING_DOCK']));
    press(await cardOf(i18n.t('base2.goal.mine.title')));
    expect(showRock).toHaveBeenCalledWith('rock-1');
  });
  it('offers no rock while the one Prospector is at a signal; a server from before signals changes nothing', async () => {
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed' }));
    api.baseSignals.mockResolvedValue({ radar: 1, signals: [{ id: 's1', at: { x: 9, y: 0, z: 0 }, status: 'outbound', appearedAt: new Date(), expiresAt: new Date(Date.now() + DAY), minutes: 8 }] });
    show(baseOf([...RAIDING, 'MINING_DOCK']));
    await waitFor(() => { expect(card()).not.toBeNull(); });
    expect(card()).not.toHaveTextContent(i18n.t('base2.goal.mine.title'));
    cleanup();
    api.baseSignals.mockRejectedValue(new Error('404'));
    show(baseOf([...RAIDING, 'MINING_DOCK']));
    expect(await cardOf(i18n.t('base2.goal.mine.title'))).toBeInTheDocument();
  });
  it('leads to a base to look at for the first probe', async () => {
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed', MINE: 'claimed', CORE: 'claimed' }));
    show(baseOf([...KM1, 'RADAR_STATION'], { km: 2 }));
    press(await cardOf(i18n.t('base2.goal.probe.title')));
    expect(showWorld).toHaveBeenCalledWith('n1');
  });
  it('leads the first probe past a base already looked at, and asks the server for nothing new', async () => {
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed', MINE: 'claimed', CORE: 'claimed' }));
    show(baseOf([...KM1, 'RADAR_STATION'], { km: 2 }), { looked: ['n1'] });
    press(await cardOf(i18n.t('base2.goal.probe.title')));
    expect(showWorld).toHaveBeenCalledWith('n2');
    expect(api.intel).not.toHaveBeenCalled();
  });
  it('says the first probe is back and what it opened, leads to its report, and goes on once that was read', async () => {
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed', MINE: 'claimed', CORE: 'claimed', PROBE: 'claimed' }));
    const note = { id: 'note-1', kind: 'probe_report', refId: 'm9', payload: {}, at: new Date(), seen: false };
    show(baseOf([...KM1, 'RADAR_STATION'], { km: 2 }), { looked: ['n1'], notes: [note] });
    const el = await cardOf(i18n.t('base2.goal.look.title'));
    expect(el).toHaveTextContent(i18n.t('base2.goal.look.why'));
    press(el);
    expect(openProbes).toHaveBeenCalledOnce();
    act(() => { shown.setQueryData(keys.notifications, { notifications: [{ ...note, seen: true }] }); });
    await waitFor(() => { expect(card()).not.toHaveTextContent(i18n.t('base2.goal.look.title')); }, { timeout: 4_000 });
  });
  it('says what the building does', async () => {
    show(baseOf([]));
    expect(await cardOf(building('ALLOY_REFINERY'))).toHaveTextContent(i18n.t('base2.goal.why.ALLOY_REFINERY'));
  });
  it('chooses the Command Center when it can go up', async () => {
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed', MINE: 'claimed' }));
    show(baseOf(KM1));
    press(await cardOf(i18n.t('base2.goal.core.title')));
    expect(await screen.findByTestId('chosen')).toHaveTextContent(i18n.t('base2.items.COMMAND_CENTER'));
  });
  /** Owner 2026-12-31: "Komuta Merkezi'ni yükselt" flew to an abandoned base in the galaxy. */
  it('short of a resource with a fleet ready, still opens what it names: the Command Center, never a raid', async () => {
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed', MINE: 'claimed' }));
    show(baseOf(KM1, { alloy: 640 }));
    const shown = await cardOf(i18n.t('base2.goal.core.title'));
    expect(shown).toHaveTextContent(/640.*1,000/);
    press(shown);
    expect(await screen.findByTestId('chosen')).toHaveTextContent(i18n.t('base2.items.COMMAND_CENTER'));
    expect(showWorld).not.toHaveBeenCalled();
  });
  it('short of a resource with no pad, shows the building on its shelf', async () => {
    const given = baseOf(BASICS, { alloy: 100 });
    show({ ...given, econ: { ...given.econ, resources: { ...given.econ.resources, CRYSTAL: 0 } } });
    press(await cardOf(building('LAUNCH_PAD')));
    expect(onShopShelf).toHaveBeenCalledWith('ARMY');
  });
  it('opens the list of drones while all are at work, and the building while only its work is left', async () => {
    const given = baseOf([...BASICS, 'BASTION']);
    show({ ...given, econ: { ...given.econ, buildings: given.econ.buildings.map((b) => (b.type === 'BASTION' ? { ...b, level: 0, upgradeEndsAt: Date.now() + 60_000 } : b)) } });
    press(await cardOf(building('LAUNCH_PAD')));
    expect(await screen.findByText('drone list')).toBeInTheDocument();
    cleanup();
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed', MINE: 'claimed' }));
    const all = baseOf(KM1);
    show({ ...all, econ: { ...all.econ, buildings: all.econ.buildings.map((b) => (b.type === 'REPAIR_YARD' ? { ...b, level: 0, upgradeEndsAt: Date.now() + 59_900 } : b)) } });
    // The same second as the badge over the site: a part-second still counts.
    const work = await cardOf(i18n.t('base2.builder.first'));
    expect(work).toHaveTextContent(countdown(60_000));
    press(work);
    expect(await screen.findByTestId('chosen')).toHaveTextContent(i18n.t('base2.items.REPAIR_YARD'));
  });
});

describe('the words', () => {
  it('call a raid what the rest of the Turkish game calls it', () => {
    expect(JSON.stringify(trBase2.goal)).not.toMatch(/(?<!\p{L})[Aa]kın/u);
    expect(trBase2.goal.raid.title).toBe('İlk baskınını yap');
  });
});

describe('a reward on the card', () => {
  it('is taken there, stamped, and the next goal follows', async () => {
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimable' }));
    api.claimReward.mockImplementation(() => {
      api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed' }));
      return Promise.resolve({ granted: { alloy: 1500, crystal: 1500, deuterium: 0, gems: 5 }, rewards: rewardsOf({ RAID: 'claimed' }), planet: { planet: { id: 'p1' } } });
    });
    show(baseOf(BASICS));
    const shown = await cardOf(i18n.t('base2.goal.reward'));
    expect(shown).toHaveAttribute('data-tone', 'action');
    press(shown);
    await waitFor(() => { expect(card()).toHaveAttribute('data-stamped'); });
    expect(api.claimReward.mock.calls).toEqual([['RAID:1']]);
    expect(card()).toHaveTextContent(i18n.t('base2.goal.reward'));
    await settle(1_000);
    expect(card()).not.toHaveAttribute('data-stamped');
    expect(card()).toHaveTextContent(building('LAUNCH_PAD'));
  });
  it('refused by the server, goes quietly to the right goal', async () => {
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimable' }));
    api.claimReward.mockRejectedValue(new ApiError('REWARD_LOCKED', 'no', 409));
    show(baseOf(BASICS));
    press(await cardOf(i18n.t('base2.goal.reward')));
    expect(await cardOf(building('LAUNCH_PAD'))).not.toHaveAttribute('data-stamped');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the stamp', () => {
  it('is pressed when a goal is done here, never on opening', async () => {
    show(baseOf(BASICS));
    const shown = await cardOf(building('LAUNCH_PAD'));
    expect(shown).not.toHaveAttribute('data-stamped');
    press(shown);
    fireEvent.click(await screen.findByText('place LAUNCH_PAD'));
    await waitFor(() => { expect(card()).toHaveAttribute('data-stamped'); });
    expect(card()).toHaveTextContent(building('LAUNCH_PAD'));
    await settle(1_000);
    expect(card()).not.toHaveAttribute('data-stamped');
    expect(card()).toHaveTextContent(building('ALLOY_STORAGE'));
  });
});

/** Order (owner 2026-12-26): an unseen attack with an open revenge, then a reward to take, then the road below Command Center 3. */
describe('an attack nobody has read yet', () => {
  const HOUR = 3_600_000;
  const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
  const none = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  const raided = (over: object = {}, lootLost = { ALLOY: 9_000, CRYSTAL: 3_400, DEUTERIUM: 0 }) => ({ id: 'd1', missionId: 'm1', role: 'DEFENDER', status: 'RESOLVED', planetId: 'p1', opponent: 'Kerem', opponentPlanetId: 'k1',
    arrivesAt: iso(-3 * HOUR), orbitExpiresAt: iso(-3 * HOUR), busy: false, aborted: null, resolvedAt: iso(-2 * HOUR), revengeUntil: iso(10 * HOUR - 500),
    result: { stars: 1, percent: 55, loot: lootLost, defence: { wrecks: {}, rebuild: { cost: none, seconds: 0 }, lootLost, lootCap: none } }, ...over });
  const attack = /Kerem.*12,400/;
  const shown = async () => { await waitFor(() => { expect(card()).toHaveAttribute('data-tone', 'hostile'); }); return card()!; };

  it('comes before a reward and the road, says what was taken and how long the revenge stands, and opens the log', async () => {
    api.v2RaidLog.mockResolvedValue([raided()]);
    api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimable' }));
    show(baseOf(BASICS));
    const first = await shown();
    expect(document.querySelectorAll('.gk-goal')).toHaveLength(1);
    expect(first).toHaveTextContent(attack);
    expect(first).toHaveTextContent(i18n.t('base2.revenge.tag'));
    expect(first).toHaveTextContent(i18n.t('base2.revenge.left', { time: '9h 59m' }));
    press(first);
    expect(await screen.findByText(i18n.t('base2.revenge.take'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: i18n.t('sheet.close') }));
    expect(await cardOf(i18n.t('base2.goal.reward')), 'read: the next in line').toHaveAttribute('data-tone', 'action');
  });
  it('shows at Command Center 3 and above too, where no road is left', async () => {
    api.v2RaidLog.mockResolvedValue([raided()]);
    show(baseOf(KM1, { km: 5 }));
    await shown();
  });
  it('names the raider when nothing was taken, and the newest of two', async () => {
    api.v2RaidLog.mockResolvedValue([raided({ id: 'd2', opponent: 'Vega', resolvedAt: iso(-HOUR) }, none), raided()]);
    show(baseOf(BASICS));
    expect(await shown()).toHaveTextContent(i18n.t('base2.revenge.hit', { name: 'Vega' }));
  });
  it('gives way once it was read, once the revenge is over, and when there was none', async () => {
    for (const rows of [[raided({ revengeUntil: iso(-1) })], [raided({ revengeUntil: undefined })]]) {
      api.v2RaidLog.mockResolvedValue(rows);
      show(baseOf(BASICS));
      expect(await cardOf(building('LAUNCH_PAD'))).toHaveAttribute('data-tone', 'self');
      cleanup();
    }
    localStorage.setItem('astera.v2.logSeenAt', String(Date.now()));
    api.v2RaidLog.mockResolvedValue([raided()]);
    show(baseOf(BASICS));
    expect(await cardOf(building('LAUNCH_PAD'))).toHaveAttribute('data-tone', 'self');
  });
  it('waits like every card: under an open page and while a fleet is coming', async () => {
    api.v2RaidLog.mockResolvedValue([raided()]);
    pending.list = [{ kind: 'incoming', arriveAt: new Date(Date.now() + 60_000), departAt: new Date(), targetName: 'x' }];
    show(baseOf(BASICS));
    await waitFor(() => { expect(api.v2RaidLog).toHaveBeenCalled(); });
    await settle();
    expect(card()).toBeNull();
  });
});

/** THREE SMALL JOBS A DAY (owner 2026-12-26, v2 growth phase 8): the same card, once the road is over. */
describe('the day\'s jobs on the card', () => {
  const name = (id: 'RAID' | 'MINE' | 'PROBE') => i18n.t(`rewards.daily.quests.${id}`);
  const km3 = () => baseOf(KM1, { km: 3 });
  const tag = i18n.t('base2.goal.today');
  /** Owner 2026-12-31: "Bir savaş yap 1/3" read as three battles to fight. */
  it('says whose job it is without counting the day beside it', () => {
    for (const lng of ['tr', 'en', 'de', 'fr', 'es', 'ja']) expect(i18n.t('base2.goal.today', { lng })).not.toMatch(/\d/);
  });
  it('from Command Center 3 on names the next job, how far it is and what it pays; the raid leads to the galaxy, to no base', async () => {
    api.dailyQuests.mockResolvedValue(dayOf([['RAID', 'locked'], ['MINE', 'locked'], ['PROBE', 'locked']]));
    show(km3());
    const shown = await cardOf(name('RAID'));
    expect(shown).toHaveTextContent(tag);
    expect(shown).toHaveTextContent(/3\.9K.*3\.6K/);
    expect(shown).toHaveAttribute('data-tone', 'self');
    press(shown);
    expect(toGalaxy).toHaveBeenCalledTimes(1);
    expect(showWorld).not.toHaveBeenCalled();
  });
  it('the mining job counts its flights and leads to the nearest rock; the probe to the galaxy', async () => {
    api.dailyQuests.mockResolvedValue(dayOf([['RAID', 'claimed'], ['MINE', 'locked', 1], ['PROBE', 'locked']]));
    show(km3());
    const shown = await cardOf(name('MINE'));
    expect(shown).toHaveTextContent(tag);
    expect(shown).toHaveTextContent(/1 \/ 2/);
    press(shown);
    expect(showRock).toHaveBeenCalledWith('rock-1');
    cleanup();
    api.dailyQuests.mockResolvedValue(dayOf([['RAID', 'claimed'], ['MINE', 'claimed'], ['PROBE', 'locked']]));
    show(km3());
    press(await cardOf(name('PROBE')));
    expect(toGalaxy).toHaveBeenCalledTimes(1);
  });
  it('pays a finished job on the card, stamps it, and leaves the place empty after the third', async () => {
    const all = dayOf([['RAID', 'claimed'], ['MINE', 'claimed'], ['PROBE', 'claimed']]);
    api.dailyQuests.mockResolvedValue(dayOf([['RAID', 'claimed'], ['MINE', 'claimed'], ['PROBE', 'claimable']]));
    api.claimDailyQuest.mockImplementation(() => {
      api.dailyQuests.mockResolvedValue(all);
      return Promise.resolve({ granted: { alloy: 0, crystal: 0, deuterium: 15, honor: 0 }, quests: all, planet: { planet: { id: 'p1' } } });
    });
    show(km3());
    const shown = await cardOf(i18n.t('base2.goal.reward'));
    expect(shown).toHaveAttribute('data-tone', 'action');
    expect(shown).toHaveTextContent(tag);
    press(shown);
    await waitFor(() => { expect(card()).toHaveAttribute('data-stamped'); });
    expect(api.claimDailyQuest.mock.calls).toEqual([['PROBE']]);
    expect(api.claimReward).not.toHaveBeenCalled();
    await settle(1_000);
    expect(card()).toBeNull();
  });
  it('taken on another screen first: goes quietly to the right state', async () => {
    api.dailyQuests.mockResolvedValue(dayOf([['RAID', 'claimable'], ['MINE', 'locked'], ['PROBE', 'locked']]));
    api.claimDailyQuest.mockImplementation(() => {
      api.dailyQuests.mockResolvedValue(dayOf([['RAID', 'claimed'], ['MINE', 'locked'], ['PROBE', 'locked']]));
      return Promise.reject(new ApiError('DAILY_QUEST_TAKEN', 'no', 400));
    });
    show(km3());
    press(await cardOf(i18n.t('base2.goal.reward')));
    await cardOf(name('MINE'));
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('is taken below Command Center 3 as well, before the road', async () => {
    api.dailyQuests.mockResolvedValue(dayOf([['RAID', 'claimable'], ['MINE', 'locked'], ['PROBE', 'locked']]));
    show(baseOf(BASICS));
    press(await cardOf(i18n.t('base2.goal.reward')));
    await waitFor(() => { expect(api.claimDailyQuest).toHaveBeenCalledWith('RAID'); });
  });
  it('renews by itself when the day turns under the open base', async () => {
    api.dailyQuests.mockResolvedValue(dayOf([['RAID', 'claimed'], ['MINE', 'claimed'], ['PROBE', 'claimed']], 300));
    show(km3());
    await waitFor(() => { expect(api.dailyQuests).toHaveBeenCalledTimes(1); });
    api.dailyQuests.mockResolvedValue(dayOf([['RAID', 'locked'], ['MINE', 'locked'], ['PROBE', 'locked']]));
    expect(card()).toBeNull();
    await waitFor(() => { expect(card()).toHaveTextContent(name('RAID')); }, { timeout: 9_000 });
  }, 12_000);
  it('stays away while the list is on its way: no road goal or job is shown and taken back', async () => {
    api.dailyQuests.mockReturnValue(new Promise(() => undefined));
    show(baseOf(BASICS));
    await waitFor(() => { expect(api.dailyQuests).toHaveBeenCalled(); });
    await settle();
    expect(card()).toBeNull();
  });
  it('a list that cannot be read costs only its own card', async () => {
    api.dailyQuests.mockRejectedValue(new ApiError('INTERNAL', 'no', 500));
    show(baseOf(BASICS));
    await cardOf(building('LAUNCH_PAD'));
  });
});

describe('when the card stays away', () => {
  const never = async () => { await waitFor(() => { expect(screen.getAllByRole('button', { name: /^Build/ }).length).toBeGreaterThan(0); }); await settle(); expect(card()).toBeNull(); };
  it('until the rewards are known: it never shows a goal and changes its mind', async () => {
    api.rewards.mockReturnValue(new Promise(() => undefined));
    show(baseOf(BASICS));
    await never();
  });
  it('during the first lessons', async () => {
    show({ ...baseOf([]), tutorial: {} });
    await settle();
    expect(card()).toBeNull();
  });
  it('while a fleet is coming at the base', async () => {
    pending.list = [{ kind: 'incoming', arriveAt: new Date(Date.now() + 60_000), departAt: new Date(), targetName: 'x' }];
    show(baseOf(BASICS));
    await never();
  });
  it('while production has stopped: that key stands in its place', async () => {
    const given = baseOf(BASICS);
    const old = Date.now() - 30 * 3_600_000;
    show({ ...given, econ: { ...given.econ, collectedAt: old, settledAt: old } });
    expect((await screen.findAllByText(i18n.t('base2.stopped.start'))).length).toBeGreaterThan(0);
    await settle();
    expect(card()).toBeNull();
  });
  it('under an open page, and from Command Center 3 on', async () => {
    show(baseOf(BASICS));
    await cardOf(building('LAUNCH_PAD'));
    press(screen.getByRole('button', { name: new RegExp(i18n.t('base2.army.open')) }));
    expect(card()).toBeNull();
    cleanup();
    show(baseOf(KM1, { km: 3 }));
    await never();
  });
  it('while the fleet is over its target: the orders strip speaks, the card has another goal', async () => {
    const raid = { id: 'r1', missionId: 'm1', role: 'ATTACKER' as const, status: 'ORBIT_READY' as const, planetId: 'n1', opponent: 'x', arrivesAt: new Date().toISOString(), orbitExpiresAt: new Date(Date.now() + 60_000).toISOString(), busy: false, aborted: null, result: null };
    show(baseOf(RAIDING), { raids: [raid] });
    await cardOf(building('MINING_DOCK'));
  });
});

/** THE NEXT CHAPTER (review 2026-12-28): nobody found the chapters behind the star key. */
describe('the next chapter on the card', () => {
  const chapters = (won: number) => ({ lessons: LESSON_IDS.map((id, k) => ({ id, reward: { alloy: 1, crystal: 1, gems: LESSON.gems[id] }, state: k < won ? 'claimed' : k === won ? 'open' : 'locked' })) });
  const waiting = () => { api.rewards.mockResolvedValue(rewardsOf({ RAID: 'claimed' })); show(baseOf(KM1, { km: 3 })); };
  // jsdom has no scrollIntoView, which the chapters call.
  Element.prototype.scrollIntoView = () => undefined;
  it('names it, says the fleet is lent and what a win pays, and opens the chapters on it', async () => {
    await i18n.changeLanguage('tr');
    api.v2Lessons.mockResolvedValue(chapters(1));
    waiting();
    const shown = await cardOf('Bölüm 2: Dolu Yağmuru');
    expect(shown).toHaveTextContent('Filo ödünç');
    expect(shown).toHaveAccessibleName(new RegExp(`Filo ödünç\\. ${i18n.t('base2.gems', { value: String(LESSON.gems.HAIL) })}`));
    press(shown);
    expect(await screen.findByRole('dialog', { name: 'Bölümler' })).toBeInTheDocument();
    expect(screen.getByText('Dolu Yağmuru').closest('li')).toHaveAttribute('data-on');
    expect(api.v2Lessons).toHaveBeenCalledTimes(1);
    await i18n.changeLanguage('en');
  });
  it('shows nothing that is taken back while the chapters are on their way', async () => {
    api.v2Lessons.mockReturnValue(new Promise(() => undefined));
    waiting();
    await waitFor(() => { expect(api.v2Lessons).toHaveBeenCalled(); });
    await settle();
    expect(card()).toBeNull();
  });
});
