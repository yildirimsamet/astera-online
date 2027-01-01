import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { repairQuote, settleDoc, starterBase, type BaseCommand, type BaseDoc } from '@astera/rules/base2d';
import { ArmySheet, type ArmyTab } from '../src/v2base/ArmySheet.js';
import { countdown } from '../src/lib/time.js';
import { armyView, partEffect } from '../src/v2base/armyModel.js';

/**
 * THE ARMY SHEET (buyer's pass, owner 2026-12-03). A ship the Laboratory cannot raise yet says once which Laboratory it needs.
 */
const T0 = Date.UTC(2026, 11, 3);
afterEach(cleanup);

function base(): BaseDoc {
  const doc = starterBase(T0);
  return settleDoc({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'ry', type: 'REPAIR_YARD', level: 1 }, { id: 'rl', type: 'RESEARCH_LAB', level: 1 }] },
    army: [0, 1, 2].map(() => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 })) }, T0);
}
function open(tab: ArmyTab, doc = base(), gem = 0) {
  const onCommand = vi.fn<(cmd: BaseCommand) => void>();
  render(<ArmySheet view={armyView(doc, T0)} onOpenTree={() => undefined} onBuild={() => undefined} now={T0} tab={tab} held={{ alloy: 0, crystal: 0, deuterium: 0, gem }} onTab={() => undefined} onCommand={onCommand} onClose={() => undefined} />);
  return onCommand;
}

