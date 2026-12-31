import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GRID, SHIPS, applyWideHold, cargoHold, pirateLoot, starterBase, storageCapacity } from '@astera/rules/base2d';
import { BATTLE_ENGINE, MEYDAN, fieldToWorld, formationPlaces, stepBattle } from '@astera/rules/siege2d';
import { keys } from '../src/api/keys.js';
import { galaxySchema, type Contact, type PendingThread, type PirateFleet } from '../src/api/schemas.js';
import { raidViewSchema, replaySchema, type RaidLogEntry, type RaidView } from '../src/api/v2Schemas.js';
import { ownFlightClearance, contactClearance, flightBalls } from '../src/galaxy/Fleets.js';
import { PirateFleetFocus } from '../src/galaxy/PirateFleetFocus.js';
import { PIRATE_AIM, extentBelow, foeOf, meetingOf, pirateFormation, pirateReach, pirateStop, sideView, waitingAt } from '../src/galaxy/pirateFormation.js';
import { tagLook as lookOf, tagTall } from '../src/galaxy/tagSize.js';
import { contactPosition, legStandoff, threadPosition, toWorld } from '../src/galaxy/scene.js';
import { FLEET_CRAFT, formationAimDirection } from '../src/galaxy/flightVisual.js';
import { CRAFT_SCALE } from '../src/galaxy/scene.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { nameNeutrals } from '../src/i18n/neutralName.js';
import { pirateBlock, pirateCrew, pirateHaul } from '../src/lib/pirateFleet.js';
import { logOutcome } from '../src/v2base/battleLog.js';
import { baseLaunchPlan } from '../src/v2base/launchPlan.js';
import { beginBattle, scoutSession, type LiveRaid } from '../src/v2base/liveRaid.js';
import { BURN_S, DOORS_S, MOTHER_ORDER, FALL_S, FLEE_HOLD_MS, MOTHER_LENGTH, escortFrame, holdPieces, landOf, motherAt, motherSpot, pieceAt } from '../src/v2base/motherShip.js';
import { attackWon, outcomeOf } from '../src/v2base/outcome.js';
import { RaidEnd } from '../src/v2base/RaidEnd.js';
import { RaidLogRow } from '../src/v2base/RaidLogRow.js';
import { turnedWhy } from '../src/v2base/raidModel.js';
import { replayAgain, replayOf } from '../src/v2base/replay.js';
import { leavingOf } from '../src/v2base/useLiftoffHold.js';
import { PirateFleetChip } from '../src/screens/PirateFleetHud.js';
import { planetView } from './fixtures.js';
import { commitWhole } from './wholeFleet.js';

/** THE ROAMING PIRATE FLEET ON THE PHONE (owner 2026-12-26, docs/v2-buyume/faz-10-korsan-filosu.md). */
const api = vi.hoisted(() => ({
  clanBadge: vi.fn(() => Promise.resolve({ membership: null })), skins: vi.fn(() => Promise.resolve({ clanFlagId: null })), v2Base: vi.fn(() => Promise.reject(new Error('no base'))),
  v2Raids: vi.fn(() => Promise.resolve([])), v2RaidLog: vi.fn(() => Promise.resolve([])), v2ScoutRaid: vi.fn(), v2CommitRaid: vi.fn(), v2FinishRaid: vi.fn(), v2AbortRaid: vi.fn(() => Promise.resolve({})),
}));
const scene = vi.hoisted((): { live: unknown } => ({ live: null }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => () => undefined, describe: (e: unknown) => String(e) }));
vi.mock('@react-three/drei', () => ({ useGLTF: Object.assign(() => ({}), { preload: () => undefined }), Html: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: ({ children }: { children?: ReactNode }) => <>{children}</> }));
vi.mock('../src/v2base/SiegeLayer.js', () => ({ SiegeLayer: (p: { live: LiveRaid }) => { scene.live = p.live; return null; } }));
vi.mock('../src/v2base/formationDrag.js', async (original) => ({ ...(await original<object>()), BattleDropProjector: () => null, FormationDragGhost: () => null }));
vi.mock('../src/lib/battleMusic.js', async (original) => ({ ...(await original<object>()), useBattleMusic: () => undefined }));
vi.mock('../src/v2base/sceneReady.js', () => ({ ScenePending: () => null, ArrivalCurtain: () => null }));
vi.mock('../src/v2base/useLiftoffHold.js', async (original) => ({ ...(await original<object>()), useLiftoffHold: (over: boolean) => over }));
const { LiveRaidScreen } = await import('../src/v2base/LiveRaidScreen.js');
const { BaseLaunchSheet } = await import('../src/v2base/BaseLaunchSheet.js');

