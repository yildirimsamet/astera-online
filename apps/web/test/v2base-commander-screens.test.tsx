import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commanderPromotionCost, starterBase, xpForNextCommanderLevel, type BaseDoc, type CommanderState } from '@astera/rules/base2d';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { outcomeOf } from '../src/v2base/outcome.js';
import { RaidEnd } from '../src/v2base/RaidEnd.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { planetView } from './fixtures.js';

/** THE COMMANDER SHIP ON THE SCREENS (phase 14D, owner 2026-12-29): its sheet, its place in the launch, its card at the end. */
const mockApi = { v2Base: vi.fn(), launchMission: vi.fn(), launch: vi.fn() };
vi.mock('../src/api/context.js', () => ({ useApi: () => mockApi }));
vi.mock('../src/v2base/CommanderFigure.js', () => ({ CommanderFigure: () => null, ShipOnRunway: () => null }));

const { BaseLaunchSheet } = await import('../src/v2base/BaseLaunchSheet.js');
const { CommanderSheet } = await import('../src/v2base/CommanderSheet.js');

const RICH = { ALLOY: 9e6, CRYSTAL: 9e6, DEUTERIUM: 9e4 };
beforeEach(async () => { await i18n.changeLanguage('en'); });
afterEach(cleanup);

function base(commander?: CommanderState, pad = true, away = false): BaseDoc {
  const doc = starterBase(Date.now());
  const buildings = doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 4 } : b));
  if (pad) buildings.push({ ...buildings[0]!, id: 'pad', type: 'COMMAND_PAD', level: 1 });
  if (!buildings.some((b) => b.type === 'LAUNCH_PAD')) buildings.push({ ...buildings[0]!, id: 'launch', type: 'LAUNCH_PAD', level: 4 });
  return { ...doc, econ: { ...doc.econ, buildings }, ...(commander ? { commander } : {}), ...(away ? { commanderAway: true } : {}) };
}

