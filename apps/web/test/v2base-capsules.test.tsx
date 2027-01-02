import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAPSULE_TYPES, settleDoc, starterBase, type BaseCommand, type BaseDoc, type CapsuleType } from '@astera/rules/base2d';
import { MEYDAN, fieldToWorld, formationPlaces, sampleKm5Base, sampleKm5Garrisons, sampleShips } from '@astera/rules/siege2d';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { keys } from '../src/api/keys.js';
import { commandRequest } from '../src/api/v2Commands.js';
import { baseDocSchema, raidViewSchema, replaySchema } from '../src/api/v2Schemas.js';
import { ArmySheet } from '../src/v2base/ArmySheet.js';
import { armyView, capsuleEffect } from '../src/v2base/armyModel.js';
import { itemArt } from '../src/v2base/art.js';
import { BattleHud } from '../src/v2base/BattleHud.js';
import { KIT_MODELS } from '../src/v2base/kitModels.js';
import { advanceLive, beginBattle, capsuleTrayOf, scoutSession, selectCapsule, throwAt } from '../src/v2base/liveRaid.js';
import { refusalKey } from '../src/v2base/names.js';
import { replaySession } from '../src/v2base/replay.js';
import { SHOP_TABS } from '../src/v2base/shopModel.js';
import { practiceSession } from '../src/v2base/tutorial.js';
import { base2 as deBase2 } from '../src/i18n/locales/de/base2.js';
import { base2 as enBase2 } from '../src/i18n/locales/en/base2.js';
import { base2 as esBase2 } from '../src/i18n/locales/es/base2.js';
import { base2 as frBase2 } from '../src/i18n/locales/fr/base2.js';
import { base2 as jaBase2 } from '../src/i18n/locales/ja/base2.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';
import { planetView } from './fixtures.js';
import { commitWhole } from './wholeFleet.js';

const mockApi = vi.hoisted(() => ({ launch: vi.fn(), v2Base: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => mockApi }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => () => undefined, describe: (e: unknown) => String(e) }));
const { BaseLaunchSheet } = await import('../src/v2base/BaseLaunchSheet.js');

const T0 = Date.UTC(2026, 11, 4);
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

function labDoc(labLevel: number, over: Partial<BaseDoc> = {}): BaseDoc {
  const start = starterBase(T0);
  return settleDoc({
    ...start,
    ...over,
    econ: {
      ...start.econ,
      buildings: [
        ...start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 8 } : b)),
        ...(labLevel > 0 ? [{ id: 'cl', type: 'CAPSULE_LAB' as const, level: labLevel }] : []),
      ],
      resources: { ALLOY: 100_000, CRYSTAL: 100_000, DEUTERIUM: 500 },
      ...(over.econ ?? {}),
    },
  }, T0);
}