const NOW = Date.now();
const MIN = 60_000;
const ship = (type: 'SWARM' | 'GUARDIAN' | 'SNIPER', n: number, level = 2) => Array.from({ length: n }, () => ({ ship: type, level, hpLost: 0 }));
const pirates = (over: Partial<PirateFleet> = {}): PirateFleet => ({
  id: 'w-1', name: 'Korsan filosu', position: { x: 900, y: 0, z: 0 }, km: 3, ships: [...ship('SWARM', 14), ...ship('GUARDIAN', 4, 3), ...ship('SNIPER', 3)],
  formation: 'PINCER', leavesAt: new Date(NOW + 130 * MIN), ...over,
});
const text = (): string => document.body.textContent;
const t = i18n.getFixedT('tr');

beforeEach(async () => { vi.clearAllMocks(); scene.live = null; await i18n.changeLanguage('tr'); });
afterEach(async () => { cleanup(); await i18n.changeLanguage('en'); });

describe('the server’s answers', () => {
  const wire = galaxySchema.shape.pirates;
  it('reads the fleets, drops one it cannot read, and an older server sends none', () => {
    const good = { ...pirates(), name: 'Pirates-7', leavesAt: new Date(NOW).toISOString() };
    expect(wire.parse([good, { ...good, id: 'w-2', formation: 'SOMETHING_NEW' }])).toEqual([{ ...pirates(), name: 'Pirates-7', leavesAt: new Date(NOW) }]);
    expect(wire.parse(undefined)).toBeUndefined();
  });
  it('a raid and a replay without the new fields read as over a base', () => {
    expect(raidViewSchema.shape.pirate.parse(undefined)).toBeUndefined();
    expect(replaySchema.shape.fieldOnly.parse(undefined)).toBeUndefined();
  });
  it('is named in the reader’s language, without its number', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      expect(nameNeutrals({ pirates: [{ name: 'Pirates-7' }], raid: { opponent: 'Pirates-7' } })).toEqual({ pirates: [{ name: i18n.t('base2.pirate.name') }], raid: { opponent: i18n.t('base2.pirate.name') } });
      expect(nameNeutrals({ name: 'Pirates-of-Orion' })).toEqual({ name: 'Pirates-of-Orion' });
    }
  });
});

describe('what the card reads', () => {
  it('its ships by type, how many are left and at what level', () => {
    expect(pirateCrew(pirates()).map((c) => [c.ship, c.count, c.level])).toEqual([['SWARM', 14, 2], ['SNIPER', 3, 2], ['GUARDIAN', 4, 3]].sort((a, b) => ['SWARM', 'SNIPER', 'GUARDIAN'].indexOf(a[0] as string) - ['SWARM', 'SNIPER', 'GUARDIAN'].indexOf(b[0] as string)));
    expect(pirateCrew(pirates({ ships: ship('SWARM', 1) }))).toHaveLength(1);
  });
  it('what a win brings home: the hold by the commander’s own level, no more than their rocket carries', () => {
    const own = pirateLoot(3, 3).total;
    expect(pirateHaul(3, { km: 3, pad: 10, tree: {} })).toEqual({ haul: applyWideHold(own, {}), short: false });
    expect(pirateHaul(3, { km: 3, pad: 1, tree: {} })).toEqual({ haul: cargoHold(1), short: true });
    expect(pirateHaul(3, { km: 9, pad: 10, tree: {} }).haul.ALLOY).toBeLessThan(own.ALLOY);
    expect(pirateHaul(3, { km: 3, pad: 0, tree: undefined }), 'no Launch Pad yet: told whole').toEqual({ haul: own, short: false });
  });
  it('the key’s reason, the first that holds', () => {
    const at = { now: NOW, taken: false, mine: false, minutes: 20 };
    expect(pirateBlock(pirates(), at)).toBeNull();
    expect(pirateBlock(pirates(), { ...at, mine: true, taken: true })).toBe('MINE_FLYING');
    expect(pirateBlock(pirates(), { ...at, taken: true, minutes: 0 })).toBe('TAKEN');
    expect(pirateBlock(pirates(), { ...at, minutes: 0 })).toBe('NO_SHIPS');
    expect(pirateBlock(pirates(), { ...at, minutes: 131 })).toBe('LEAVES_FIRST');
    expect(pirateBlock(pirates(), { ...at, minutes: 130 }), 'there the very minute they go').toBeNull();
  });
});

