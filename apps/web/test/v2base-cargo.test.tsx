import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cargoHold } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { base2 as de } from '../src/i18n/locales/de/base2.js';
import { base2 as en } from '../src/i18n/locales/en/base2.js';
import { base2 as es } from '../src/i18n/locales/es/base2.js';
import { base2 as fr } from '../src/i18n/locales/fr/base2.js';
import { base2 as ja } from '../src/i18n/locales/ja/base2.js';
import { base2 as tr } from '../src/i18n/locales/tr/base2.js';
import { full } from '../src/lib/format.js';
import { infoOf } from '../src/v2base/infoModel.js';
import { refusalKey } from '../src/v2base/names.js';
import { RaidEnd } from '../src/v2base/RaidEnd.js';
import { outcomeOf } from '../src/v2base/outcome.js';

/**
 * THE CARGO ROCKET ON THE SCREEN (owner 2026-12-04, L10, C2): the pad says what its rocket holds, a launch refused for it
 * says why, and a raid whose rocket filled says the rest stayed behind.
 */
afterEach(cleanup);

describe('the Launch Pad and its cargo rocket', () => {
  it('the pad shows what its rocket holds as three bars, growing with the level', () => {
    for (const level of [1, 2, 10]) {
      const stats = infoOf('LAUNCH_PAD', level).stats;
      for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) {
        expect(stats.find((s) => s.id === `cargo.${r}`)?.now).toBe(cargoHold(level)[r]);
      }
    }
    expect(infoOf('LAUNCH_PAD', 1).notes.map((n) => n.key)).toContain('padCarries');
  });

  it('a launch refused for the rocket says why, in every language', () => {
    expect(refusalKey('NO_PAD')).toBe('NO_PAD');
    expect(refusalKey('CAPSULE_AWAY')).toBe('CAPSULE_AWAY');
    expect(tr.refuse.NO_PAD).toBe('Önce bir Fırlatma Rampası kur');
    expect(tr.refuse.CAPSULE_AWAY).toBe('Kargo roketi henüz dönmedi');
    for (const locale of [en, de, es, fr, ja]) {
      expect(locale.refuse.NO_PAD.length).toBeGreaterThan(0);
      expect(locale.refuse.CAPSULE_AWAY.length).toBeGreaterThan(0);
    }
  });

  const outcome = outcomeOf({ stars: 2, percent: 70, loot: { ALLOY: 1000, CRYSTAL: 600, DEUTERIUM: 0 }, trophies: 10 });
  const row = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}`) });

  it('the result says the rest stayed behind only when the rocket filled, in the box of what it carries', () => {
    const line = i18n.t('base2.live.cargoLeft');
    const { unmount } = render(<RaidEnd outcome={outcome} fleet={[]} hold={cargoHold(1)} full onDone={vi.fn()} />);
    expect(screen.queryByText(line)).toBeNull();
    fireEvent.click(row(i18n.t('statusBar.alloyLabel')));
    expect(screen.getByText(line)).toBeInTheDocument();
    unmount();
    render(<RaidEnd outcome={outcome} fleet={[]} hold={cargoHold(1)} onDone={vi.fn()} />);
    expect(document.querySelector('.gk-warnpress')).toBeNull();
  });

  it('the result draws all three against the room the rocket has, a resource it brought none of too (owner 2026-12-29)', () => {
    render(<RaidEnd outcome={outcome} fleet={[]} hold={cargoHold(1)} onDone={vi.fn()} />);
    const cargo = screen.getByRole('list', { name: i18n.t('base2.live.cargo') });
    expect([...cargo.querySelectorAll('li')].map((li) => li.getAttribute('aria-label'))).toEqual([
      `${i18n.t('statusBar.alloyLabel')} +${full(1000)}/${full(1000)}`, `${i18n.t('statusBar.crystalLabel')} +600/${full(1000)}`, `${i18n.t('statusBar.deuteriumLabel')} 0/20`,
    ]);
  });

  it('a raid that brought nothing draws no empty rocket', () => {
    render(<RaidEnd outcome={outcomeOf({ stars: 0, percent: 3, trophies: -4 })} fleet={[]} hold={cargoHold(1)} onDone={vi.fn()} />);
    expect(screen.queryByRole('list', { name: i18n.t('base2.live.cargo') })).toBeNull();
  });

  it('what the store has no room for is said in the box, as something still to be helped, in every language', () => {
    render(<RaidEnd outcome={outcome} fleet={[]} hold={cargoHold(1)} room={{ ALLOY: 0, CRYSTAL: 200, DEUTERIUM: 9 }} onDone={vi.fn()} />);
    fireEvent.click(row(i18n.t('statusBar.alloyLabel')));
    expect(screen.getByText(i18n.t('base2.live.noRoom'))).toBeInTheDocument();
    fireEvent.click(row(i18n.t('statusBar.crystalLabel')));
    expect(screen.getByText(i18n.t('base2.live.fits', { amount: '200' }))).toBeInTheDocument();
    expect(tr.live.noRoom).toBe('Depo dolu. Ganimet üste inmeden yer açmazsan kaybolur.');
    for (const locale of [tr, en, de, es, fr, ja]) {
      expect(locale.live.fits).toContain('{{amount}}');
      expect(locale.live).not.toHaveProperty('refit');
    }
  });
});

describe('the result\'s report card (savaş kalbi §5.3)', () => {
  it('tells the attacker who hurt most, what its Shields stopped and the moment that decided it, in every language', () => {
    const outcome = outcomeOf({ stars: 1, percent: 40, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, trophies: 0 });
    const story = { top: { ship: 'SWARM' as const, amount: 1240 }, blocked: 7, deflected: 0, shrapnel: 0, moment: { tick: 14 * 30, team: 'ATTACK' as const, ship: 'SNIPER' as const, lost: 3, overload: true, by: null } };
    render(<RaidEnd outcome={outcome} fleet={[]} story={story} onDone={vi.fn()} />);
    const list = screen.getByRole('list', { name: i18n.t('base2.live.storyTitle') });
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.live.storyTitle') }));
    const text = list.textContent;
    expect(text).toContain(i18n.t('base2.ships.SWARM'));
    expect(text).toContain('0:14');
    expect(text).toContain(i18n.t('base2.ships.SNIPER'));
    for (const locale of [tr, en, de, es, fr, ja]) {
      for (const key of ['storyTitle', 'storyTop', 'storyBlocked', 'storyDeflected', 'storyShrapnel', 'storyLost', 'storyLostShield', 'storyKilled', 'storyKilledShield'] as const) expect(locale.live[key].length, key).toBeGreaterThan(0);
    }
  });

  it('an empty card is not shown', () => {
    const outcome = outcomeOf({ stars: 0, percent: 0, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, trophies: 0 });
    render(<RaidEnd outcome={outcome} fleet={[]} story={{ top: null, blocked: 0, deflected: 0, shrapnel: 0, moment: null }} onDone={vi.fn()} />);
    expect(screen.queryByRole('list', { name: i18n.t('base2.live.storyTitle') })).toBeNull();
  });
});
