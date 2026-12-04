import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { cargoHold } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { base2 as de } from '../src/i18n/locales/de/base2.js';
import { base2 as en } from '../src/i18n/locales/en/base2.js';
import { base2 as es } from '../src/i18n/locales/es/base2.js';
import { base2 as fr } from '../src/i18n/locales/fr/base2.js';
import { base2 as ja } from '../src/i18n/locales/ja/base2.js';
import { base2 as tr } from '../src/i18n/locales/tr/base2.js';
import { infoOf } from '../src/v2base/infoModel.js';
import { refusalKey } from '../src/v2base/names.js';
import { RaidEnd } from '../src/v2base/RaidEnd.js';
import { outcomeOf } from '../src/v2base/outcome.js';

/**
 * THE CARGO ROCKET ON THE SCREEN (owner 2026-12-04, L10, C2): the pad says what its rocket holds, a launch refused for it
 * says why, and a raid whose rocket filled says the rest stayed behind.
 */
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

  it('the result says the rest stayed behind only when the rocket filled', () => {
    const outcome = outcomeOf({ stars: 2, percent: 70, loot: { ALLOY: 1000, CRYSTAL: 600, DEUTERIUM: 0 }, trophies: 10 });
    const line = i18n.t('base2.live.cargoLeft');
    const { unmount } = render(<RaidEnd outcome={outcome} fleet={[]} full onDone={vi.fn()} />);
    expect(screen.getByText(line)).toBeInTheDocument();
    unmount();
    render(<RaidEnd outcome={outcome} fleet={[]} onDone={vi.fn()} />);
    expect(screen.queryByText(line)).toBeNull();
  });
});
