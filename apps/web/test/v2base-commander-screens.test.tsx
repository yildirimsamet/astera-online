import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commanderPromotionCost, starterBase, xpForNextCommanderLevel, type BaseDoc, type CommanderState } from '@astera/rules/base2d';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { ABILITY_ART, COMMANDER_PORTRAIT } from '../src/v2base/commanderRunway.js';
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
const { CommanderWon } = await import('../src/v2base/CommanderWon.js');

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

  it('the chosen ship lands on the stage, says its name and its ability, and one press leads to the runway (owner 2026-12-30)', () => {
    vi.useFakeTimers();
    try {
      const onCommand = vi.fn(), onChosen = vi.fn();
      const sheet = (doc: BaseDoc) => <CommanderSheet doc={doc} held={RICH} onCommand={onCommand} onClose={() => undefined} onChosen={onChosen} />;
      const { rerender } = render(sheet(base()));
      fireEvent.click(screen.getByRole('tab', { name: /Citadel/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Choose Citadel' }));
      fireEvent.click(screen.getByRole('button', { name: 'Yes, choose it' }));
      // Refused, or not answered yet: nothing is celebrated.
      expect(screen.queryByRole('dialog', { name: 'Your Commander Ship' })).toBeNull();
      rerender(sheet(base({ hull: 'HISAR', level: 1, xp: 0 })));
      const moment = screen.getByRole('dialog', { name: 'Your Commander Ship' });
      expect(moment.querySelector('[data-phase]')).toHaveAttribute('data-phase', 'coming');
      for (const ms of [2_100, 300]) act(() => { vi.advanceTimersByTime(ms); });
      expect(moment.querySelector('[data-phase]')).toHaveAttribute('data-phase', 'told');
      expect(within(moment).getByText('Citadel')).toBeTruthy();
      expect(within(moment).getByText(i18n.t('base2.commander.hulls.HISAR.ability.name'))).toBeTruthy();
      expect(within(moment).getByText(i18n.t('base2.commander.hulls.HISAR.ability.text'))).toBeTruthy();
      expect(within(moment).getAllByRole('button')).toHaveLength(1);
      fireEvent.click(within(moment).getByRole('button', { name: 'Back to base' }));
      expect(onChosen).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('a press on the stage skips the landing; a sheet opened on a ship already chosen shows none', () => {
    const own: CommanderState = { hull: 'AKINCI', level: 1, xp: 0 };
    const { rerender } = render(<CommanderSheet doc={base(own)} held={RICH} onCommand={() => undefined} onClose={() => undefined} />);
    expect(screen.queryByRole('dialog', { name: 'Your Commander Ship' })).toBeNull();
    rerender(<CommanderWon hull="AKINCI" onDone={() => undefined} />);
    const stage = screen.getByRole('dialog', { name: 'Your Commander Ship' }).querySelector('[data-phase]')!;
    fireEvent.click(stage);
    expect(stage).toHaveAttribute('data-phase', 'told');
  });

  it('says what the moment says in every language', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      for (const key of ['pick', 'won.title', 'won.home']) expect(i18n.exists(`base2.commander.${key}`, { lng: language, fallbackLng: [] }), `${language} ${key}`).toBe(true);
    }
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

  /** The bar's figure as it is written ("1,350"). */
  const health = (): string => document.querySelector('.gk-statbar[data-hue="hp"] .gk-statbar__value')!.textContent;
  const rising = (level: number) => {
    const doc = (l: number) => base({ hull: 'HISAR', level: l, xp: xpForNextCommanderLevel(1) });
    const sheet = (l: number) => <CommanderSheet doc={doc(l)} held={RICH} onCommand={() => undefined} onClose={() => undefined} />;
    const { rerender } = render(sheet(1));
    const before = health();
    fireEvent.click(screen.getByRole('button', { name: /Raise to level 2/ }));
    const stage = () => document.querySelector<HTMLElement>('[data-rise]');
    // Not answered yet, or refused: nothing is celebrated.
    expect(stage()).toBeNull();
    rerender(sheet(level));
    return { before, stage, rerender: (l: number) => { rerender(sheet(l)); } };
  };

  it('a level gained strikes the new number onto the stage, then the figures roll from the old to the new (design audit A1)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    try {
      const { before, stage } = rising(2);
      expect(stage()).toHaveAttribute('data-rise', 'strike');
      expect(health()).toBe(before);
      act(() => { vi.advanceTimersByTime(650); });
      expect(stage()).toHaveAttribute('data-rise', 'count');
      act(() => { vi.advanceTimersByTime(400); });
      const midway = health();
      expect(Number(midway.replace(/\D/g, ''))).toBeGreaterThan(Number(before.replace(/\D/g, '')));
      for (const ms of [1_000, 600]) act(() => { vi.advanceTimersByTime(ms); });
      expect(stage()).toBeNull();
      expect(Number(health().replace(/\D/g, ''))).toBeGreaterThan(Number(midway.replace(/\D/g, '')));
    } finally { vi.useRealTimers(); }
  });

  it('a press on the stage ends the moment, and a refused level has none', () => {
    const { before, stage } = rising(2);
    fireEvent.click(stage()!);
    expect(stage()).toBeNull();
    expect(health()).not.toBe(before);
    cleanup();
    const refused = rising(1);
    refused.rerender(1);
    expect(refused.stage()).toBeNull();
    expect(health()).toBe(refused.before);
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

  const card = () => document.querySelector<HTMLElement>('[data-commander-goes]');

  /** Design audit 2026-12-30 (B9): it was one of the ship cards; it has its own, over them. */
  it('has its own card over the ships: picture, name, level and ability; the ships keep theirs', () => {
    const cards = open(base(mine), { SWARM: 3 });
    expect(cards).toHaveLength(1);
    expect(card()!.compareDocumentPosition(cards[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const word of ['Raider', 'Level 2', 'Blitz Salvo']) expect(within(card()!).getByText(word)).toBeInTheDocument();
    expect([...card()!.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual(expect.arrayContaining([COMMANDER_PORTRAIT.AKINCI, ABILITY_ART.AKINCI]));
  });

  it('is taken along unless the player leaves it, and is counted with the fleet', () => {
    open(base(mine), { SWARM: 3 });
    const take = within(card()!).getByRole('switch', { name: /Take it on the raid/ });
    expect(take).toBeChecked();
    expect(take.textContent).toContain('Burns no fuel');
    expect(document.body.textContent).toContain(send(4));
    fireEvent.click(take);
    expect(take).not.toBeChecked();
    expect(take.textContent).toContain('Stays at the base');
    expect(document.body.textContent).toContain(send(3));
  });

  it('stays home alone: closed, with the reason', () => {
    const cards = open(base(mine), { SWARM: 1 });
    const minus = cards[0]!.querySelector('.gk-unit__minus')!;
    fireEvent.pointerDown(minus);
    fireEvent.pointerUp(minus);
    fireEvent.click(minus);
    const take = within(card()!).getByRole('switch');
    expect(take).toHaveAttribute('aria-disabled', 'true');
    expect(take).not.toBeChecked();
    expect(take.textContent).toContain('It cannot go alone');
    expect(document.body.textContent).not.toContain(send(1));
  });

  it('is closed while it is on another raid', () => {
    open(base(mine, true, true), { SWARM: 3 });
    expect(within(card()!).getByRole('switch').textContent).toContain('on another raid');
    fireEvent.click(within(card()!).getByRole('switch'));
    expect(document.body.textContent).toContain(send(3));
  });

  it('is not there before one is chosen', () => {
    open(base(), { SWARM: 3 });
    expect(card()).toBeNull();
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