describe('capsule model, shop, and ArmySheet tab', () => {
  it('places CAPSULE_LAB in the ARMY shop tab with its own picture', () => {
    expect(SHOP_TABS.ARMY).toContain('CAPSULE_LAB');
    expect(itemArt('CAPSULE_LAB')).toBe('/assets/v2base/icons/model/CAPSULE_LAB.webp');
    expect(KIT_MODELS.CAPSULE_LAB[0]?.node).toBe('WEAPONS_WORKSHOP');
    expect(commandRequest({ kind: 'MAKE_CAPSULE', capsule: 'RAGE' })).toEqual({ method: 'POST', path: '/api/v2/capsules/make', body: { capsule: 'RAGE' } });
    expect(commandRequest({ kind: 'CANCEL_CAPSULE', index: 1 })).toEqual({ method: 'DELETE', path: '/api/v2/capsules/queue/1' });
    expect(commandRequest({ kind: 'FORMATION', formation: 'HOOK' })).toEqual({ method: 'POST', path: '/api/v2/army/formation', body: { formation: 'HOOK' } });
  });

  it('computes capsule rows, unlock levels, slot counts, and refusals (NO_LAB, LOCKED, NO_ROOM, NOT_ENOUGH)', () => {
    const noLab = armyView(labDoc(0), T0);
    expect(noLab.capsules.labLevel).toBe(0);
    expect(noLab.capsules.slots).toEqual({ used: 0, cap: 0, away: 0 });
    expect(noLab.capsules.rows.every((r) => r.refusal === 'NO_LAB')).toBe(true);

    const lv2 = armyView(labDoc(2, {
      capsules: { RAGE: 1 },
      capsuleQueue: [{ capsule: 'MEND', paid: 4_000, seconds: 300, readyAt: T0 + 300_000 }],
    }), T0);
    expect(lv2.capsules.slots).toEqual({ used: 2, cap: 3, away: 0 });
    expect(lv2.capsules.rows.map((r) => [r.capsule, r.locked, r.refusal, r.ready])).toEqual([
      ['RAGE', null, null, 1],
      ['MEND', null, null, 0],
      ['PLASMA', null, null, 0],
      ['BLIGHT', 3, 'LOCKED', 0],
      ['SMOKE', null, null, 0],
    ]);   // the free FIELD_MEND is never made, and BREAKER stays hidden while walls are off

    // A player who already holds a retired/hidden BREAKER keeps seeing it in stock, though new crafting stays locked.
    const legacy = armyView(labDoc(4, { capsules: { BREAKER: 1 } }), T0);
    expect(legacy.capsules.rows.find((r) => r.capsule === 'BREAKER')).toMatchObject({ ready: 1, refusal: 'LOCKED' });

    const full = armyView(labDoc(1, { capsules: { RAGE: 2 } }), T0);
    expect(full.capsules.slots).toEqual({ used: 2, cap: 2, away: 0 });
    expect(full.capsules.rows[0]!.refusal).toBe('NO_ROOM');

    // Out with the fleet they keep their place (owner 2026-12-22, D6-1), and the lab's bar says how many are out.
    const out = armyView(labDoc(1, { capsulesAway: { RAGE: 1, MEND: 1 } }), T0);
    expect(out.capsules.slots).toEqual({ used: 2, cap: 2, away: 2 });
    expect(out.capsules.rows[0]!.refusal).toBe('NO_ROOM');
    // Siege Master's slot counts in the bar as it does in the rule.
    expect(armyView(labDoc(1, { tree: { SIEGE_MASTER: 1 } }), T0).capsules.slots.cap).toBe(3);

    const broke = armyView(labDoc(1, { econ: { ...starterBase(T0).econ, buildings: [{ id: 'cc', type: 'COMMAND_CENTER', level: 4 }, { id: 'cl', type: 'CAPSULE_LAB', level: 1 }], resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } }), T0);
    expect(broke.capsules.rows[0]!.refusal).toBe('NOT_ENOUGH');
  });

  it('says how many capsules are out with the fleet, under the places they keep (D6-1)', () => {
    const open = (doc: BaseDoc) => render(<ArmySheet view={armyView(doc, T0)} onOpenTree={() => undefined} onBuild={() => undefined} now={T0} tab="CAPSULES" held={{ alloy: 100_000, crystal: 100_000, deuterium: 500, gem: 0 }} onTab={() => undefined} onCommand={() => undefined} onClose={() => undefined} />);
    open(labDoc(1, { capsulesAway: { RAGE: 2 } }));
    expect(screen.getByText('2 capsules are out with the fleet and keep their slots')).toBeInTheDocument();
    cleanup();
    open(labDoc(1, { capsules: { RAGE: 2 } }));
    expect(screen.queryByText(/out with the fleet/)).toBeNull();
  });

  it('renders the 4th CAPSULES tab on ArmySheet with slots bar, queue cancel and make command', () => {
    const onCommand = vi.fn<(cmd: BaseCommand) => void>();
    const doc = labDoc(2, {
      capsules: { RAGE: 1 },
      capsuleQueue: [{ capsule: 'MEND', paid: 4_000, seconds: 300, readyAt: T0 + 300_000 }],
    });
    render(
      <ArmySheet view={armyView(doc, T0)} onOpenTree={() => undefined} onBuild={() => undefined} now={T0} tab="CAPSULES"
        held={{ alloy: 100_000, crystal: 100_000, deuterium: 500, gem: 0 }}
        onTab={() => undefined} onCommand={onCommand} onClose={() => undefined} />,
    );
    expect(screen.getByText(/2\/3/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Plasma Strike/ }));
    expect(onCommand).toHaveBeenCalledWith({ kind: 'MAKE_CAPSULE', capsule: 'PLASMA' });
  });
});