describe('the ship\'s sheet', () => {
  const open = (doc: BaseDoc, held = RICH) => {
    const onCommand = vi.fn(), onPad = vi.fn();
    render(<CommanderSheet doc={doc} held={held} onCommand={onCommand} onPad={onPad} onClose={() => undefined} />);
    return { onCommand, onPad };
  };

  it('chooses only after the player confirms that it is for good', () => {
    const { onCommand } = open(base());
    fireEvent.click(screen.getByRole('tab', { name: /Citadel/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose Citadel' }));
    expect(onCommand).not.toHaveBeenCalled();
    const asked = screen.getByText(/cannot change it later/).closest<HTMLElement>('[role="dialog"], [role="alertdialog"]')!;
    fireEvent.click(within(asked).getByRole('button', { name: 'Yes, choose it' }));
    expect(onCommand).toHaveBeenCalledWith({ kind: 'SELECT_COMMANDER', hull: 'HISAR' });
  });

  it('another ship is only read once one is chosen', () => {
    open(base({ hull: 'HISAR', level: 1, xp: 0 }));
    fireEvent.click(screen.getByRole('tab', { name: /Raider/ }));
    expect(screen.queryByRole('button', { name: /Choose/ })).toBeNull();
    expect(screen.getByText(/cannot be changed/)).toBeInTheDocument();
  });

  it('without a runway leads to building it', () => {
    const { onPad } = open(base(undefined, false));
    fireEvent.click(screen.getByRole('button', { name: 'Build the Command Runway' }));
    expect(onPad).toHaveBeenCalledTimes(1);
  });

  it('raises the ship when all is there, and says what is missing when not', () => {
    const need = xpForNextCommanderLevel(1);
    const { onCommand } = open(base({ hull: 'HISAR', level: 1, xp: need }));
    fireEvent.click(screen.getByRole('button', { name: /Raise to level 2/ }));
    expect(onCommand).toHaveBeenCalledWith({ kind: 'PROMOTE_COMMANDER' });
    cleanup();
    open(base({ hull: 'HISAR', level: 1, xp: need - 10 }));
    expect(screen.getAllByText('10 more XP needed').length).toBeGreaterThan(0);
  });

  it('names the resource that is missing, not only that one is', () => {
    const cost = commanderPromotionCost(2);
    open(base({ hull: 'HISAR', level: 1, xp: xpForNextCommanderLevel(1) }), { ...RICH, CRYSTAL: cost.CRYSTAL - 700 });
    expect(screen.getAllByText('Missing 700 crystal').length).toBeGreaterThan(0);
  });

  it('has all its words in every language', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      open(base({ hull: 'KILAVUZ', level: 1, xp: 5 }));
      expect(document.body.textContent).not.toMatch(/base2\.|\{\{/);
      cleanup();
    }
  });
});

describe('the launch', () => {
  const open = (doc: BaseDoc, ships: Record<string, number>) => {
    const view = { km: 4, trophies: 0, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'p1', version: 1, serverNow: Date.now(), doc };
    mockApi.v2Base.mockResolvedValue(view);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    qc.setQueryData(keys.v2Base, view);
    render(<QueryClientProvider client={qc}><ToastProvider>
      <BaseLaunchSheet planet={planetView({ fleet: ships, fleetCombatReady: ships }, { deuterium: 500 })} neutral
        target={{ id: 'p2', position: { x: 100, y: 0, z: 0 } }} title="Target" onLaunched={() => undefined} onClose={() => undefined} />
    </ToastProvider></QueryClientProvider>);
    return [...document.querySelectorAll<HTMLElement>('.gk-unitgrid > *')];
  };
  const mine: CommanderState = { hull: 'AKINCI', level: 2, xp: 0 };
  const send = (count: number) => i18n.t('base2.launch.send', { count });

  it('stands first and is counted with the fleet', () => {
    const cards = open(base(mine), { SWARM: 3 });
    expect(cards[0]!.textContent).toContain('Raider');
    expect(document.body.textContent).toContain(send(4));
  });

  it('stays home alone: closed, with the reason', () => {
    const cards = open(base(mine), { SWARM: 1 });
    const minus = cards[1]!.querySelector('.gk-unit__minus')!;
    fireEvent.pointerDown(minus);
    fireEvent.pointerUp(minus);
    fireEvent.click(minus);
    expect(cards[0]!.textContent).toContain('It cannot go alone');
    expect(document.body.textContent).not.toContain(send(1));
  });

  it('is closed while it is on another raid', () => {
    const cards = open(base(mine, true, true), { SWARM: 3 });
    expect(cards[0]!.textContent).toContain('on another raid');
    expect(document.body.textContent).toContain(send(3));
  });

  it('is not there before one is chosen', () => {
    expect(open(base(), { SWARM: 3 })[0]!.textContent).not.toContain('Raider');
  });
});

describe('the end of the battle', () => {
  const outcome = (loot: number) => outcomeOf({ stars: 2, percent: 70, loot: { ALLOY: loot, CRYSTAL: 0, DEUTERIUM: 0 }, trophies: 10 });
  const fleet = [{ ship: 'SWARM' as const, used: 3, lost: 1 }];
  const hero = { hull: 'AKINCI' as const, level: 2, hurt: true, gained: 1250, xp: { now: 200, need: 200 }, promotable: true };

  it('shows how the ship came back, its XP and a promotion to be had', () => {
    render(<RaidEnd outcome={outcome(500)} commander={hero} fleet={[]} onDone={() => undefined} />);
    for (const word of ['Raider', 'Came home damaged', '+1,250 XP', 'Promotion ready']) expect(screen.getByText(word)).toBeInTheDocument();
  });

  it('says it is on its way until it lands', () => {
    const { rerender } = render(<RaidEnd outcome={outcome(500)} commander={hero} fleet={fleet} homeMs={60_000} onDone={() => undefined} />);
    expect(screen.getByText('Coming home damaged')).toBeInTheDocument();
    rerender(<RaidEnd outcome={outcome(500)} commander={{ ...hero, hurt: false }} fleet={fleet} homeMs={60_000} onDone={() => undefined} />);
    expect(screen.getByText('Coming home intact')).toBeInTheDocument();
    rerender(<RaidEnd outcome={outcome(500)} commander={hero} fleet={fleet} homeMs={0} onDone={() => undefined} />);
    expect(screen.getByText('Came home damaged')).toBeInTheDocument();
  });

  it('with the whole fleet lost, the time told is the Commander Ship\'s, not a rocket\'s', () => {
    render(<RaidEnd outcome={outcome(0)} commander={hero} fleet={[{ ship: 'SWARM', used: 1, lost: 1 }]} homeMs={60_000} onDone={() => undefined} />);
    expect(screen.getByText(/^Your Commander Ship lands in/)).toBeInTheDocument();
  });

  it('a fleet that comes home with nothing is not said to bring loot', () => {
    render(<RaidEnd outcome={outcome(0)} fleet={fleet} homeMs={60_000} onDone={() => undefined} />);
    expect(screen.getByText(/^Fleet lands in/)).toBeInTheDocument();
  });
});
