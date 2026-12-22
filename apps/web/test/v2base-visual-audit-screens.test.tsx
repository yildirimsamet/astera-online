import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import type { RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { nowTone, type NowEntry } from '../src/lib/nowLine.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { ArmySheet, type ArmyTab } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';
import { machinesOf } from '../src/v2base/machines.js';
import { RaidSheet } from '../src/v2base/RaidSheet.js';
import { ResourceSheet } from '../src/v2base/ResourceSheet.js';
import { ScoutDoor } from '../src/v2base/ScoutScreen.js';
import { treeView } from '../src/v2base/treeModel.js';
import { NowLine } from '../src/v2/hud/NowLine.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * THE VISUAL AUDIT OF 2026-12-22, the findings a screen can prove (docs/v2-gorsel-tasarim-denetimi-2026-12-22.md).
 * Each test carries its finding's number.
 */
const T0 = Date.UTC(2026, 11, 22, 12);
const iso = (ms: number) => new Date(ms).toISOString();

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en');
});

const army = (): BaseDoc => {
  const doc = starterBase(T0);
  return settleDoc({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'sy', type: 'SHIPYARD', level: 1 }, { id: 'fh', type: 'FLEET_HANGAR', level: 1 }, { id: 'ry', type: 'REPAIR_YARD', level: 1 }, { id: 'mw', type: 'MODULE_WORKSHOP', level: 3 }] },
    army: [{ ship: 'SWARM' as const, level: 1, hpLost: 0 }] }, T0);
};
const openArmy = (tab: ArmyTab) => render(
  <ArmySheet view={armyView(army(), T0)} tree={treeView(army(), T0)} onOpenTree={vi.fn()} now={T0} tab={tab} held={{ alloy: 0, crystal: 0, deuterium: 0, gem: 0 }} onTab={vi.fn()} onCommand={vi.fn()} onClose={vi.fn()} />,
);

const raid = (over: Partial<RaidView> = {}): RaidView => ({ id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p1', opponent: 'Thistle-263',
  arrivesAt: iso(T0), orbitExpiresAt: iso(T0 + 300_000), busy: false, aborted: null, result: null, ...over });
const wired = (children: ReactNode, api = new Api({ fetch: vi.fn(() => new Promise<Response>(() => undefined)) })) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ApiProvider api={api}><ToastProvider>{children}</ToastProvider></ApiProvider></QueryClientProvider>
);

describe('G-04: the Army\'s tabs never move under the thumb', () => {
  it.each<ArmyTab>(['SHIPYARD', 'LAB', 'REPAIR', 'CAPSULES', 'WORKSHOP'])('%s stands at the room\'s full height', (tab) => {
    const { container } = openArmy(tab);
    expect(container.querySelector('[data-sheet-panel]')).toHaveClass('h-full');
  });
});

describe('G-06: the card trains, the socket fits a part', () => {
  it('an empty socket wears the part mark, never the plus that reads as "one more"', () => {
    const { container } = openArmy('SHIPYARD');
    const socket = container.querySelector('.gk-parts__slot[data-kind="empty"]')!;
    expect(socket).not.toBeNull();
    expect(socket).toHaveAttribute('data-mark', 'part');
  });

  it('an empty queue says what to tap even while ships stand at home', () => {
    openArmy('SHIPYARD');
    expect(within(screen.getByRole('list', { name: i18n.t('base2.army.queueLabel') })).getByText(i18n.t('base2.army.emptyQueue'))).toBeInTheDocument();
  });
});

describe('G-07: what waits in the collectors can be collected', () => {
  const doc = (stock: number): BaseDoc => {
    const start = withStarterCollectors(starterBase(T0));
    return { ...start, econ: { ...start.econ, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, buildings: start.econ.buildings.map((b) => (b.type === 'ALLOY_REFINERY' ? { ...b, stockUnits: stock * 3_600_000 } : b)) } };
  };
  const sheet = (stock: number, onCollect = vi.fn()) => {
    const d = doc(stock);
    render(wired(<ResourceSheet resource="ALLOY" doc={d} now={T0} machines={machinesOf(d, T0)} onCollect={onCollect} onClose={vi.fn()} />));
    return onCollect;
  };

  it('a little ore, too little for a bubble over the collector, still opens the key here', () => {
    const onCollect = sheet(3);
    const key = screen.getByRole('button', { name: i18n.t('base2.resource.collectAll') });
    expect(key).toBeEnabled();
    fireEvent.click(key);
    expect(onCollect).toHaveBeenCalledWith([expect.any(String)]);
  });

  it('with nothing waiting the key says so', () => {
    sheet(0);
    expect(screen.getByRole('button', { name: i18n.t('base2.resource.nothing') })).toBeDisabled();
  });
});