describe('BaseLaunchSheet: at most three different capsules go to a battle (owner 2026-12-22)', () => {
  const open = (capsules: BaseDoc['capsules']) => {
    const lab = labDoc(4, { capsules });
    const doc = { ...lab, econ: { ...lab.econ, buildings: [...lab.econ.buildings, { id: 'pad', type: 'LAUNCH_PAD' as const, level: 1 }] } };
    const baseView = { km: 8, trophies: 100, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'p1', version: 1, serverNow: T0, doc };
    mockApi.v2Base.mockResolvedValue(baseView);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(keys.v2Base, baseView);
    render(
      <QueryClientProvider client={qc}>
        <BaseLaunchSheet planet={planetView({ fleet: { SWARM: 3 }, fleetCombatReady: { SWARM: 3 } }, { deuterium: 500 })}
          target={{ id: 'p2', position: { x: 100, y: 0, z: 0 } }} title="Target" onLaunched={() => undefined} onClose={() => undefined} />
      </QueryClientProvider>,
    );
  };
  const row = (c: string) => document.querySelector<HTMLElement>(`.gk-skillpick[data-capsule="${c}"]`)!;
  const count = (c: string) => row(c).querySelector('input')!.value;
  const press = (c: string, name: RegExp) => { fireEvent.click(within(row(c)).getByRole('button', { name })); };

  it('the fourth kind waits until one of the three is put back; more of a kind already going still go', () => {
    vi.useFakeTimers({ now: T0 });
    open({ RAGE: 2, MEND: 1, PLASMA: 1, SMOKE: 1 });
    const rule = screen.getByText(enBase2.launch.capsuleKinds.replace('{{max}}', '3'));
    expect(rule).toBeInTheDocument();
    for (const c of ['RAGE', 'MEND', 'PLASMA']) press(c, /more/i);
    expect(screen.getByText('3/3')).toBeInTheDocument();
    expect(row('SMOKE')).toHaveAttribute('data-full');
    press('SMOKE', /more/i);
    fireEvent.change(row('SMOKE').querySelector('input')!, { target: { value: '1' } });
    fireEvent.blur(row('SMOKE').querySelector('input')!);
    expect(count('SMOKE')).toBe('0');
    press('RAGE', /more/i);
    expect(count('RAGE')).toBe('2');
    press('MEND', /fewer/i);
    expect(screen.getByText('2/3')).toBeInTheDocument();
    press('SMOKE', /more/i);
    expect(count('SMOKE')).toBe('1');
  });

  it('says nothing of the rule while no more than three kinds are ready', () => {
    vi.useFakeTimers({ now: T0 });
    open({ RAGE: 2, MEND: 1, PLASMA: 1 });
    expect(screen.queryByText(enBase2.launch.capsuleKinds.replace('{{max}}', '3'))).toBeNull();
    expect(screen.queryByText('0/3')).toBeNull();
  });
});

