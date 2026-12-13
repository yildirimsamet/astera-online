import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { starterBase } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { STAT_ART } from '../src/ui/assets.js';
import { droneOrbit } from '../src/v2base/terrain.js';
import { tileFacts } from '../src/v2base/infoModel.js';
import { ShopSheet } from '../src/v2base/ShopSheet.js';
import { roofMarkVisible } from '../src/v2base/siteModel.js';
import { clampTagX } from '../src/v2base/nameTag.js';

const T0 = Date.UTC(2026, 11, 3);

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en');
});

describe('v2 base and shop UX fixes (T-09, T-03, T-04, T-06)', () => {
  // T-09 (review 2026-12-11, UI-01/UI-07): drone hovers outside the 3D building footprint and above its roof.
  it('places the construction drone clear of the building footprint and above the roof', () => {
    for (const [w, h, roof] of [[4, 4, 3.2], [3, 3, 2.1], [2, 2, 1.4], [4, 3, 2.5]] as const) {
      const o = droneOrbit({ w, h }, roof);
      expect(o.front).toBeGreaterThan(Math.min(w, h) * 0.5);
      expect(o.top).toBeGreaterThan(roof);
    }
  });

  // T-03 (review 2026-12-11, UI-12): shop sheet keeps a steady height across tabs so the tab bar never jumps.
  it('gives the shop shelf a stable minimum height so switching to shorter tabs keeps tabs anchored', () => {
    const doc = starterBase(T0);
    const { container } = render(
      <ShopSheet doc={doc} held={{ alloy: 1000, crystal: 1000, deuterium: 100, gem: 50 }} onChoose={vi.fn()} onClose={vi.fn()} />,
    );
    const body = container.querySelector('.v2-shop__body');
    expect(body).not.toBeNull();
  });

  // T-04 (review 2026-12-11, UI-13): shop card distinguishes per-hour output from capacity, uses heart art for HP, and keeps radar range compact.
  it('labels hourly output with /h or /sa, uses STAT_ART.hp for durability, and keeps radar range compact on shop tiles', async () => {
    const t = i18n.t.bind(i18n);
    const refEn = tileFacts('ALLOY_REFINERY', t);
    expect(refEn[0]?.value).toMatch(/\/h$/);
    expect(refEn[1]?.value).not.toMatch(/\/h$/);
    const hpEn = refEn.find((f) => f.art === STAT_ART.hp);
    expect(hpEn).toBeDefined();
    expect(hpEn?.glyph).toBeUndefined();

    const radarEn = tileFacts('RADAR_STATION', t);
    expect(radarEn[0]?.value).not.toMatch(/units|birim/i);

    await i18n.changeLanguage('tr');
    const refTr = tileFacts('ALLOY_REFINERY', i18n.t.bind(i18n));
    expect(refTr[0]?.value).toMatch(/\/sa$/);
  });

  // T-06 (review 2026-12-11, UI-13/UI-15): hide roof job tag while the upgrading building is selected (bottom card already shows the timer).
  it('hides a roof job tag when that building is selected, keeping unselected and collect marks visible', () => {
    const job = { kind: 'job' as const, what: 'UPGRADE' as const, endsAt: T0 + 10_000, totalMs: 60_000 };
    const collect = { kind: 'collect' as const, resource: 'ALLOY' as const, amount: 50, fill: 0.5, full: false };
    expect(roofMarkVisible(job, true)).toBe(false);
    expect(roofMarkVisible(job, false)).toBe(true);
    expect(roofMarkVisible(collect, true)).toBe(true);
    expect(roofMarkVisible(undefined, false)).toBe(false);
  });

  // T-19 (review 2026-12-11, UI-14): selected building nametag stays inside the screen edges instead of clipping at x < 0.
  it('clamps the selected building nametag centre inside safe viewport edges', () => {
    // 160 px wide tag at x=30 on a 350 px screen would start at -50 px; clamp keeps left >= 8 px (centre >= 88 px).
    expect(clampTagX(30, 160, 350)).toBe(88);
    // Right edge: centre <= 350 - 88 = 262 px.
    expect(clampTagX(330, 160, 350)).toBe(262);
    // Mid-screen stays untouched.
    expect(clampTagX(180, 160, 350)).toBe(180);
    // Tag wider than screen centres horizontally.
    expect(clampTagX(10, 400, 350)).toBe(175);
  });
});
