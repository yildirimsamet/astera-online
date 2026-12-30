import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationView, PendingThread } from '../src/api/schemas.js';
import { ThreadFocus } from '../src/galaxy/FocusPanel.js';
import i18n from '../src/i18n/index.js';
import { flightTitle } from '../src/lib/flights.js';
import { describeNotification } from '../src/lib/notifications.js';
import { countdown } from '../src/lib/time.js';
import { RaidEnd } from '../src/v2base/RaidEnd.js';
import { fleetReport, outcomeOf } from '../src/v2base/outcome.js';

/**
 * THE ROCKET COMES HOME ALONE (owner 2026-12-29). Every ship lost, the cargo rocket still flies back: the timers, the
 * galaxy's card, the end screen and the news say it is the rocket, never "your fleet" with no ships in it.
 */
const LANGUAGES = ['tr', 'en', 'de', 'es', 'fr', 'ja'] as const;
const flight = (fleet: PendingThread['fleet'], leg: PendingThread['leg'] = 'return'): PendingThread => ({
  id: 'm1', kind: 'fleet', targetName: 'Vega', minutesRemaining: 5, arriveAt: new Date(Date.now() + 300_000), leg, fleet,
});
const landed = (ships: number, lootAlloy: number, from = 'Vega'): NotificationView => ({
  id: 'n', kind: 'fleet_returned', seen: false, at: new Date(0),
  payload: { trip: 'raid', ships, fromPlanetId: 'p', fromUsername: null, fromPlanetName: from, lootAlloy, lootCrystal: 0, lootDeuterium: 0 },
});
const nothing = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
const ship = { ship: 'SWARM' as const, level: 1, hpLost: 0 };

afterEach(async () => { await i18n.changeLanguage('en'); });

describe.each(LANGUAGES)('in %s', (lng) => {
  beforeEach(async () => { await i18n.changeLanguage(lng); });

  it('the timers name the rocket, and still the fleet when ships are with it', () => {
    const alone = flightTitle(flight({}));
    expect(alone).toBe(i18n.t('pendingStrip.rocketHome', { target: 'Vega' }));
    expect(alone).toContain('Vega');
    expect(alone).not.toBe(flightTitle(flight({ SWARM: 1 })));
    expect(flightTitle(flight({ SWARM: 1 }))).toBe(i18n.t('pendingStrip.fleetHome', { target: 'Vega' }));
  });

  /** A pirate fleet and an abandoned base are named by a noun, not a name: no words around them may need another form of it. */
  it('the timers and the news read right over a pirate fleet and an abandoned base', () => {
    const from = { tr: '(hedef: X)', en: 'from X', de: '(Ziel: X)', es: '(objetivo: X)', fr: '(cible : X)', ja: '（Xから）' }[lng];
    const timer = { tr: 'dönüyor · X', en: 'home from X', de: 'zurück · X', es: 'regresa · X', fr: 'revient · X', ja: 'Xから帰還中' }[lng];
    for (const target of [i18n.t('base2.pirate.name'), i18n.t('base2.neutral.name', { n: 19 })]) {
      expect(flightTitle({ ...flight({}), targetName: target })).toContain(timer.replace('X', target));
      expect(describeNotification(landed(0, 0, target), 0)).toContain(from.replace('X', target));
    }
  });

  it('the end screen counts down to the rocket, not to a fleet with loot', () => {
    const lost = <RaidEnd outcome={outcomeOf({ stars: 0, percent: 0, loot: nothing, trophies: -5 })} fleet={fleetReport([ship], [ship], [])} homeMs={65_000} onDone={vi.fn()} />;
    const { unmount } = render(lost);
    expect(screen.getByText(i18n.t('base2.live.rocketIn', { time: countdown(65_000) }))).toBeInTheDocument();
    unmount();
    render(<RaidEnd outcome={outcomeOf({ stars: 1, percent: 50, loot: { ...nothing, ALLOY: 9 }, trophies: 5 })} fleet={fleetReport([ship], [ship], [ship])} homeMs={65_000} onDone={vi.fn()} />);
    expect(screen.getByText(i18n.t('base2.live.homeIn', { time: countdown(65_000) }))).toBeInTheDocument();
  });

  it('the news says the rocket is home, with what it brought or with nothing', () => {
    const where = i18n.t('notifications.fleetFrom', { origin: 'Vega' });
    expect(describeNotification(landed(0, 0), 0)).toBe(i18n.t('notifications.rocketHomeEmpty', { where }));
    expect(describeNotification(landed(0, 900), 0)).toBe(i18n.t('notifications.rocketHomeLooted', { where, amount: '900' }));
    expect(describeNotification(landed(3, 0), 0)).toBe(i18n.t('notifications.fleetHomeEmpty', { where, count: 3 }));
  });
});

it('the galaxy\'s card for my rocket alone is headed as the rocket', () => {
  const card = (thread: PendingThread) => render(<ThreadFocus thread={thread} minutesRemaining={5} open onToggle={vi.fn()} onClose={vi.fn()} />);
  const { unmount } = card(flight({}));
  expect(screen.getByText(i18n.t('focus.contact.titleRocket'))).toBeInTheDocument();
  expect(screen.getByText(i18n.t('focus.contact.rocketAlone'))).toBeInTheDocument();
  for (const fleetWord of ['eyebrowFleetHome', 'craft', 'returning'] as const) expect(screen.queryByText(i18n.t(`focus.thread.${fleetWord}`))).toBeNull();
  unmount();
  card(flight({ SWARM: 2 }));
  expect(screen.getByText(i18n.t('focus.thread.eyebrowFleetHome'))).toBeInTheDocument();
});