describe('BaseLaunchSheet includes capsules', () => {
  it('shows ready capsules with steppers below ships and sends chosen capsules in launch', async () => {
    vi.useFakeTimers();
    mockApi.launch.mockReset();
    mockApi.launch.mockResolvedValue({
      missionId: 'm1', arriveAt: new Date(T0 + 60_000).toISOString(), exposureMinutes: 2,
      homeDefenceAfter: 0, pending: [], planet: planetView(),
    });
    const lab = labDoc(2, { capsules: { RAGE: 2, MEND: 1 } });
    // A raid leaves only from a base with a Launch Pad (owner 2026-12-04, L10).
    const doc = { ...lab, econ: { ...lab.econ, buildings: [...lab.econ.buildings, { id: 'pad', type: 'LAUNCH_PAD' as const, level: 1 }] } };
    const baseView = {
      km: 8, trophies: 100, shieldUntil: null, guardUntil: null, empUntil: null,
      planetId: 'p1', version: 1, serverNow: T0, doc,
    };
    mockApi.v2Base.mockResolvedValue(baseView);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(keys.v2Base, baseView);
    const planet = planetView({ fleet: { SWARM: 3 }, fleetCombatReady: { SWARM: 3 } }, { deuterium: 500 });

    render(
      <QueryClientProvider client={qc}>
        <BaseLaunchSheet planet={planet} target={{ id: 'p2', position: { x: 100, y: 0, z: 0 } }} title="Target"
          onLaunched={() => undefined} onClose={() => undefined} />
      </QueryClientProvider>,
    );

    // Owner 2026-12-18: no orbit line in the footer; each ship card says what it hits and holds; a capsule reads as a power.
    expect(document.querySelector('.gk-launch__price')).toBeNull();
    expect([...document.querySelector('[data-unit-stats]')!.querySelectorAll('[data-stat]')].map((e) => e.getAttribute('data-stat'))).toEqual(['attack', 'hull', 'speed', 'fuel']);
    // Each figure says its name on the card, the rocket's hold is written, and fuel and time stand once (owner 2026-12-22, D10-5).
    expect([...document.querySelector('[data-unit-stats]')!.querySelectorAll('.gk-unit__statname')].map((e) => e.textContent)).toEqual(['damage', 'HP', 'speed', 'fuel']);
    expect(document.querySelector('[data-rocket-hold]')).toHaveTextContent('Rocket holds1K1K20');
    expect(document.querySelector('[data-pace-comparison]')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: '50%' }));
    expect(document.querySelector('[data-pace-comparison]')).not.toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Full' }));
    const rage = document.querySelector('.gk-skillpick[data-capsule="RAGE"]')!;
    expect(rage).not.toBeNull();
    expect(rage.querySelector('.gk-skill__orb')).not.toBeNull();
    expect(within(rage as HTMLElement).getByText(enBase2.capsules.items.RAGE.effect)).toBeInTheDocument();
    expect(document.querySelector('.gk-unit [data-capsule]')).toBeNull();

    const rageInput = screen.getByLabelText(/Rage/i, { selector: 'input' });
    fireEvent.change(rageInput, { target: { value: '1' } });
    expect(rageInput).toHaveValue('1');

    const sendBtn = screen.getByRole('button', { name: /Send 3 ships/i });
    fireEvent.pointerDown(sendBtn, { button: 0 });
    await act(async () => {
      vi.advanceTimersByTime(1100);
      await Promise.resolve();
    });
    expect(mockApi.launch).toHaveBeenCalledTimes(1);
    const call = mockApi.launch.mock.calls[0];
    expect(call).toContainEqual({ RAGE: 1 });
  });
});