describe('the card', () => {
  const card = (over: Partial<Parameters<typeof PirateFleetFocus>[0]> = {}) => {
    const on = { onAttack: vi.fn(), onClose: vi.fn(), onToggle: vi.fn() };
    render(<PirateFleetFocus fleet={pirates()} now={NOW} minutes={18} haul={{ haul: { ALLOY: 1200, CRYSTAL: 800, DEUTERIUM: 40 }, short: false }} block={null} over={null} open {...on} {...over} />);
    return on;
  };
  const key = () => document.querySelector<HTMLButtonElement>('[data-attack]')!;

  it('says its ships, its line-up, the loot, when it goes and how long the flight is', () => {
    const on = card();
    for (const word of ['Korsan filosu', '×14', '×4', '×3', t('base2.battle.formations.PINCER'), '2 sa 10 dk sonra gidiyor', '18 dk']) expect(text(), word).toContain(word);
    expect(text()).toContain('1,2K');
    fireEvent.click(key());
    expect(on.onAttack).toHaveBeenCalledOnce();
  });
  it('closed it shows the same facts and the key', () => {
    card({ open: false });
    expect(text()).toContain('×14');
    expect(text()).toContain('2 sa 10 dk sonra gidiyor');
    expect(key()).toBeEnabled();
  });
  it('a key that cannot be pressed says why', () => {
    for (const [over, why] of [
      [{ block: 'TAKEN' }, 'Başka bir komutan yolda'], [{ block: 'LEAVES_FIRST' }, 'Sen varmadan gidiyorlar'], [{ block: 'NO_SHIPS' }, t('base2.raid.noShips')], [{ block: 'MINE_FLYING' }, t('base2.pirate.flying')],
      [{ block: 'TAKEN', launchBlock: 'Filon toparlanıyor' }, 'Filon toparlanıyor'],
    ] as const) {
      const on = card(over);
      expect(text(), why).toContain(why);
      fireEvent.click(key());
      expect(on.onAttack, why).not.toHaveBeenCalled();
      cleanup();
    }
  });
  it('over it the key opens the battle, whatever else stands in the way of a new fleet', () => {
    const onPress = vi.fn();
    const on = card({ block: 'TAKEN', over: { label: 'Saldır', onPress } });
    fireEvent.click(key());
    expect(onPress).toHaveBeenCalledOnce();
    expect(on.onAttack).not.toHaveBeenCalled();
  });
  it('its time over while somebody fights it: it goes when that is done', () => {
    card({ fleet: pirates({ leavesAt: new Date(NOW - MIN) }), block: 'TAKEN' });
    expect(text()).toContain(t('base2.pirate.leavesAfter'));
  });
  /** Owner 2026-12-26: whether it can be beaten is the player's to weigh. */
  it('weighs nothing for the commander, in any language, and Turkish says baskın, never akın', async () => {
    const verdict = /kolay|zor\b|şans|olasılık|öneri|easy|hard\b|chance|odds|recommend|leicht|schwer|chance|facile|difficile|fácil|difícil|probab|簡単|難し|確率|おすすめ|\bbots?\b|\bakın\b/iu;
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      card({ haul: { haul: { ALLOY: 1200, CRYSTAL: 800, DEUTERIUM: 40 }, short: true } });
      expect(text(), language).not.toMatch(verdict);
      expect(JSON.stringify(i18n.t('base2.pirate', { returnObjects: true })), language).not.toMatch(verdict);
      expect(text()).not.toContain('{{');
      cleanup();
    }
  });
});

describe('the launch', () => {
  const origin = { position: { x: 0, y: 0, z: 0 }, ready: { SWARM: 10 }, deuterium: 900, baysFree: 2, mods: { boost: 1, tech: {} } };
  it('a flight that would come too late does not leave; a quicker one does', () => {
    const at = (leavesIn: number | undefined, pace: 1 | 1.5) => baseLaunchPlan({ ...origin, ...(leavesIn === undefined ? {} : { leavesIn }) }, { x: 3000, y: 0, z: 0 }, { SWARM: 10 }, pace);
    const full = at(undefined, 1).minutes, fast = at(undefined, 1.5).minutes;
    expect(fast).toBeLessThan(full);
    expect(at((full + fast) / 2, 1).refusal).toBe('LEAVES_FIRST');
    expect(at((full + fast) / 2, 1.5).refusal).toBeNull();
    expect(at(full, 1).refusal).toBeNull();
  });
  it('the sheet says when they go and offers no quick raid, and nothing about a shield or a revenge', () => {
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    queries.setQueryData(keys.v2Base, { km: 1, trophies: 0, shieldUntil: new Date(NOW + 9 * 60 * MIN).toISOString(), guardUntil: null, empUntil: null, quickRaids: 3, planetId: 'p1', version: 1, serverNow: NOW, doc: starterBase(NOW) });
    queries.setQueryData(keys.v2RaidLog, []);
    render(<QueryClientProvider client={queries}>
      <BaseLaunchSheet planet={planetView({ fleet: { SWARM: 3 }, fleetCombatReady: { SWARM: 3 } }, { deuterium: 500 })} leavesAt={new Date(NOW + 60 * MIN)}
        target={{ id: 'w-1', position: { x: 2500, y: 0, z: 0 } }} title="Korsan filosu" onLaunched={() => undefined} onClose={() => undefined} />
    </QueryClientProvider>);
    expect(document.querySelector('[data-pirates-leave]')?.textContent).toContain('sonra gidiyor');
    for (const none of ['[data-quick-raid]', '[data-own-shield]', '[data-revenge]']) expect(document.querySelector(none), none).toBeNull();
  });
});