describe('G-05: a shut door keeps its own name', () => {
  it('"Look over the base" stays the label, why it is shut stands under it', () => {
    render(<ScoutDoor report={undefined} now={T0} onOpen={vi.fn()} />);
    const door = screen.getByRole('button');
    expect(door).toBeDisabled();
    expect(door).toHaveTextContent(i18n.t('base2.scout.open'));
    expect(door.querySelector('.gk-btn__detail')).toHaveTextContent(i18n.t('base2.scout.needProbe'));
  });
});

describe('G-08: the fleet in orbit is a call, and turning it back is a hold', () => {
  it('the orders sheet turns the fleet back only on a hold, quieter than the attack', async () => {
    const api = new Api({ fetch: vi.fn(() => new Promise<Response>(() => undefined)) });
    const abort = vi.spyOn(api, 'v2AbortRaid').mockImplementation(() => new Promise(() => undefined));
    render(wired(<RaidSheet raid={raid()} now={T0} onRefused={vi.fn()} onAttack={vi.fn()} onClose={vi.fn()} />, api));
    const back = screen.getByRole('button', { name: new RegExp(i18n.t('base2.raid.abort')) });
    expect(back).toHaveAttribute('data-hold');
    expect(back).toHaveClass('gk-btn--steel');
    fireEvent.pointerDown(back);
    fireEvent.pointerUp(back);
    fireEvent.click(back);
    expect(abort).not.toHaveBeenCalled();
    fireEvent.pointerDown(back);
    await waitFor(() => { expect(abort).toHaveBeenCalledWith('r1'); }, { timeout: 2_000 });
  });

  const entry = (over: Partial<RaidView> = {}, phase: 'ORBIT' | 'FIGHTING' = 'ORBIT', waiting = false): NowEntry =>
    ({ tier: 2, kind: 'raid', at: T0 + 270_000, raid: { view: raid(over), phase, waiting } });

  it('is amber while the attack waits for an order, and only then', () => {
    expect(nowTone(entry())).toBe('warn');
    expect(nowTone(entry({ busy: true }, 'ORBIT', true))).toBe('self');
    expect(nowTone(entry({ status: 'ACTIVE' }, 'FIGHTING'))).toBe('self');
    expect(nowTone(entry({ role: 'DEFENDER' }))).toBe('hostile');
  });

  it('carries the attack beside the line, a press of its own', () => {
    const onAct = vi.fn();
    const onOpen = vi.fn();
    render(<NowLine entries={[entry()]} now={T0} open={false} onOpen={onOpen} onClose={vi.fn()} call={{ label: i18n.t('base2.live.attack'), onPress: onAct }} />);
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.live.attack') }));
    expect(onAct).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(i18n.t('now.label')) }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe('G-25: an English world\'s name is never raised by Turkish rules', () => {
  it('a neutral world\'s name on the orders sheet is marked English', async () => {
    await i18n.changeLanguage('tr');
    render(wired(<RaidSheet raid={raid({ neutral: true })} now={T0} onRefused={vi.fn()} onAttack={vi.fn()} onClose={vi.fn()} />));
    expect(screen.getByRole('heading', { name: 'Thistle-263' })).toHaveAttribute('lang', 'en');
  });

  it('a commander\'s name keeps the player\'s own rules', async () => {
    await i18n.changeLanguage('tr');
    render(wired(<RaidSheet raid={raid({ opponent: 'ali' })} now={T0} onRefused={vi.fn()} onAttack={vi.fn()} onClose={vi.fn()} />));
    expect(screen.getByRole('heading', { name: 'ali' })).not.toHaveAttribute('lang');
  });
});