describe('BattleHud, liveRaid and replay with capsules', () => {
  it('refuses a capsule before the attack and at the base while the fields fight, allows it there from the siege on, as many as were brought', () => {
    const layout = sampleKm5Base();
    const s = scoutSession({
      raidId: 'r1', layout, fleet: sampleShips('SHIELD', 2, 2),
      capsules: { RAGE: 1, PLASMA: 1 },
    });
    expect(capsuleTrayOf(s)).toEqual([{ capsule: 'RAGE', left: 1 }, { capsule: 'PLASMA', left: 1 }]);

    selectCapsule(s, 'RAGE');
    expect(throwAt(s, 20, 20)).toEqual({ ok: false, code: 'NOT_COMMITTED' });
    expect(refusalKey('NOT_COMMITTED')).toBe('NOT_COMMITTED');

    commitWhole(s);
    beginBattle(s, { seed: 7, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SWARM', 1, 1) }], formation: 'STANDARD' });
    selectCapsule(s, 'RAGE');
    expect(throwAt(s, 20, 20)).toEqual({ ok: false, code: 'FIELD_FIRST' });
    expect(refusalKey('FIELD_FIRST')).toBe('FIELD_FIRST');
    expect(capsuleTrayOf(s)).toEqual([{ capsule: 'RAGE', left: 1 }, { capsule: 'PLASMA', left: 1 }]);
    expect(s.selectedCapsule, 'still in hand for the field').toBe('RAGE');
    while (s.battle!.phase === 'FIELD' && !s.battle!.finished) advanceLive(s, 1000 / 30);
    expect(s.battle!.phase).toBe('SIEGE');
    expect(throwAt(s, 20, 20)).toMatchObject({ ok: true });
    expect(capsuleTrayOf(s)).toEqual([{ capsule: 'RAGE', left: 0 }, { capsule: 'PLASMA', left: 1 }]);
    selectCapsule(s, 'RAGE');
    expect(throwAt(s, 20, 20)).toEqual({ ok: false, code: 'NO_CAPSULE_LEFT' });
  });

  it('a Shield Breaker thrown on the field is refused with its own words, and stays in hand and in the tray (audit 2026-12-24, P4)', () => {
    const layout = sampleKm5Base();
    const s = scoutSession({ raidId: 'r1', layout, fleet: sampleShips('SHIELD', 2, 2), capsules: { BREAKER: 1 } });
    commitWhole(s);
    beginBattle(s, { seed: 7, layout, garrisons: [{ buildingId: 'fh1', ships: sampleShips('SWARM', 1, 1) }], formation: 'STANDARD' });
    const field = fieldToWorld(s.side, MEYDAN.width / 2, MEYDAN.depth / 2);
    for (const at of [field, { x: 20, y: 20 }]) {
      selectCapsule(s, 'BREAKER');
      expect(throwAt(s, at.x, at.y)).toEqual({ ok: false, code: 'SIEGE_ONLY' });
    }
    expect(refusalKey('SIEGE_ONLY')).toBe('SIEGE_ONLY');
    expect(capsuleTrayOf(s)).toEqual([{ capsule: 'BREAKER', left: 1 }]);
    expect(s.selectedCapsule).toBe('BREAKER');
    while (s.battle!.phase === 'FIELD' && !s.battle!.finished) advanceLive(s, 1000 / 30);
    expect(throwAt(s, 20, 20)).toMatchObject({ ok: true });
    expect(capsuleTrayOf(s)).toEqual([{ capsule: 'BREAKER', left: 0 }]);
  });

  it('renders capsules as round powers in their own row over the ship cards (owner 2026-12-18), and practice + replay carry capsules', () => {
    const onSelectCap = vi.fn();
    render(
      <BattleHud
        clock={null} score={null} haul={null} word={null} hint={null} out={null}
        tray={[{ ship: 'SWARM', left: 2, level: 1 }]} selected="SWARM" onSelect={() => undefined}
        capsules={[{ capsule: 'RAGE', left: 2 }, { capsule: 'MEND', left: 0 }]} selectedCapsule={null} onSelectCapsule={onSelectCap}
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(3);
    const rage = screen.getByRole('button', { name: new RegExp(`^${enBase2.capsules.items.RAGE.name}`) });
    const mend = screen.getByRole('button', { name: new RegExp(`^${enBase2.capsules.items.MEND.name}`) });
    expect(rage).toHaveClass('gk-skill');
    const bar = rage.closest('.gk-skillbar')!;
    const band = document.querySelector('.gk-deckband')!;
    expect(bar).not.toBeNull();
    expect(band.contains(rage)).toBe(false);
    expect(bar.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector('.gk-deckband__divider')).toBeNull();
    expect(within(rage).getByText('×2')).toBeInTheDocument();
    expect(mend).toHaveAttribute('data-spent', 'true');
    fireEvent.click(rage);
    expect(onSelectCap).toHaveBeenCalledWith('RAGE');

    // Practice session includes capsules
    expect(capsuleTrayOf(practiceSession()).length).toBeGreaterThan(0);

    // Replay session accepts mixed ship + capsule commands
    const rep = replaySession({
      raidId: 'r2', seed: 7, layout: sampleKm5Base(), garrisons: sampleKm5Garrisons(), formation: 'STANDARD',
      fleet: sampleShips('SHIELD', 2, 1), capsules: { RAGE: 1 },
      commands: [{ tick: 0, side: 'S', places: formationPlaces(sampleShips('SHIELD', 2, 1), 'STANDARD', 'ATTACK') }, { tick: 10, capsule: 'RAGE', x: 20, y: 20 }],
    });
    expect(rep.battle?.capsules).toHaveLength(1);

    // Wire schemas parse capsules
    expect(baseDocSchema.safeParse(labDoc(1, { capsules: { RAGE: 1 } })).success).toBe(true);
    expect(raidViewSchema.safeParse({
      id: 'r1', role: 'ATTACKER', status: 'RESOLVED', missionId: 'm1', planetId: 'p1', opponent: 'X',
      arrivesAt: '2026-12-04T00:00:00Z', orbitExpiresAt: '2026-12-04T00:10:00Z', busy: false, aborted: null,
      capsules: { RAGE: 2 }, result: { capsulesUsed: { RAGE: 1 } },
    }).success).toBe(true);
    expect(replaySchema.safeParse({
      engineVersion: 'v3.0', replayable: true, status: 'RESOLVED', result: null, formation: 'HOOK',
      capsules: { RAGE: 1 }, commands: [{ tick: 0, side: 'N', places: [{ x: 1, y: 25 }] }, { tick: 10, capsule: 'RAGE', x: 20, y: 20 }],
    }).success).toBe(true);
  });
});

describe('locales for battle capsules (all 6 languages)', () => {
  it('matches exact Turkish copy from G7 and defines all keys in all six locales', () => {
    expect(trBase2.items.CAPSULE_LAB).toBe('Kapsül Laboratuvarı');
    expect(trBase2.army.tabs.CAPSULES).toBe('Kapsül');
    expect(trBase2.capsules.slots).toBe('Kapsül yeri');
    expect(trBase2.refuse.NOT_COMMITTED).toBe('Önce saldırıyı başlat.');
    // Faz 5 (owner 2026-12-16): the old five a little stronger, SMOKE and the free FIELD_MEND.
    expect(trBase2.capsules.items.RAGE).toEqual({ name: 'Öfke', effect: 'Gemilere +%35 hasar, +%25 hız (8 sn)' });
    expect(trBase2.capsules.items.MEND).toEqual({ name: 'Onarım Alanı', effect: 'Gemileri saniyede %5 onarır (8 sn)' });
    expect(trBase2.capsules.items.PLASMA).toEqual({ name: 'Plazma Çarpması', effect: '3 yıldırım: her biri bina ve savunan gemilerin canının %12’si' });
    expect(trBase2.capsules.items.BLIGHT).toEqual({ name: 'Bozucu Bulut', effect: 'Savunan gemileri eritir, topları yavaşlatır (10 sn)' });
    expect(trBase2.capsules.items.BREAKER).toEqual({ name: 'Kalkan Kırıcı', effect: 'Surlara %40, binalara %10 hasar', effectNoWalls: 'Binalara %10 hasar' });
    expect(trBase2.capsules.items.SMOKE).toEqual({ name: 'Duman', effect: 'Savunma bulutun kenarından öteye ateş edemez (8 sn)' });
    expect(trBase2.capsules.items.FIELD_MEND).toEqual({ name: 'Saha Onarımı', effect: 'Her akında 1 tane ücretsiz: gemileri saniyede %{{rate}} onarır (6 sn)' });

    for (const loc of [enBase2, trBase2, deBase2, esBase2, frBase2, jaBase2]) {
      expect(loc.items.CAPSULE_LAB).toBeTruthy();
      expect(loc.army.tabs.CAPSULES).toBeTruthy();
      expect(loc.refuse.NOT_COMMITTED).toBeTruthy();
      expect(loc.refuse.NO_CAPSULE_LEFT).toBeTruthy();
      expect(loc.capsules.slots).toBeTruthy();
      for (const id of CAPSULE_TYPES) {
        expect(loc.capsules.items[id].name).toBeTruthy();
        expect(loc.capsules.items[id].effect).toBeTruthy();
      }
    }
  });

  it('the free capsule\'s line says the player\'s own rate, in every language (owner 2026-12-24)', () => {
    for (const code of LANGUAGES) {
      const says = (capsule: CapsuleType, level: number) => capsuleEffect(i18n.getFixedT(code), capsule, { FIELD_REPAIR: level });
      [2, 3, 4, 5].forEach((rate, level) => { expect(says('FIELD_MEND', level), code).toMatch(new RegExp(`(%${String(rate)}|${String(rate)}\\s?%)`)); });
      expect(says('MEND', 3), code).toBe(says('MEND', 0));
      for (const id of CAPSULE_TYPES) expect(says(id, 3), `${code} ${id}`).not.toContain('{{');
    }
  });
});