const mine = [...ship('SNIPER', 6), ...ship('GUARDIAN', 3)];
const defence = { fleet: ship('SWARM', 2, 1), formation: 'STANDARD' as const };
const loot = { ALLOY: 900, CRYSTAL: 700, DEUTERIUM: 30 };
const raid: RaidView = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'w-1', opponent: 'Korsan filosu', neutral: true, pirate: true, arrivesAt: '', orbitExpiresAt: '', busy: false, aborted: null, result: null, fleet: mine };
const given = { seed: 3, layout: [], garrisons: [{ buildingId: 'PIRATES', ships: defence.fleet }], formation: 'STANDARD' as const, silenced: false, fieldOnly: true, loot: { perBuilding: {}, total: loot, cap: loot }, hold: loot };
const session = () => scoutSession({ raidId: 'r1', layout: [], fleet: mine, offer: loot, hold: loot, defence, fieldOnly: true });
const fought = (): LiveRaid => { const s = session(); commitWhole(s); beginBattle(s, given); while (!s.battle!.finished) stepBattle(s.battle!); return s; };

describe('a battle with no base behind the field', () => {
  it('has no side to choose: the line-up opens with the first card in hand', () => {
    expect(session()).toMatchObject({ step: 'FORM', side: 'S', asking: false, fieldOnly: true });
    expect(session().chosenType).not.toBeNull();
  });
  it('ends with the field, and is the same battle watched again, here or from the server’s copy', () => {
    const s = fought();
    expect(s.battle).toMatchObject({ phase: 'FIELD', siegeAt: -1, finished: true, field: { winner: 'ATTACK' } });
    const again = replayAgain(s)!;
    const stored = replayOf('r1', replaySchema.parse({ engineVersion: BATTLE_ENGINE, replayable: true, status: 'RESOLVED', result: null, ...given, fleet: mine, commands: s.commands }))!;
    for (const live of [again, stored]) {
      while (!live.battle!.finished) stepBattle(live.battle!);
      expect(live.battle!.tick).toBe(s.battle!.tick);
      expect(live.battle!.phase).toBe('FIELD');
    }
  });

  const soon = { timeout: 2500 };
  const mount = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><LiveRaidScreen raid={raid} onRefused={vi.fn()} onDone={vi.fn()} onHome={vi.fn()} /></QueryClientProvider>);
    return { client };
  };
  const scouted = { ...raid, status: 'SCOUTING', base: { layout: [], loot, hold: loot, silenced: false, fieldOnly: true, defence } };

  it('is fought and won on the raid’s own screen without a word of a base, a side, a star or a trophy', async () => {
    api.v2ScoutRaid.mockResolvedValue(scouted);
    api.v2FinishRaid.mockResolvedValue(won);
    mount();
    await waitFor(() => { expect(scene.live).not.toBeNull(); });
    expect(screen.queryByText(t('base2.battle.pickSide'))).toBeNull();
    expect(text()).toContain(t('base2.pirate.loot'));
    const card = await fightToTheEnd();
    expect(card.querySelector('.gk-result__stars')).toBeNull();
    expect(card.textContent).toContain('Ana gemi yükünü bırakıp kaçtı');
    expect(card.textContent).not.toMatch(/%|yıldız|kupa/iu);
  });
  // 2026-12-29: 30,000 came into a store with room for 55,000, and the card said that 25,000 of it would fit.
  it.each([['fits', 1_000, null], ['does not fit', 500, 'Depoya 500 sığar. Ganimet üste inmeden yer açmazsan gerisi kaybolur']] as const)('a hold that %s is weighed against the stores before it came in', async (_, left, warning) => {
    const start = starterBase(NOW), cap = storageCapacity(start.econ).ALLOY;
    const base = (version: number, alloy: number) => ({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'p1', version, serverNow: NOW,
      doc: { ...start, econ: { ...start.econ, resources: { ALLOY: alloy, CRYSTAL: 0, DEUTERIUM: 0 } } } });
    api.v2Base.mockResolvedValue(base(1, cap - left) as never);
    api.v2ScoutRaid.mockResolvedValue(scouted);
    api.v2FinishRaid.mockImplementation(() => {
      api.v2Base.mockResolvedValue(base(2, Math.min(cap, cap - left + loot.ALLOY)) as never);
      return Promise.resolve(won);
    });
    const { client } = mount();
    await waitFor(() => { expect(scene.live).not.toBeNull(); });
    await waitFor(() => { expect(client.getQueryData(keys.v2Base)).toMatchObject({ version: 1 }); });
    const card = await fightToTheEnd();
    // An icon on the resource: its words are in its key's name (owner 2026-12-29).
    const said = () => within(card).queryAllByRole('button', { name: /kaybolur/ }).flatMap((b) => b.getAttribute('aria-label')?.match(/Depo[^+]*kaybolur/u)?.[0] ?? []);
    expect(said()).toEqual(warning === null ? [] : [warning]);
    await act(async () => { await client.refetchQueries({ queryKey: keys.v2Base }); });
    expect(client.getQueryData(keys.v2Base)).toMatchObject({ version: 2 });
    expect(said(), 'the fleet is home').toEqual(warning === null ? [] : [warning]);
    api.v2Base.mockImplementation(() => Promise.reject(new Error('no base')));
  });
  const won = { ...raid, status: 'RESOLVED', result: { won: true, stars: 0, percent: 0, loot, survivors: mine } };
  const fightToTheEnd = async () => {
    api.v2CommitRaid.mockResolvedValue({ seed: 3, base: given });
    const live = scene.live as LiveRaid;
    const at = formationPlaces(mine, 'STANDARD', 'ATTACK');
    act(() => { live.places = [...at]; });
    await waitFor(() => { expect(screen.getByRole('button', { name: t('base2.live.attack') })).toBeEnabled(); }, soon);
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.attack') }));
    fireEvent.click(await screen.findByRole('button', { name: t('base2.live.end') }, soon));
    fireEvent.click(screen.getAllByRole('button', { name: t('base2.live.end') }).at(-1)!);
    return screen.findByRole('dialog', { name: 'Korsan filosu dağıldı' });
  };
  it('they went before the look: said so, not "raided"', async () => {
    api.v2ScoutRaid.mockResolvedValue({ ...raid, status: 'TURNED', aborted: 'RESTING' });
    mount();
    expect(await screen.findByText(t('base2.pirate.gone'))).toBeInTheDocument();
    expect(turnedWhy(raid, 'RESTING')).toBe('base2.pirate.gone');
    expect(turnedWhy({}, 'RESTING')).toBe('base2.raid.aborted.RESTING');
    expect(turnedWhy(raid, 'RECALLED')).toBe('base2.raid.aborted.RECALLED');
  });
});