describe('v2 army sheet', () => {
  /** Owner 2026-12-22, D10-3: at 350 px the price, the deuterium and the time ran into each other on one line. */
  it('a card keeps its time up on the picture, away from the price, and says whole minutes short', () => {
    const doc = base();
    const rich = { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 6 } : b)), { id: 'mw', type: 'MODULE_WORKSHOP' as const, level: 1 }, { id: 'sy', type: 'SHIPYARD' as const, level: 1 }, { id: 'fh', type: 'FLEET_HANGAR' as const, level: 1 }] } };
    for (const tab of ['SHIPYARD', 'LAB'] as const) {
      open(tab, rich);
      // a locked ship says its price ahead of time, and nothing of a time it cannot start
      const cards = [...document.querySelectorAll('.gk-shipcard:not([data-state="locked"])')].filter((c) => c.querySelector('[data-price]'));
      expect(cards.length, tab).toBeGreaterThan(0);
      for (const c of cards) {
        expect(c.querySelector('.gk-shipcard__bay .gk-shipcard__time')?.textContent, tab).toMatch(/\d/);
        expect(c.querySelector('.gk-shipcard__stats')!.children.length, tab).toBeLessThanOrEqual(2);
      }
      cleanup();
    }
    open('LAB', rich);
    expect(document.querySelector('.gk-shipcard__foot[data-kind="price"] .gk-shipcard__room')).toBeNull();
    cleanup();
    open('WORKSHOP', rich);
    const times = [...document.querySelectorAll('.gk-part__time')].map((n) => n.textContent);
    expect(times.length).toBeGreaterThan(0);
    for (const time of times) expect(time).not.toMatch(/\b00/);
  });

  /** Owner 2026-12-27: a ship asks up to three resources; the card names each and marks the ones the store is short of. */
  it('a ship card shows alloy, crystal and deuterium, only those it asks, each marked when short', () => {
    const doc = base();
    const yard: BaseDoc = { ...doc, econ: { ...doc.econ, resources: { ALLOY: 9_000, CRYSTAL: 100, DEUTERIUM: 0 }, buildings: [...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 4 } : b)),
      { id: 'sy', type: 'SHIPYARD', level: 4 }, { id: 'fh', type: 'FLEET_HANGAR', level: 5 }] } };
    render(<ArmySheet view={armyView(yard, T0)} onOpenTree={() => undefined} onBuild={() => undefined} now={T0} tab="SHIPYARD" held={{ alloy: 9_000, crystal: 100, deuterium: 0, gem: 0 }} onTab={() => undefined} onCommand={() => undefined} onClose={() => undefined} />);
    const prices = (ship: string) => [...document.querySelectorAll(`.gk-shipcard[data-ship="${ship}"] [data-price]`)].map((e) => [e.textContent, e.hasAttribute('data-short')]);
    expect(prices('SWARM')).toEqual([['120', false], ['200', true]]);
    expect(prices('BOMBER')).toEqual([['850', false], ['850', true], ['4', true]]);
  });

  /** Owner 2026-12-27: five cards shouted the same cut-off line in gold; a full card says it short, beside the room it asks for. */
  it('a ship with no room for it says so in two words beside the room it takes', () => {
    const doc = base();
    open('SHIPYARD', { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'sy', type: 'SHIPYARD', level: 1 }] } });
    const foot = document.querySelector('.gk-shipcard[data-ship="SWARM"][data-state="full"] .gk-shipcard__foot')!;
    expect(foot).toHaveTextContent('No room');
    expect(foot.querySelector('.gk-shipcard__room')).toHaveTextContent(/^\d+$/);
    expect(screen.getByRole('button', { name: /^Swarm.*No room in the hangars/ })).toBeInTheDocument();
  });

  /** Owner 2027-01-01: with one research running, the ships a higher Lab opens looked open, and so did their sheet. */
  it('while the Lab works, a ship it cannot raise yet stays locked and the rest stand dimmed', () => {
    const doc: BaseDoc = { ...base(), researching: { ship: 'SWARM', toLevel: 2, endsAt: T0 + 3_600_000 } };
    const rows = armyView(doc, T0).lab.rows;
    const gated = rows.find((r) => r.refusal === 'LAB_TOO_LOW')!;
    const waiting = rows.find((r) => r.refusal === 'BUSY' && r.ship !== 'SWARM')!;
    open('LAB', doc);
    const card = (ship: string) => document.querySelector<HTMLElement>(`.gk-shipcard[data-ship="${ship}"]`)!;
    expect(card(gated.ship)).toHaveAttribute('data-state', 'locked');
    expect(card(waiting.ship)).toHaveAttribute('data-state', 'full');
    expect(card(waiting.ship).querySelector('[data-price]')).not.toBeNull();
    expect(card(waiting.ship).querySelector('.gk-shipcard__go')).toHaveAccessibleName(/Already working/);
    expect(card('SWARM')).toHaveAttribute('data-state', 'ready');
    fireEvent.click(card(gated.ship).querySelector('.gk-shipcard__go')!);
    expect(screen.getByRole('dialog')).toHaveTextContent(`Lab ${String(gated.next!.lab)}`);
  });

  it('with the hangars full, a ship the Shipyard cannot build yet stays locked', () => {
    const doc = base();
    open('SHIPYARD', { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'sy', type: 'SHIPYARD', level: 1 }] } });
    expect(document.querySelector('.gk-shipcard[data-ship="SWARM"]')).toHaveAttribute('data-state', 'full');
    expect(document.querySelector('.gk-shipcard[data-ship="BOMBER"]')).toHaveAttribute('data-state', 'locked');
  });

  it('the repair key wears its price and time; what the store cannot pay is marked before the press (owner 2026-12-22, D12-3)', () => {
    const doc = { ...base(), army: [{ ship: 'SWARM' as const, level: 1, hpLost: 60 }] };
    open('REPAIR', doc);
    const key = screen.getByRole('button', { name: /Repair the wounded/ });
    const { cost, seconds } = repairQuote(doc);
    const parts = [...key.querySelectorAll('.gk-cost__part')];
    expect(parts.slice(0, 2).map((p) => /\d+/.exec(p.textContent)?.[0])).toEqual([String(cost.ALLOY), String(cost.CRYSTAL)]);
    for (const part of parts) expect(part).toHaveAttribute('data-short');
    expect(key.querySelector('.gk-cost__time')?.textContent).toContain(countdown(seconds * 1000));
  });

  it('without a Repair Yard the wounded and the wrecks wait, and the shelf says what to build (owner 2026-12-04)', () => {
    const doc = base();
    open('REPAIR', { ...doc, wrecks: { SNIPER: 2 }, econ: { ...doc.econ, buildings: doc.econ.buildings.filter((x) => x.type !== 'REPAIR_YARD') } });
    expect(screen.getByText('Build a Repair Yard first')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sniper/ })).toBeNull();
  });

  it('a ship the Laboratory cannot raise yet names the Laboratory it needs, once', () => {
    open('LAB');
    const tile = screen.getByRole('button', { name: /^Assassin/ });
    expect(within(tile).getAllByText(/Lab \d/)).toHaveLength(1);
    expect(tile.textContent).not.toContain('too low');
  });

  it('a crystal research shows its deuterium beside the crystal, a hundredth of it (owner 2026-12-18)', () => {
    expect(armyView(base(), T0).lab.rows.find((r) => r.ship === 'SWARM')?.next).toMatchObject({ cost: 10_000, resource: 'CRYSTAL', deuterium: 100 });
    open('LAB');
    const tile = screen.getByRole('button', { name: /^Swarm/ });
    expect([...tile.querySelectorAll('[data-price]')].map((e) => e.textContent)).toEqual(['10K', '100']);
  });

  /**
   * Owner 2026-12-09 S2: "Gemi üretince layout shift oluyor. Buraya kuyruğun geldiği alana dashed borderlı bir kuyruk
   * alanı ekleyelim. Gemi yokken de boş olarak kalmaya devam etsin." The queue row stands there empty too, so the first
   * order fills it instead of pushing the ships down; the capsules' queue the same.
   */
  it('keeps the queue row standing with nothing in it, marked empty', () => {
    open('SHIPYARD');
    const row = screen.getByRole('list', { name: 'Training queue' });
    expect(row).toHaveAttribute('data-empty', 'true');
    expect(within(row).queryAllByRole('listitem')).toHaveLength(0);
    cleanup();
    const doc = base();
    open('CAPSULES', { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'cl', type: 'CAPSULE_LAB', level: 1 }] } });
    expect(screen.getByRole('list', { name: 'Production queue' })).toHaveAttribute('data-empty', 'true');
  });

  /** Owner 2026-12-03: ships shot down defending come back from the Repair Yard at half price, twice as fast. */
  it('the Repair Yard lists the wrecks and rebuilds one at a press, beside the wounded', () => {
    const doc = { ...base(), wrecks: { SNIPER: 2 } };
    const onCommand = open('REPAIR', { ...doc, econ: { ...doc.econ, resources: { ALLOY: 9_000, CRYSTAL: 9_000, DEUTERIUM: 0 },
      buildings: [...doc.econ.buildings, { id: 'fh', type: 'FLEET_HANGAR', level: 3 }] } });
    expect(screen.getByText('No wounded ships')).toBeInTheDocument();
    expect(screen.getByText(/Shot down · 2/)).toBeInTheDocument();
    // A wreck asks what a new ship does, in every resource, at half (owner 2026-12-27).
    expect([...document.querySelectorAll('[data-ship="SNIPER"] [data-price]')].map((e) => e.textContent)).toEqual(['110', '180']);
    fireEvent.click(screen.getByRole('button', { name: /^Sniper/ }));
    expect(onCommand).toHaveBeenLastCalledWith({ kind: 'REBUILD', ship: 'SNIPER', count: 1 });
  });

  /** Owner 2026-12-05 (U5): CoC's row of cards; a cancel asks first and says that half of the price comes back. */
  describe('the training queue', () => {
    function queued() {
      const doc = base();
      const training = [
        { ship: 'SWARM' as const, paid: 200, seconds: 20, readyAt: T0 + 20_000 },
        { ship: 'SWARM' as const, paid: 200, seconds: 20, readyAt: T0 + 40_000 },
        { ship: 'SNIPER' as const, paid: 180, seconds: 15, readyAt: T0 + 55_000 },
      ];
      return open('SHIPYARD', { ...doc, training });
    }
    const row = () => screen.getByRole('list', { name: 'Training queue' });

    it('groups consecutive orders of the same ship into one card with its count', () => {
      queued();
      const cards = within(row()).getAllByRole('listitem');
      expect(cards).toHaveLength(2);
      expect(within(cards[0] ?? row()).getByText('×2')).toBeInTheDocument();
      expect(within(cards[1] ?? row()).queryByText(/×/)).toBeNull();
    });

    it('only the first card shows a countdown; the others wait under an hourglass with no time', () => {
      queued();
      const cards = within(row()).getAllByRole('listitem');
      expect(within(cards[0] ?? row()).getByText('20s')).toBeInTheDocument();
      expect(within(cards[1] ?? row()).getByText('Queued')).toBeInTheDocument();
      expect(cards[1]?.textContent).not.toMatch(/\d+s/);
    });

    it('the cancel key asks first, names the half refund, and sends CANCEL_TRAIN for the last order of the card only on confirm', () => {
      const onCommand = queued();
      fireEvent.click(screen.getByRole('button', { name: 'Take Swarm out of the queue' }));
      expect(onCommand).not.toHaveBeenCalled();
      const dialog = screen.getByRole('dialog', { name: 'Cancel training' });
      expect(dialog.textContent).toMatch(/200 crystal/i);
      expect(dialog.textContent).toMatch(/100 crystal/i);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel it' }));
      expect(onCommand).toHaveBeenLastCalledWith({ kind: 'CANCEL_TRAIN', index: 1 });
      expect(screen.queryByRole('dialog', { name: 'Cancel training' })).toBeNull();
    });

    it('names every resource paid, and the price of the order it takes out: the last of the card (owner 2026-12-27)', () => {
      const doc = base();
      open('SHIPYARD', { ...doc, training: [
        { ship: 'SWARM', paid: 200, seconds: 2, readyAt: T0 + 2_000 },
        { ship: 'SWARM', paid: 200, paidAlloy: 120, paidDeuterium: 5, seconds: 20, readyAt: T0 + 22_000 },
      ] });
      fireEvent.click(screen.getByRole('button', { name: 'Take Swarm out of the queue' }));
      const text = screen.getByRole('dialog', { name: 'Cancel training' }).textContent;
      expect(text).toMatch(/120 alloy, 200 crystal,? and 5 deuterium/i);
      expect(text).toMatch(/60 alloy, 100 crystal,? and 2 deuterium/i);
    });

    it('backing out of the question cancels nothing', () => {
      const onCommand = queued();
      fireEvent.click(screen.getByRole('button', { name: 'Take Sniper out of the queue' }));
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Cancel training' })).getByRole('button', { name: 'Keep it' }));
      expect(onCommand).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog', { name: 'Cancel training' })).toBeNull();
    });

    it('a capsule in the making is cancelled the same way, with CANCEL_CAPSULE', () => {
      const doc = base();
      const onCommand = open('CAPSULES', { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'cl', type: 'CAPSULE_LAB', level: 1 }] },
        capsuleQueue: [{ capsule: 'RAGE', paid: 1000, seconds: 60, readyAt: T0 + 60_000 }] });
      fireEvent.click(screen.getByRole('button', { name: /out of the queue/ }));
      const dialog = screen.getByRole('dialog', { name: 'Cancel production' });
      expect(dialog.textContent).toContain('500');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel it' }));
      expect(onCommand).toHaveBeenLastCalledWith({ kind: 'CANCEL_CAPSULE', index: 0 });
    });
  });
});


