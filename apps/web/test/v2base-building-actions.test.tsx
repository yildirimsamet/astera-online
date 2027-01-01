import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { base2 as deBase2 } from '../src/i18n/locales/de/base2.js';
import { base2 as enBase2 } from '../src/i18n/locales/en/base2.js';
import { base2 as esBase2 } from '../src/i18n/locales/es/base2.js';
import { base2 as frBase2 } from '../src/i18n/locales/fr/base2.js';
import { base2 as jaBase2 } from '../src/i18n/locales/ja/base2.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';
import { BuildingActions } from '../src/v2base/BuildingActions.js';
import { cardOf } from '../src/v2base/cardModel.js';
import { InfoSheet } from '../src/v2base/InfoSheet.js';
import { UpgradeSheet } from '../src/v2base/UpgradeSheet.js';
import { RESOURCE_ART } from '../src/ui/assets.js';
import { withStarterCollectors } from './starterCollectors';

// The stage's live 3D model needs WebGL; these read the sheet's words.
vi.mock('../src/v2base/BuildingFigure.js', () => ({ BuildingFigure: () => null }));

afterEach(cleanup);
const T0 = Date.UTC(2026, 11, 4);
const HELD = { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 100 };

function walled(gates: readonly string[] = []): BaseDoc {
  const d = settleDoc(withStarterCollectors(starterBase(T0)), T0);
  return {
    ...d,
    econ: {
      ...d.econ,
      buildings: [
        ...d.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 3 } : b)),
        { id: 'w1', type: 'ENERGY_WALL', level: 1 },
        { id: 'w2', type: 'ENERGY_WALL', level: 1 },
      ],
    },
    placed: { ...d.placed, w1: { x: 4, y: 4 }, w2: { x: 5, y: 4 } },
    gates,
  };
}

describe('BuildingActions gate tile (G1)', () => {
  /** Owner 2026-12-04 (L7): the collect key shows what it brings in and asks for it on a press. */
  /** Owner 2026-12-09 S1: one chosen building's name and level stand over it (NameTag); a wall line's count still heads the row. */
  it('does not draw a single building\'s name in the row, and draws a wall line\'s', () => {
    const later = T0 + 10 * 60_000;
    const card = cardOf(settleDoc(withStarterCollectors(starterBase(T0)), later), 'ref1', later)!;
    render(<BuildingActions card={card} now={later} held={HELD} gems={0} row={false} onAction={() => undefined} />);
    expect(document.querySelector('.gk-acts__title')).toBeNull();
    cleanup();
    const doc = walled();
    const line = { ...cardOf(doc, 'w1', T0)!, row: ['w1', 'w2'] };
    render(<BuildingActions card={line} now={T0} held={HELD} gems={0} row onAction={() => undefined} />);
    expect(document.querySelector('.gk-acts__title')).not.toBeNull();
  });

  /** Owner 2027-01-01: the Upgrade key looked open while every drone was at work. */
  it('the Upgrade key stands dimmed, its reason said, with no free drone or under the Command Center; else it is lit', () => {
    const start = withStarterCollectors(starterBase(T0));
    const doc = settleDoc({ ...start, econ: { ...start.econ, buildings: start.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 3 } : b)) } }, T0);
    const busy: BaseDoc = { ...doc, econ: { ...doc.econ, otherJobs: doc.econ.buildings.filter((b) => b.type === 'BUILDER_DOCK').map((b) => ({ id: b.id, endsAt: T0 + 60_000 })) } };
    const draw = (of: BaseDoc, refusal?: string) => {
      const card = cardOf(of, 'ref1', T0)!;
      const shown = refusal === undefined ? card : { ...card, next: { ...card.next!, refusal } };
      cleanup();
      render(<BuildingActions card={shown} now={T0} held={HELD} gems={0} row={false} onAction={() => undefined} />);
      return screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.upgrade')) });
    };
    expect(draw(doc)).not.toHaveAttribute('data-dim');
    expect(draw(doc, 'NOT_ENOUGH')).not.toHaveAttribute('data-dim');
    expect(draw(busy)).toHaveAttribute('data-dim');
    expect(document.querySelector('.gk-acts__note')).toHaveTextContent(i18n.t('base2.refuse.NO_BUILDER'));
    expect(draw(doc, 'KM_TOO_LOW')).toHaveAttribute('data-dim');
  });

  it('a collector holding a little shows a Collect key with the amount', () => {
    const onAction = vi.fn();
    const later = T0 + 10 * 60_000;
    const card = cardOf(settleDoc(withStarterCollectors(starterBase(T0)), later), 'ref1', later)!;
    render(<BuildingActions card={card} now={later} held={HELD} gems={0} row={false} onAction={onAction} />);
    const key = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.collect')) });
    expect(key.textContent).toContain(String(card.collect?.amount));
    fireEvent.click(key);
    expect(onAction).toHaveBeenCalledWith('collect');
  });

  it('shows gateOn unlit for a normal wall and gateOff lit for a gate, with used/limit count', () => {
    const onAction = vi.fn();
    const offCard = cardOf(walled(['w2']), 'w1', T0)!;
    const { rerender } = render(
      <BuildingActions card={offCard} now={T0} held={HELD} gems={0} row={false} onAction={onAction} />,
    );
    const btnOff = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.gateOn')) });
    expect(btnOff.getAttribute('aria-pressed')).toBe('false');
    expect(document.body.textContent).toContain('1/4');
    fireEvent.click(btnOff);
    expect(onAction).toHaveBeenCalledWith('gate');

    const onCard = cardOf(walled(['w1', 'w2']), 'w1', T0)!;
    rerender(<BuildingActions card={onCard} now={T0} held={HELD} gems={0} row={false} onAction={onAction} />);
    const btnOn = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.gateOff')) });
    expect(btnOn.getAttribute('aria-pressed')).toBe('true');
    expect(document.body.textContent).toContain('2/4');
    // The n/limit badge uses the same cost-box styling class as the Upgrade price box (U2).
    const gateCost = btnOn.querySelector('.gk-act__cost > .gk-cost');
    const upgradeBtn = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.upgrade')) });
    const upgradeCost = upgradeBtn.querySelector('.gk-act__cost > .gk-cost');
    expect(gateCost).not.toBeNull();
    expect(upgradeCost).not.toBeNull();
  });

  it('uses short one-line gateOff labels across all locales, "Sur yap" in tr (U2)', () => {
    expect(trBase2.card.gateOff).toBe('Sur yap');
    for (const locale of [enBase2, trBase2, deBase2, esBase2, frBase2, jaBase2]) {
      expect(locale.card.gateOff.length).toBeGreaterThan(0);
      expect(locale.card.gateOff.length).toBeLessThanOrEqual(11);
    }
  });

  it('shows the trapped-fleet warning in InfoSheet when passed', () => {
    const warn = i18n.t('base2.info.noWayOut');
    render(<InfoSheet type="FLEET_HANGAR" level={1} warning={warn} onClose={() => undefined} />);
    expect(document.body.textContent).toContain(warn);
  });
});