describe('how it ended', () => {
  it('is won by the field, not by a star', () => {
    expect(outcomeOf({ won: true, stars: 0, loot })).toMatchObject({ win: true, fieldOnly: true, stars: 0 });
    expect(outcomeOf({ won: false, stars: 0 })).toMatchObject({ win: false, fieldOnly: true });
    expect(outcomeOf({ stars: 1 })).toMatchObject({ win: true, fieldOnly: false });
    expect([attackWon(null), attackWon({ stars: 0 }), attackWon({ stars: 2 })]).toEqual([false, false, true]);
  });
  it('lost, the card says the mother ship kept its cargo', () => {
    render(<RaidEnd outcome={outcomeOf({ won: false, stars: 0 })} trophies={false} fleet={[]} onDone={() => undefined} />);
    expect(screen.getByRole('dialog', { name: t('base2.live.defeat') }).textContent).toContain('Ana gemi yükünü vermedi');
    expect(document.querySelector('.gk-result__stars')).toBeNull();
  });
  it('the battle log tells it won or lost, with no stars', () => {
    const entry = (won: boolean): RaidLogEntry => ({ ...raid, status: 'RESOLVED', resolvedAt: new Date(NOW - MIN).toISOString(), result: { won, stars: 0, percent: 0, ...(won ? { loot } : {}) }, lost: {} });
    for (const won of [true, false]) {
      render(<RaidLogRow entry={entry(won)} now={NOW} onWatch={() => undefined} />);
      expect(text()).toContain(won ? 'Korsanları yendin' : 'Korsanları yenemedin');
      expect(text()).not.toMatch(/yıldız|%/iu);
      expect(logOutcome(entry(won))).toBe(won ? 'win' : 'loss');
      cleanup();
    }
  });
});

