import { act, render, waitFor } from '@testing-library/react';
import { starterBase } from '@astera/rules/base2d';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LocalAlertSync } from '../src/shell/LocalAlertSync.js';

/** The shell keeps the phone's queue alerts equal to the queues, and clears them when switched off. */
const caps = { localNotifications: true };
vi.mock('../src/platform/runtime.js', () => ({ capabilities: () => caps }));
const settings = { enabled: true, prefs: { build: true, research: true, ships: true, fleet: true, remind: true } };
const permission = { display: 'granted', exact: 'granted' };
const sync = vi.fn<(plan: readonly { key: string; at: number }[], lang: string) => Promise<void>>(() => Promise.resolve());
vi.mock('../src/platform/localNotifications.js', () => ({
  useLocalAlertSettings: () => settings,
  usePhonePermission: () => permission,
  syncLocalAlerts: (plan: readonly { key: string; at: number }[], _text: unknown, lang: string) => sync(plan, lang),
}));
/** Midday on the phone: nothing below falls in the quiet hours by accident. */
const NOON = vi.hoisted(() => new Date(2026, 11, 24, 12).getTime());
const soon = new Date(NOON + 10 * 60_000);
vi.mock('../src/api/world.js', () => ({
  useWorld: () => ({ worlds: [{ planet: { id: 'home', name: 'Earth' }, queues: { CONSTRUCTION: [{ id: 'c1', kind: 'BUILDING', subject: 'RADAR', finishesAt: soon }], YARD: [] }, researchQueue: [] }] }),
}));
const gift: { welcome: { box: number | null; readyAt: Date | null } | null } = { welcome: null };
vi.mock('../src/api/queries.js', () => ({ usePending: () => ({ data: { pending: [] } }), useWelcome: (enabled: boolean) => ({ data: enabled ? gift : undefined }) }));
const activity = { active: true, listeners: new Set<() => void>() };
vi.mock('../src/platform/activity.js', () => ({
  isAppActive: () => activity.active,
  watchAppActivity: (listener: () => void) => { activity.listeners.add(listener); return () => { activity.listeners.delete(listener); }; },
}));
const setActive = (active: boolean): void => { act(() => { activity.active = active; for (const listener of activity.listeners) listener(); }); };
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: NOON }); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); gift.welcome = null; settings.prefs.remind = true; activity.active = true; sync.mockClear(); caps.localNotifications = true; settings.enabled = true; permission.display = 'granted'; });

it('schedules the running orders on the phone', async () => {
  render(<LocalAlertSync />);
  await waitFor(() => { expect(sync).toHaveBeenCalled(); });
  expect(sync.mock.calls[0]?.[0].map(alert => alert.key)).toEqual(['build:c1']);
  expect(sync.mock.calls[0]?.[1]).toBe('en');
});

it('clears them when the phone settings take the permission away', async () => {
  permission.display = 'denied';
  render(<LocalAlertSync />);
  await waitFor(() => { expect(sync).toHaveBeenCalledWith([], 'en'); });
});

it('waits, rather than clearing, while the permission has not been read yet', () => {
  permission.display = 'unknown';
  render(<LocalAlertSync />);
  expect(sync).not.toHaveBeenCalled();
});

it('clears them once the player turns the alerts off', async () => {
  settings.enabled = false;
  render(<LocalAlertSync />);
  await waitFor(() => { expect(sync).toHaveBeenCalledWith([], 'en'); });
});

it('does nothing where the phone alerts do not exist', () => {
  caps.localNotifications = false;
  render(<LocalAlertSync />);
  expect(sync).not.toHaveBeenCalled();
});

/** v2 (owner 2026-12-21): the base's own queues, not the old world's. */
const NOW = NOON;
/** The queues' alerts, without the reminders beside them. */
const jobs = (plan: readonly { key: string }[] | undefined) => (plan ?? []).map(alert => alert.key).filter(key => !key.startsWith('remind:'));
const reminders = (): Record<string, number> => Object.fromEntries((sync.mock.lastCall?.[0] ?? []).filter(alert => alert.key.startsWith('remind:home:')).map(alert => [alert.key.slice('remind:home:'.length), alert.at]));
const baseView = (upgradeInMs: number) => {
  const doc = starterBase(NOW);
  const [first, ...rest] = doc.econ.buildings;
  return { planetId: 'home', doc: { ...doc, econ: { ...doc.econ, buildings: [{ ...first!, upgradeEndsAt: NOW + upgradeInMs }, ...rest] } } };
};

it('schedules the base’s queues in v2 and leaves the old world’s out', async () => {
  const base = baseView(30 * 60_000);
  render(<LocalAlertSync v2 base={base} />);
  await waitFor(() => { expect(sync).toHaveBeenCalled(); });
  expect(jobs(sync.mock.calls[0]?.[0])).toEqual([`build:home:${base.doc.econ.buildings[0]!.id}`]);
});

it('waits, rather than clearing, while the v2 base has not been read yet', () => {
  render(<LocalAlertSync v2 base={undefined} />);
  expect(sync).not.toHaveBeenCalled();
});

it('stays quiet about what ends within two minutes while the player is in the game, and sets it as they leave', async () => {
  const base = baseView(60_000);
  render(<LocalAlertSync v2 base={base} />);
  await waitFor(() => { expect(sync).toHaveBeenCalled(); });
  expect(jobs(sync.mock.lastCall?.[0])).toEqual([]);
  setActive(false);
  await waitFor(() => { expect(jobs(sync.mock.lastCall?.[0])).toEqual([`build:home:${base.doc.econ.buildings[0]!.id}`]); });
  setActive(true);
  await waitFor(() => { expect(jobs(sync.mock.lastCall?.[0])).toEqual([]); });
});

/** What brings a player back (owner 2026-12-24), `reminders.test.ts` holds the rule. */
const MIN = 60_000;
const idleBase = { planetId: 'home', doc: starterBase(NOW) };

it('sets the reminders of a v2 base as its player leaves, the next gift among them', async () => {
  gift.welcome = { box: 2, readyAt: new Date(NOW + 20 * 60 * MIN) };
  render(<LocalAlertSync v2 base={idleBase} />);
  setActive(false);
  // 45 minutes after noon; 20 hours after it is 08:00 the next day.
  await waitFor(() => { expect(reminders()).toMatchObject({ idle: NOW + 45 * MIN, gift: NOW + 20 * 60 * MIN, day3: NOW + 3 * 1440 * MIN, day7: NOW + 7 * 1440 * MIN }); });
});

it('keeps them set while the game is open too, never sooner than the player could leave: a phone may close it unasked', async () => {
  vi.setSystemTime(NOW + 3 * MIN);
  render(<LocalAlertSync v2 base={idleBase} />);
  await waitFor(() => { expect(reminders().idle).toBe(NOW + 55 * MIN); });
});

it('does not repeat the idle drones the same day once they rang', async () => {
  const first = render(<LocalAlertSync v2 base={idleBase} />);
  setActive(false);
  await waitFor(() => { expect(reminders().idle).toBe(NOW + 45 * MIN); });
  first.unmount();
  vi.setSystemTime(NOW + 120 * MIN);
  render(<LocalAlertSync v2 base={idleBase} />);
  await waitFor(() => { expect(reminders().day3).toBe(NOW + 120 * MIN + 3 * 1440 * MIN); });
  expect(reminders().idle).toBeUndefined();
});

it('sets none once the player switches the reminders off', async () => {
  settings.prefs.remind = false;
  render(<LocalAlertSync v2 base={idleBase} />);
  await waitFor(() => { expect(sync).toHaveBeenCalled(); });
  expect(reminders()).toEqual({});
});
