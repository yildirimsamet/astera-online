import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/i18n/index.js';
import { newVisit, type AskMoment } from '../src/lib/pushAsk.js';

/** THE GAME ASKS BEFORE THE PHONE DOES (owner 2026-12-24): at a moment that shows why, and "Not now" costs nothing. */
const push = vi.hoisted(() => ({ available: true, connect: vi.fn() }));
vi.mock('../src/platform/push.js', () => ({ pushAvailable: () => push.available, connectPush: push.connect }));
const phone = vi.hoisted(() => ({ display: 'prompt' }));
vi.mock('../src/platform/localNotifications.js', () => ({ usePhonePermission: () => phone }));
const api = vi.hoisted(() => ({ marker: 'api' }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
const gift = vi.hoisted((): { welcome: { box: number | null; readyAt: Date | null } | null } => ({ welcome: null }));
vi.mock('../src/api/queries.js', () => ({ useWelcome: (enabled: boolean) => ({ data: enabled ? { welcome: gift.welcome } : undefined }) }));
const observe = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/playerAnalytics/runtime.js', () => ({ observe }));
const { PushAsk } = await import('../src/v2base/PushAsk.js');

beforeEach(() => {
  localStorage.clear(); newVisit(); gift.welcome = null;
  push.available = true; phone.display = 'prompt'; push.connect.mockReset().mockResolvedValue('on');
});
afterEach(() => { vi.clearAllMocks(); });
const ask = (moment: AskMoment | null = 'fleet') => { const onClose = vi.fn(); return { onClose, ...render(<PushAsk moment={moment} onClose={onClose} />) }; };

describe('the ask', () => {
  it.each([
    ['welcome', /while you are away/],
    ['job', /when it is done/],
    ['fleet', /10 minutes/],
    ['raided', /Radar Station/],
  ] as const)('at %s says why it matters then, and when it stays quiet', (moment, why) => {
    ask(moment);
    expect(screen.getByRole('dialog')).toHaveTextContent(why);
    expect(screen.getByRole('dialog')).toHaveTextContent(/23:00/);
  });

  /** Android keeps the page alive for days: coming back to it is a new visit, a glance at another app is not. */
  it('asks its next moment when the player comes back after half an hour, and not after a glance away', () => {
    const go = (hidden: boolean) => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' }); fireEvent(document, new Event('visibilitychange')); };
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const first = ask('welcome');
      fireEvent.click(screen.getByRole('button', { name: /not now/i }));
      go(true); vi.setSystemTime(Date.now() + 5 * 60_000); go(false);
      first.rerender(<PushAsk moment="raided" />);
      expect(screen.queryByRole('dialog')).toBeNull();
      go(true); vi.setSystemTime(Date.now() + 31 * 60_000); go(false);
      first.rerender(<PushAsk moment="raided" />);
      expect(screen.getByRole('dialog')).toHaveTextContent(/Radar Station/);
    } finally { vi.useRealTimers(); go(false); }
  });

  it('after the first gift names the hours to the next one', () => {
    gift.welcome = { box: 2, readyAt: new Date(Date.now() + 20 * 3_600_000 - 5_000) };
    ask('welcome');
    expect(screen.getByRole('dialog')).toHaveTextContent(/next gift is ready in 20 hours/);
  });

  it('asks the phone only on the yes, says which moment won it, then closes', async () => {
    const { onClose } = ask('job');
    expect(push.connect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Notify me' }));
    expect(push.connect).toHaveBeenCalledOnce();
    expect(push.connect).toHaveBeenCalledWith(api, expect.objectContaining({ ask: true, locale: 'en', moment: 'job' }));
    await waitFor(() => { expect(onClose).toHaveBeenCalledOnce(); });
  });

  it('takes "Not now" without spending the phone’s own question, counts it, and does not come back for that moment', () => {
    const first = ask('raided');
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(first.onClose).toHaveBeenCalledOnce();
    expect(push.connect).not.toHaveBeenCalled();
    expect(observe).toHaveBeenCalledWith('alert_permission', { code: 'dismissed', variant: 'push', subject: 'raided' }, 'live');
    first.unmount();
    newVisit();
    ask('raided');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('comes once for a moment even if the app is closed on it', () => {
    ask().unmount();
    newVisit();
    ask();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays open when its moment passes behind it', () => {
    const view = ask('job');
    view.rerender(<PushAsk moment={null} onClose={view.onClose} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it.each(['granted', 'denied', 'unknown'])('stays away while the phone answers %s, and keeps its one time', (display) => {
    phone.display = display;
    const first = ask();
    expect(screen.queryByRole('dialog')).toBeNull();
    first.unmount();
    phone.display = 'prompt';
    ask();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('stays away where push does not reach (the web, a shell without it) and when there is no moment', () => {
    push.available = false;
    ask().unmount();
    push.available = true;
    ask(null);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is mounted by the galaxy for a launched fleet and by the base for its own moments', () => {
    const source = (path: string) => readFileSync(resolve(__dirname, '../src', path), 'utf8');
    expect(source('screens/GalaxyView.tsx')).toContain('onLaunched={() => { close(); setFleetLeft(true); }}');
    expect(source('screens/GalaxyView.tsx')).toContain("<PushAsk moment={fleetLeft ? 'fleet' : null}");
    expect(source('v2base/V2Shell.tsx')).toContain('<PushAsk moment={askFor}');
  });
});