describe('the mother ship', () => {
  const fleets = [['a large one', pirates()], ['a small one', pirates({ ships: ship('GUARDIAN', 2), formation: 'STANDARD' })]] as const;
  const over = (p: PirateFleet) => ({ side: 'S' as const, defence: { fleet: p.ships, formation: p.formation } });
  /** Depth on the field, 0 at the pirates' own edge; the picture's top is the far side. */
  const depth = (y: number): number => y - fieldToWorld('S', MEYDAN.width / 2, 0).y;
  it.each(fleets)('hangs right behind the rear row of its escort, over no ship’s place: %s', (_, p) => {
    const rear = Math.min(...formationPlaces(p.ships, p.formation, 'DEFENSE').map((at) => at.y));
    const bow = depth(motherSpot(over(p)).y) + MOTHER_LENGTH / 2;
    expect(bow).toBeLessThan(rear);
    expect(rear - bow).toBeLessThan(1);
    expect(motherAt(null, 10)).toMatchObject({ away: 0, turn: 0, gone: false });
  });
  it.each(fleets)('the battle opens on all of them, clear of the bars: %s', (_, p) => {
    const size = { width: 350, height: 812 }, clear = { top: 60, bottom: 180 };
    const frame = escortFrame(over(p), size, clear);
    const x = (v: number): number => size.width / 2 + (v - frame.x) * frame.zoom, y = (v: number): number => size.height / 2 + (v - frame.y) * frame.zoom;
    const mother = motherSpot(over(p));
    expect(y(mother.y - MOTHER_LENGTH / 2)).toBeGreaterThanOrEqual(clear.top);
    for (const at of formationPlaces(p.ships, p.formation, 'DEFENSE')) {
      const on = fieldToWorld('S', at.x, at.y);
      expect(x(on.x)).toBeGreaterThan(0);
      expect(x(on.x)).toBeLessThan(size.width);
      expect(y(on.y)).toBeLessThan(size.height - clear.bottom);
    }
  });
  it('stands on open ground: the land is moved only when there is no base, and its deck ends up behind the player', () => {
    expect(landOf(null)).toBeUndefined();
    expect(landOf({ side: 'S', fieldOnly: false })).toBeUndefined();
    const [x, z] = landOf({ side: 'S', fieldOnly: true })!;
    const middle = fieldToWorld('S', MEYDAN.width / 2, MEYDAN.depth / 2);
    expect(x).toBeCloseTo(2 * (middle.x - GRID.size / 2));
    // The deck's middle is as far beyond the field as the base's was before it.
    expect(z + GRID.size / 2 - middle.y).toBeCloseTo(middle.y - GRID.size / 2);
  });
  it('won, it opens its hold first, then turns, burns and is gone while the picture still holds', () => {
    expect(motherAt(DOORS_S + 0.1, 0)).toMatchObject({ away: 0, turn: 0, gone: false });
    const later = motherAt(BURN_S + 1.4, 0);
    expect(later.turn).toBe(1);
    expect(later.away).toBeGreaterThan(motherAt(BURN_S + 1, 0).away);
    expect(later.throttle).toBe(1);
    expect(FLEE_HOLD_MS).toBeGreaterThan((BURN_S + 1.4) * 1000);
    expect(FLEE_HOLD_MS).toBeLessThan(4_200);
  });
  it('what falls is what the hold held: only those resources, on the ground before the picture goes', () => {
    const pieces = holdPieces(loot);
    expect(new Set(pieces.map((p) => p.kind))).toEqual(new Set(['ALLOY', 'CRYSTAL', 'DEUTERIUM']));
    expect(holdPieces({ ...loot, CRYSTAL: 0 }).some((p) => p.kind === 'CRYSTAL')).toBe(false);
    expect(holdPieces(null)).toEqual([]);
    for (const p of pieces) {
      expect(pieceAt(p, p.start - 0.01)).toBeNull();
      expect(p.start + FALL_S).toBeLessThan(FLEE_HOLD_MS / 1000);
      const lying = pieceAt(p, p.start + FALL_S + 2)!;
      expect(lying.landed).toBe(true);
      expect(pieceAt(p, p.start + FALL_S + 3)).toEqual(lying);
    }
  });
  it('is what leaves at the end of a won battle over pirates; lost, nothing does', () => {
    expect(leavingOf(fought())).toBe('MOTHER_SHIP');
    expect(leavingOf(session())).toBeNull();
    const lost = fought();
    lost.battle!.field.winner = 'DEFENSE';
    expect(leavingOf(lost)).toBeNull();
  });
});

// The coordinator's points from his own play, 2026-12-29.
describe('found from the galaxy: the chip under the signal’s', () => {
  const HOME = { x: 0, y: 0, z: 0 };
  const far = pirates({ id: 'far', position: { x: 0, y: 900, z: 0 } }), near = pirates({ id: 'near', position: { x: 0, y: 0, z: -200 } }), mid = pirates({ id: 'mid', position: { x: 500, y: 0, z: 0 } });
  it('says how many stand; a press goes to the nearest, the next press to the next, and round', () => {
    const onFocus = vi.fn();
    render(<PirateFleetChip fleets={[far, near, mid]} from={HOME} focusedId={null} onFocus={onFocus} />);
    const chip = screen.getByRole('button', { name: 'Korsan filosu · 3' });
    for (let i = 0; i < 4; i++) fireEvent.click(chip);
    expect(onFocus.mock.calls.map(([id]) => id as string)).toEqual(['near', 'mid', 'far', 'near']);
  });
  it('goes on from the one that is open, whoever opened it, and starts again when the last one is gone', () => {
    const onFocus = vi.fn();
    const { rerender } = render(<PirateFleetChip fleets={[far, near, mid]} from={HOME} focusedId="mid" onFocus={onFocus} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onFocus).toHaveBeenLastCalledWith('far');
    rerender(<PirateFleetChip fleets={[near, mid]} from={HOME} focusedId={null} onFocus={onFocus} />);
    fireEvent.click(screen.getByRole('button', { name: 'Korsan filosu · 2' }));
    expect(onFocus).toHaveBeenLastCalledWith('near');
  });
  it('is not there when no fleet stands', () => {
    render(<PirateFleetChip fleets={[]} from={HOME} focusedId={null} onFocus={vi.fn()} />);
    expect(document.querySelector('[data-pirate-chip]')).toBeNull();
  });
  it.each(LANGUAGES)('says it in %s', (lng) => {
    expect(i18n.getFixedT(lng)('base2.pirate.chip', { fleets: 3 })).toMatch(/3/u);
  });
});

