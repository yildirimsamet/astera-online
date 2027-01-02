import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../src/i18n/index.js';
import type { Deeds } from '../src/v2base/fieldStory.js';
import { RaidEnd } from '../src/v2base/RaidEnd.js';
import { deedLines } from '../src/v2base/ShipReport.js';

/**
 * EACH SHIP'S REPORT (owner 2026-12-17: "hangi gemi ne yaptı ne kadar vurdu, ne kadar heal attı"): a press on a ship's
 * card at the battle's end opens what that type did on the field, each figure beside the fleet's best and its share.
 */
afterEach(cleanup);
const d = (over: Partial<Deeds>): Deeds => ({ dealt: 0, taken: 0, healed: 0, blocked: 0, absorbed: 0, kills: 0, ...over });
const deeds = { SWARM: d({ dealt: 600, taken: 300, kills: 4 }), SNIPER: d({ dealt: 400, taken: 100 }), REPAIR: d({ healed: 250, taken: 50 }) };

describe('a ship type\'s lines', () => {
  it('says its harm always, and what else it did only when it did it, each with its share of the fleet\'s', () => {
    const swarm = deedLines('SWARM', deeds);
    expect(swarm.map((l) => l.key)).toEqual(['dealt', 'taken']);
    expect(swarm[0]).toMatchObject({ value: 600, share: 0.6, best: true, max: 600 });
    expect(swarm[1]).toMatchObject({ value: 300, share: 300 / 450, max: 300 });
    const repair = deedLines('REPAIR', deeds);
    expect(repair.map((l) => l.key)).toEqual(['dealt', 'healed', 'taken']);
    expect(repair.find((l) => l.key === 'healed')).toMatchObject({ value: 250, share: 1, best: true });
    expect(repair[0]).toMatchObject({ value: 0, share: 0, best: false });
  });
});

describe('the report from the battle\'s end', () => {
  const end = () => render(<RaidEnd outcome={{ win: true, stars: 2, percent: 70, commandCenterDestroyed: true, ccDamagePct: 100, loot: [], trophies: 0, quit: false, fieldOnly: false }} trophies={false} deeds={deeds}
    fleet={[{ ship: 'SWARM', used: 18, lost: 8 }, { ship: 'SNIPER', used: 4, lost: 0 }, { ship: 'REPAIR', used: 2, lost: 0 }]} onDone={() => undefined} />);

  it('marks the type that did the most harm, and opens a type\'s report from its card', () => {
    end();
    const swarm = screen.getByRole('button', { name: new RegExp(`^${i18n.t('base2.ships.SWARM')}`) });
    expect(swarm.getAttribute('data-best')).toBe('true');
    fireEvent.click(swarm);
    const dialog = screen.getByRole('dialog', { name: i18n.t('base2.ships.SWARM') });
    expect(dialog.textContent).toContain(i18n.t('base2.live.report.dealt'));
    expect(dialog.textContent).toContain('600');
    expect(dialog.textContent).toContain(i18n.t('base2.live.report.kills', { count: 4 }));
  });

  it('steps to the next type without closing, and closes back to the result', () => {
    end();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${i18n.t('base2.ships.SWARM')}`) }));
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.live.report.next') }));
    expect(screen.getByRole('dialog', { name: i18n.t('base2.ships.SNIPER') })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.army.close') }));
    expect(screen.queryByRole('dialog', { name: i18n.t('base2.ships.SNIPER') })).toBeNull();
  });
});