describe('dual-resource wall upgrade and Mortar upgrade UI (G6)', () => {
  it('shows two price buttons (alloy and crystal) in UpgradeSheet for a wall and calls onConfirm with the chosen resource', () => {
    const onConfirm = vi.fn();
    const doc = walled();
    const card = cardOf(doc, 'w1', T0)!;
    render(<UpgradeSheet type="ENERGY_WALL" card={card} held={HELD} gems={0} onConfirm={onConfirm} onClose={() => undefined} />);
    const alloyBtn = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.payAlloy')) });
    const crystalBtn = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.payCrystal')) });
    expect(alloyBtn.querySelector(`img[src="${RESOURCE_ART.alloy}"]`)).not.toBeNull();
    expect(crystalBtn.querySelector(`img[src="${RESOURCE_ART.crystal}"]`)).not.toBeNull();
    fireEvent.click(alloyBtn);
    expect(onConfirm).toHaveBeenCalledWith('ALLOY');
    fireEvent.click(crystalBtn);
    expect(onConfirm).toHaveBeenCalledWith('CRYSTAL');
  });

  it('shows one crystal price button in UpgradeSheet for the Mortar', () => {
    const onConfirm = vi.fn();
    const d = walled();
    const withGun: BaseDoc = {
      ...d,
      // The Mortar's second level opens at KM 4.
      econ: { ...d.econ, buildings: [...d.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 4 } : b)), { id: 'g1', type: 'MORTAR', level: 1 }] },
      placed: { ...d.placed, g1: { x: 10, y: 10 } },
    };
    const card = cardOf(withGun, 'g1', T0)!;
    render(<UpgradeSheet type="MORTAR" card={card} held={HELD} gems={0} onConfirm={onConfirm} onClose={() => undefined} />);
    const btn = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.upgrade')) });
    expect(btn.querySelector(`img[src="${RESOURCE_ART.crystal}"]`)).not.toBeNull();
    expect(btn.querySelector(`img[src="${RESOURCE_ART.alloy}"]`)).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('base2.card.payAlloy')) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('base2.card.payCrystal')) })).toBeNull();
    fireEvent.click(btn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('shows the picked resource on the wall Upgrade ActionTile (crystal when alloy is short, alloy when both suffice)', () => {
    const d = walled();
    const crystalRich: BaseDoc = { ...d, econ: { ...d.econ, resources: { ALLOY: 200, CRYSTAL: 5000, DEUTERIUM: 0 } } };
    const { rerender } = render(
      <BuildingActions card={cardOf(crystalRich, 'w1', T0)!} now={T0} held={crystalRich.econ.resources} gems={0} row={false} onAction={() => undefined} />,
    );
    const tileCrystal = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.upgrade')) });
    expect(tileCrystal.querySelector(`img[src="${RESOURCE_ART.crystal}"]`)).not.toBeNull();

    const bothRich: BaseDoc = { ...d, econ: { ...d.econ, resources: { ALLOY: 5000, CRYSTAL: 9000, DEUTERIUM: 0 } } };
    rerender(
      <BuildingActions card={cardOf(bothRich, 'w1', T0)!} now={T0} held={bothRich.econ.resources} gems={0} row={false} onAction={() => undefined} />,
    );
    const tileAlloy = screen.getByRole('button', { name: new RegExp(i18n.t('base2.card.upgrade')) });
    expect(tileAlloy.querySelector(`img[src="${RESOURCE_ART.alloy}"]`)).not.toBeNull();
  });

  it('has exact Turkish wall payment labels ("Alaşımla" / "Kristalle") and non-empty labels in all six locales', () => {
    expect(trBase2.card.payAlloy).toBe('Alaşımla');
    expect(trBase2.card.payCrystal).toBe('Kristalle');
    for (const locale of [enBase2, trBase2, deBase2, esBase2, frBase2, jaBase2]) {
      expect(locale.card.payAlloy.trim().length).toBeGreaterThan(0);
      expect(locale.card.payCrystal.trim().length).toBeGreaterThan(0);
    }
  });
});