describe('a fleet that waits before the pirates', () => {
  const big = pirates({ ships: [...ship('SWARM', 30), ...ship('GUARDIAN', 20), ...ship('SNIPER', 12)] });
  const small = pirates({ ships: ship('SNIPER', 2) });
  const HOME = { x: 0, y: 300, z: 0 };
  const flying = (p: PirateFleet, over: Partial<PendingThread> = {}): PendingThread => ({
    kind: 'fleet', targetName: p.name, minutesRemaining: 0, arriveAt: new Date(NOW), leg: 'outbound', overBase: true, fleet: { SWARM: 12, GUARDIAN: 6, SNIPER: 4 },
    path: { from: HOME, to: p.position, departAt: new Date(NOW - 10 * MIN), arriveAt: new Date(NOW) }, ...over,
  });
  /** How far the nearest part of the fleet is from the pirates' own first row, along the line between the two. */
  const gap = (at: readonly number[], thread: PendingThread, p: PirateFleet, scale: number): number => {
    const middle = toWorld(p.position);
    const nose = Math.max(...flightBalls(thread, true, FLEET_CRAFT * CRAFT_SCALE * scale).map((ball) => ball.at[2] + ball.radius));
    return Math.hypot(at[0]! - middle[0], at[1]! - middle[1], at[2]! - middle[2]) - nose - pirateReach(p) * scale;
  };
  it.each([['62 ships', big, 1], ['two ships', small, 1], ['62 ships, drawn larger', big, 1.6]] as const)('stops clear of their first row: %s', (_, p, scale) => {
    const thread = flying(p), stops = [pirateStop(p, scale)];
    const now = NOW + MIN;
    const at = ownFlightClearance(thread, stops, true, scale)(threadPosition(thread.path!, now, legStandoff(thread, stops)));
    const clear = gap(at, thread, p, scale);
    expect(clear).toBeGreaterThan(0.25 * CRAFT_SCALE * scale);
    expect(clear, 'and still before them, not somewhere on the way').toBeLessThan(4);
  });
  it('a stranger sees it stop there too', () => {
    const [from, to] = [HOME, big.position];
    // The server holds a fleet close to its address, which is empty space to it.
    const k = 0.97;
    const contact = { id: 'c', kind: 'fleet', from, to: { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: 0 }, startAt: new Date(NOW - MIN), endAt: new Date(NOW), landing: true, fleet: { SWARM: 12, GUARDIAN: 6, SNIPER: 4 } } as unknown as Contact;
    const stops = [pirateStop(big, 1)];
    const at = contactClearance(contact, stops, 1)(contactPosition(contact, NOW + MIN, []));
    expect(gap(at, flying(big), big, 1)).toBeGreaterThan(0.1);
  });
  it('they turn to face whoever comes, and to nobody else', () => {
    const own = foeOf(big, [flying(big)], [])!;
    expect(own).toEqual(toWorld(HOME));
    expect(foeOf(big, [flying(small)], [])).toEqual(toWorld(HOME));
    expect(foeOf(big, [flying({ ...big, position: { x: -900, y: 0, z: 0 } })], [])).toBeNull();
    expect(foeOf(big, [flying(big, { leg: 'return' })], [])).toBeNull();
    expect(foeOf(big, [flying(big, { kind: 'probe' })], [])).toBeNull();
    const contact = { id: 'c', kind: 'fleet', from: HOME, to: big.position, startAt: new Date(NOW - MIN), endAt: new Date(NOW), landing: true, fleet: { SWARM: 1 } } as unknown as Contact;
    expect(foeOf(big, [], [contact])).toEqual(toWorld(HOME));
    expect(foeOf(big, [], [{ ...contact, landing: false }])).toBeNull();
  });
  it('is the one the camera frames with them: mine or one I can see, once it stands there', () => {
    const contact = { id: 'c', kind: 'fleet', from: HOME, to: big.position, startAt: new Date(NOW - MIN), endAt: new Date(NOW), landing: true, fleet: { SWARM: 1 } } as unknown as Contact;
    const mine = flying(big, { id: 'm' });
    expect(waitingAt(big, [mine], [contact], NOW)).toEqual([{ kind: 'thread', key: 'm' }, { kind: 'contact', id: 'c' }]);
    expect(waitingAt(big, [mine], [contact], NOW - 1), 'still on the way').toEqual([]);
    expect(waitingAt({ ...big, position: { x: -900, y: 0, z: 0 } }, [mine], [contact], NOW)).toEqual([]);
    expect(waitingAt(big, [{ ...mine, leg: 'return' }], [{ ...contact, landing: false }], NOW)).toEqual([]);
  });
  it('and they are both in the picture, seen from the side', () => {
    const them = { at: [10, 0, 0] as const, radius: 2 }, me = { at: [4, 3, 0] as const, radius: 1 };
    const { middle, radius, line } = meetingOf(them, me);
    for (const { at, radius: size } of [them, me]) expect(Math.hypot(...middle.map((v, i) => v - at[i]!)) + size).toBeLessThanOrEqual(radius + 1e-9);
    expect(radius, 'no wider than the two').toBeCloseTo((Math.hypot(6, 3) + 3) / 2);
    // The camera came down the line between them, from my side or from theirs: it goes round to the nearer side of it.
    for (const from of [[-6, 4, 1], [-6, 4, -1], [6, 1, 0.5], [0, 5, 0]] as const) {
      const side = sideView(line, from);
      expect(Math.hypot(...side)).toBeCloseTo(1);
      const off = Math.abs(side[0] * line[0] + side[1] * line[1] + side[2] * line[2]);
      expect(Math.asin(off) * 180 / Math.PI, 'about square to the line').toBeLessThan(20);
      if (from[2] !== 0) expect(Math.sign(side[2])).toBe(Math.sign(from[2]));
      expect(side[1], 'a little from above').toBeGreaterThan(0.1);
    }
    // One straight over the other: any side will do, but it is one.
    expect(Math.hypot(...sideView([0, 1, 0], [3, 1, 0]))).toBeCloseTo(1);
  });
});