/** Faz 4: the Module Workshop shelf — level a part with one press, fit it to a ship type with one more. */
describe('v2 army sheet: module workshop', () => {
  const withShop = (over: Partial<BaseDoc> = {}): BaseDoc => {
    const doc = base();
    return { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'mw', type: 'MODULE_WORKSHOP', level: 1 }] }, ...over };
  };

  it('without a workshop the shelf says what to build', () => {
    open('WORKSHOP');
    expect(screen.getByText('Build a Module Workshop first')).toBeInTheDocument();
  });

  it('the army tabs fit five across a phone: a mark over each name', () => {
    open('WORKSHOP');
    expect(screen.getByRole('tablist').className).toContain('gk-tabs--stacked');
  });

  it('the part in work shows its clock, not a lock', () => {
    open('WORKSHOP', withShop({ moduleQueue: { module: 'DEATH_SHRAPNEL', toLevel: 1, endsAt: T0 + 60_000 } }));
    const tile = document.querySelector('[data-part="DEATH_SHRAPNEL"]')!;
    expect(tile.textContent).not.toMatch(/Already working/);
    expect(tile.textContent).not.toMatch(/15m/); // the next level's 15-minute price stays hidden while one is in work
  });

  it('a part tile starts its next level with START_MODULE', () => {
    const onCommand = open('WORKSHOP', withShop());
    fireEvent.click(screen.getByRole('button', { name: /^Fracture Amp/ }));
    expect(onCommand).toHaveBeenCalledWith({ kind: 'START_MODULE', module: 'FRACTURE_AMP' });
  });

  it('a part in work shows its clock and finishes for gems with FINISH_MODULE', () => {
    const onCommand = open('WORKSHOP', withShop({ moduleQueue: { module: 'DEATH_SHRAPNEL', toLevel: 1, endsAt: T0 + 60_000 } }), 1_000);
    expect(screen.getByText(/Death Shrapnel.*1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Finish/ }));
    expect(onCommand).toHaveBeenCalledWith({ kind: 'FINISH_MODULE' });
  });

  /** Owner 2026-12-27: "elimde olmayan parçalar ile elimde olanlar görsel olarak ayrışmıyor". */
  it('a part not made yet stands apart from an owned one: it says so, and its key makes it where the other raises', () => {
    open('WORKSHOP', withShop());
    const owned = document.querySelector<HTMLElement>('[data-part="POWER_CORE"]')!;
    const missing = document.querySelector<HTMLElement>('[data-part="FRACTURE_AMP"]')!;
    expect(owned).toHaveAttribute('data-owned');
    expect(owned).toHaveTextContent('Upgrade');
    expect(within(owned).queryByText('Not made')).toBeNull();
    expect(missing).not.toHaveAttribute('data-owned');
    expect(missing).toHaveTextContent('Make');
    expect(within(missing).getByText('Not made')).toBeInTheDocument();
    expect(within(missing).getByRole('button', { name: /^Fracture Amp\. Not made/ })).toBeInTheDocument();
  });

  it('a part says what it does on its face, and what the next level gives', () => {
    open('WORKSHOP', withShop());
    const owned = document.querySelector<HTMLElement>('[data-part="POWER_CORE"]')!;
    expect(owned).toHaveTextContent('+8% damage');
    expect(owned.querySelector('[data-gain]')).toHaveTextContent('11%');
    const missing = document.querySelector<HTMLElement>('[data-part="FRACTURE_AMP"]')!;
    expect(missing).toHaveTextContent('+18%');
    expect(missing.querySelector('[data-gain]')).toBeNull();
  });

  /** Owner 2026-12-27: "ne bir tak çıkar gibi buton var, ne olduğu anlaşılmıyor". Every part has its own key, and the window stays to show the change. */
  describe('fitting a ship', () => {
    const slot = (name: string) => { fireEvent.click(within(document.querySelector<HTMLElement>('[data-fit="SWARM"]')!).getByRole('button', { name })); };
    const picker = () => within(screen.getByRole('dialog', { name: /Swarm/ }));

    it('an empty slot offers a Fit key on each owned part and no way to take off', () => {
      const onCommand = open('WORKSHOP', withShop());
      slot('Empty slot');
      expect(picker().queryByRole('button', { name: /^Take off/ })).toBeNull();
      fireEvent.click(picker().getByRole('button', { name: 'Fit: Power Core' }));
      expect(onCommand).toHaveBeenLastCalledWith({ kind: 'SET_LOADOUT', ship: 'SWARM', modules: ['POWER_CORE'] });
      expect(screen.getByRole('dialog', { name: /Swarm/ })).toBeInTheDocument();
    });

    it('a full slot offers Take off on the worn part and Swap on the others', () => {
      const onCommand = open('WORKSHOP', withShop({ loadouts: { SWARM: ['REINFORCED_HULL'] } }));
      slot('Reinforced Hull, level 1');
      expect(picker().queryByRole('button', { name: /^Fit:/ })).toBeNull();
      fireEvent.click(picker().getByRole('button', { name: 'Swap: Power Core' }));
      expect(onCommand).toHaveBeenLastCalledWith({ kind: 'SET_LOADOUT', ship: 'SWARM', modules: ['POWER_CORE'] });
      fireEvent.click(picker().getByRole('button', { name: 'Take off: Reinforced Hull' }));
      expect(onCommand).toHaveBeenLastCalledWith({ kind: 'SET_LOADOUT', ship: 'SWARM', modules: [] });
    });

    it('a part not made yet is shown without a key, and says where it is made', () => {
      open('WORKSHOP', withShop());
      slot('Empty slot');
      const row = screen.getByRole('dialog', { name: /Swarm/ }).querySelector<HTMLElement>('[data-part="FRACTURE_AMP"]')!;
      expect(within(row).queryByRole('button', { name: /^(Fit|Swap|Take off)/ })).toBeNull();
      expect(row).toHaveTextContent('Made in the workshop');
    });

    it('a part\'s picture opens its information over the window, and closing it leaves the window open', () => {
      open('WORKSHOP', withShop());
      slot('Empty slot');
      fireEvent.click(picker().getByRole('button', { name: 'Information: Power Core' }));
      const about = screen.getByRole('dialog', { name: /Power Core/ });
      expect(about).toHaveTextContent('Lv 2');
      fireEvent.click(within(about).getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog', { name: /Power Core/ })).toBeNull();
      expect(screen.getByRole('dialog', { name: /Swarm/ })).toBeInTheDocument();
    });

    it('the ship stands in the window with its figures, as raised by what it wears', () => {
      open('WORKSHOP', withShop({ loadouts: { SWARM: ['REINFORCED_HULL'] } }));
      slot('Reinforced Hull, level 1');
      const hull = armyView(withShop({ loadouts: { SWARM: ['REINFORCED_HULL'] } }), T0).lift('SWARM');
      expect(hull.worn).toEqual([{ id: 'REINFORCED_HULL', level: 1 }]);
      expect(screen.getByRole('dialog', { name: /Swarm/ }).querySelector('[data-stat="heart"]')).toHaveAttribute('data-lit');
    });
  });

  it('the parts that fit a ship but are not made yet are named apart from the owned ones', () => {
    const rows = armyView(withShop(), T0).workshop.loadouts;
    expect(rows.find((l) => l.ship === 'SWARM')).toMatchObject({ options: ['POWER_CORE', 'REINFORCED_HULL'], missing: ['FRACTURE_AMP', 'DEATH_SHRAPNEL', 'RUN_UP'] });
    expect(rows.find((l) => l.ship === 'REPAIR')?.missing).toEqual(['DEATH_SHRAPNEL', 'REACTIVE_PLATES', 'TETHER', 'EVADE']); // no gun, no Fracture Amp
  });

  it('a ship shows only the slots a workshop level opens: no lock promises a level that cannot be built (owner 2026-12-22)', () => {
    open('WORKSHOP', withShop());
    const row = document.querySelector<HTMLElement>('[data-fit="SWARM"]')!;
    expect(within(row).getByRole('button', { name: 'Empty slot' })).toBeInTheDocument();
    // Levels 2 and 3 can be built since 2026-12-24: a lock names each, and no more than they are.
    expect(within(row).getAllByLabelText(/^Opens at/).map((x) => x.getAttribute('aria-label'))).toEqual(['Opens at Module Workshop 2', 'Opens at Module Workshop 3']);
  });

  it('a part a higher workshop level sells says which level opens it, not a bare refusal', () => {
    open('WORKSHOP', withShop());
    const tile = (id: string) => document.querySelector(`.gk-part[data-part="${id}"]`)?.textContent;
    expect(tile('RICOCHET')).toContain('Opens at Module Workshop 2');
    expect(tile('AVENGER')).toContain('Opens at Module Workshop 3');
    expect(tile('FRACTURE_AMP')).not.toContain('Opens at');
  });

  it('a next level is a share of a hundred, but Reactive Plates count plates', () => {
    const doc = base();
    open('WORKSHOP', { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'mw', type: 'MODULE_WORKSHOP', level: 3 }] }, modules: { POWER_CORE: 1, REACTIVE_PLATES: 1 } });
    const gain = (part: string) => document.querySelector(`.gk-part[data-part="${part}"] [data-gain]`)?.textContent;
    expect(gain('POWER_CORE')).toBe('11%');
    expect(gain('REACTIVE_PLATES')).toBe(String(partEffect('REACTIVE_PLATES', 2)));
  });

  /** Owner 2026-12-27: "kilitli olan gemide Parça tak alanı olmadığı için Tersane seviyesini yazan yer dikey olarak büyüyor". */
  it('with a workshop a locked ship keeps the same two lines as the open ones; without one it is the lock alone', () => {
    const yard = (doc: BaseDoc): BaseDoc => ({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'sy', type: 'SHIPYARD', level: 1 }] } });
    const locked = () => document.querySelector('.gk-shipcard[data-state="locked"]')!;
    open('SHIPYARD', yard(withShop()));
    expect(locked().querySelector('.gk-shipcard__lock')).toHaveTextContent(/Shipyard \d/);
    expect(locked().querySelector('.gk-shipcard__foot [data-price]')).not.toHaveAttribute('data-short');
    cleanup();
    open('SHIPYARD', yard(base()));
    expect(locked().querySelector('.gk-shipcard__lock')).toBeNull();
    expect(locked().querySelector('.gk-shipcard__foot')).toHaveTextContent(/Shipyard \d/);
  });

  /** Owner 2026-12-27: a worn part on a Shipyard card opens the fitting, not only its information (that is a press further, on its picture). */
  it('the Shipyard\'s ship cards show the slots too; a worn part opens the fitting, where it comes off or is swapped', () => {
    const doc = withShop({ loadouts: { SWARM: ['REINFORCED_HULL'] } });
    const onCommand = open('SHIPYARD', { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'sy', type: 'SHIPYARD', level: 1 }] } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Reinforced Hull, level 1' })[0]!);
    expect(screen.queryByRole('dialog', { name: /Reinforced Hull/ })).toBeNull();
    fireEvent.click(within(screen.getByRole('dialog', { name: /Swarm/ })).getByRole('button', { name: 'Take off: Reinforced Hull' }));
    expect(onCommand).toHaveBeenLastCalledWith({ kind: 'SET_LOADOUT', ship: 'SWARM', modules: [] });
  });

});