/** Clan help on the helped side (v2 growth phase 12): who touched it, by how much, and a clock that runs down to its new end. */
describe('a building its clan helped', () => {
  const LEVEL = 11, at = T0 + 3_600_000;
  const doc = (endsAt: number): BaseDoc => {
    const d = walled();
    return { ...d, econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.id === 'ref1' ? { ...b, level: LEVEL - 1, upgradeEndsAt: endsAt } : b)) } };
  };
  const row = (endsAt: number, helps?: { building: string; level: number; names: string[]; ms: number }[]) =>
    <BuildingActions card={cardOf(doc(endsAt), 'ref1', T0)!} now={T0} held={HELD} gems={0} row={false} helps={helps} onAction={() => undefined} />;
  it('names its helpers and what they took off, for this level alone', async () => {
    await i18n.changeLanguage('tr');
    render(row(at, [{ building: 'ref1', level: LEVEL, names: ['Kerem', 'Selin'], ms: 11 * 60_000 }, { building: 'cc', level: 3, names: ['Mira'], ms: 60_000 }]));
    expect(screen.getByText('Kerem ve Selin yardım etti · 11 dk')).toBeTruthy();
    cleanup();
    render(row(at, [{ building: 'ref1', level: LEVEL - 1, names: ['Kerem'], ms: 60_000 }]));
    expect(document.querySelector('.gk-acts__note'), 'the last level’s helpers did not help this one').toBeNull();
    cleanup();
    const done = { ...doc(at), econ: { ...doc(at).econ, buildings: doc(at).econ.buildings.map((b) => (b.id === 'ref1' ? { id: b.id, type: b.type, level: LEVEL } : b)) } };
    render(<BuildingActions card={cardOf(done, 'ref1', T0)!} now={T0} held={HELD} gems={0} row={false} helps={[{ building: 'ref1', level: LEVEL, names: ['Kerem'], ms: 60_000 }]} onAction={() => undefined} />);
    expect(document.body.textContent, 'the upgrade is over: the card says no more of it').not.toContain('yardım etti');
    await i18n.changeLanguage('en');
  });
  it('runs its clock down to the new end instead of jumping there', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const clock = () => document.querySelector('.gk-acts__clock .gk-num')!.textContent;
    const { rerender } = render(row(at));
    const before = clock();
    rerender(row(at - 20 * 60_000));
    expect(clock()).toBe(before);
    act(() => { vi.advanceTimersByTime(150); });
    expect(clock()).not.toBe(before);
    expect(clock()).not.toBe('40m 00s');
    act(() => { vi.advanceTimersByTime(1_200); });
    expect(clock()).toBe('40m 00s');
    vi.useRealTimers();
  });
});