describe('their tag', () => {
  it('hangs under all that is drawn, near and far', () => {
    // Heights on the screen (px, down) and how far each part reaches there; the tag's middle under the lowest of them.
    expect(extentBelow([{ y: 400, r: 10 }, { y: 430, r: 60 }], 400)).toBe(90);
    expect(extentBelow([{ y: 400, r: 1 }], 400), 'far away the ships are a few px and the mark still clears them').toBe(1);
  });
  /** Owner 2026-12-31: zoomed out it stayed as large as near. It goes with the ships, as the numbers on them do. */
  it('shrinks with the ships as the camera goes away, stops growing once it reads, and is gone before it is a speck', () => {
    const tagLook = (px: number) => lookOf(px, tagTall(true));
    const near = tagLook(400), mid = tagLook(40), far = tagLook(12);
    expect(near.px).toBe(tagLook(4_000).px);
    expect(near.alpha).toBe(1);
    expect(mid.px).toBe(40);
    expect(mid.alpha).toBe(1);
    expect(far.alpha).toBe(0);
    let last = 0;
    for (let px = 0; px < 100; px++) { const { alpha } = tagLook(px); expect(alpha).toBeGreaterThanOrEqual(last); last = alpha; }
  });
});

/** Owner 2026-12-31: every ship pointed at the nose of the one in front. */
it('the ships that wait look the same way, the outermost too', () => {
  const { layout } = pirateFormation({ ships: (['SWARM', 'SNIPER', 'BULWARK', 'SHIELD', 'HUNTER'] as const).flatMap((ship) => Array.from({ length: 6 }, () => ({ ship, level: 3, hpLost: 0 }))) });
  expect(layout.slots.length).toBeGreaterThan(4);
  for (const slot of layout.slots) expect((Math.acos(formationAimDirection(slot, PIRATE_AIM)[2]) * 180) / Math.PI).toBeLessThan(1);
});

describe('the mother ship over the ships', () => {
  it('is drawn under every ship, shot, bar and mark until she turns to go; what falls from her stays under her till then', () => {
    expect(motherAt(null, 3).over).toBe(false);
    expect(motherAt(DOORS_S + 0.5, 3).over).toBe(false);
    expect(motherAt(BURN_S + 0.01, 3).over).toBe(true);
    const { shadow, hold, rim, hull, flames, cleared } = MOTHER_ORDER;
    const inOrder = [shadow, hold, rim, hull, flames, cleared];
    expect([...inOrder].sort((a, b) => a - b)).toEqual(inOrder);
    // The ground's own pictures are at 0 and below, the first shadow, ring and mark of a battle at 1.
    expect(shadow).toBeGreaterThan(0);
    expect(cleared).toBeLessThan(1);
  });
});

describe('the replay of a won battle', () => {
  const stored = (result: unknown) => replaySchema.parse({ engineVersion: 'v5.0', replayable: true, status: 'RESOLVED', result, pirate: true, seed: 3, layout: [], garrisons: given.garrisons, formation: 'STANDARD', fieldOnly: true, fleet: mine, commands: fought().commands });
  it('drops the hold it brought home', () => {
    const live = replayOf('r1', stored({ won: true, stars: 0, percent: 0, loot }))!;
    expect(new Set(holdPieces(live.loot?.total ?? live.offer).map((p) => p.kind))).toEqual(new Set(['ALLOY', 'CRYSTAL', 'DEUTERIUM']));
    expect(replayAgain(fought())!.offer).toEqual(loot);
  });
  it('lost, or told without loot, nothing falls', () => {
    expect(replayOf('r1', stored({ won: false, stars: 0, percent: 0 }))!.offer).toBeNull();
  });
});

describe('words that were wrong', () => {
  it.each(LANGUAGES)('a Swarm’s berths are the rules’ in %s', (lng) => {
    const detail = i18n.getFixedT(lng)('vocabulary.hull.SWARM.detail');
    expect(detail).toContain(String(SHIPS.SWARM.housing));
    expect(detail).not.toMatch(/beş|five|fünf|cinq|cinco|5枠/iu);
  });
});
