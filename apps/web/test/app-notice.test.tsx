import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from '../src/i18n/index.js';
import { APP_NOTICE_STORAGE_KEY, APP_NOTICE_VERSION } from '../src/lib/appNotice.js';
import { AppNotice, type AppNoticeDeps } from '../src/shell/AppNotice.js';

/**
 * THE APP'S IMPORTANT NOTICE (owner 2026-12-18, K-7 revised).
 *
 * Meta Ads must learn which installs its campaigns brought, and the install is the very
 * first launch event. So the Android app opens with one notice — terms, privacy, Agree —
 * like Clash of Clans, and only after Agree does Google's consent check run and the Meta
 * SDK start, with the Advertising ID wherever that check allows ads.
 */
const deps = (over: Partial<AppNoticeDeps> = {}): AppNoticeDeps => ({
  available: () => true,
  consent: vi.fn(() => Promise.resolve({ canRequestAds: true })),
  start: vi.fn(() => Promise.resolve()),
  ...over,
});

beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage('tr');
});

afterEach(() => { localStorage.clear(); });

describe('the Important notice', () => {
  it('never shows outside the Android app, and starts nothing there', () => {
    const d = deps({ available: () => false });
    render(<AppNotice deps={d} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(d.consent).not.toHaveBeenCalled();
    expect(d.start).not.toHaveBeenCalled();
  });

  it('opens on the first launch with the terms, the privacy policy and one Agree, and starts nothing before Agree', () => {
    const d = deps();
    render(<AppNotice deps={d} />);
    const dialog = screen.getByRole('dialog', { name: 'Önemli bilgi' });
    expect(dialog).toHaveTextContent(/reklam kimliği/i);
    expect(screen.getByRole('link', { name: 'Kullanım Koşulları' })).toHaveAttribute('href', expect.stringMatching(/kullanim-kosullari\.html$/));
    expect(screen.getByRole('link', { name: 'Gizlilik Politikası' })).toHaveAttribute('href', expect.stringMatching(/gizlilik-politikasi\.html$/));
    expect(screen.getByRole('button', { name: 'Kabul et' })).toBeInTheDocument();
    expect(d.consent).not.toHaveBeenCalled();
    expect(d.start).not.toHaveBeenCalled();
  });

  it('on Agree remembers this version, asks the consent check, then starts Meta with its answer', async () => {
    const order: string[] = [];
    const d = deps({
      consent: vi.fn(() => { order.push('consent'); return Promise.resolve({ canRequestAds: false }); }),
      start: vi.fn((allowed: boolean) => { order.push(`start:${String(allowed)}`); return Promise.resolve(); }),
    });
    render(<AppNotice deps={d} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kabul et' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(JSON.parse(localStorage.getItem(APP_NOTICE_STORAGE_KEY) ?? 'null')).toMatchObject({ version: APP_NOTICE_VERSION });
    await waitFor(() => { expect(order).toEqual(['consent', 'start:false']); });
  });

  it('stays closed on later launches and starts Meta straight away', async () => {
    localStorage.setItem(APP_NOTICE_STORAGE_KEY, JSON.stringify({ version: APP_NOTICE_VERSION, at: '2026-12-18T10:00:00.000Z' }));
    const d = deps();
    render(<AppNotice deps={d} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => { expect(d.start).toHaveBeenCalledWith(true); });
    expect(d.start).toHaveBeenCalledTimes(1);
  });

  it('opens again when the terms change (an older version, or a damaged record)', () => {
    localStorage.setItem(APP_NOTICE_STORAGE_KEY, JSON.stringify({ version: APP_NOTICE_VERSION - 1, at: '2026-01-01T00:00:00.000Z' }));
    const { unmount } = render(<AppNotice deps={deps()} />);
    expect(screen.getByRole('dialog', { name: 'Önemli bilgi' })).toBeInTheDocument();
    unmount();
    localStorage.setItem(APP_NOTICE_STORAGE_KEY, '{broken');
    render(<AppNotice deps={deps()} />);
    expect(screen.getByRole('dialog', { name: 'Önemli bilgi' })).toBeInTheDocument();
  });

  it('starts Meta without the Advertising ID when the consent check fails', async () => {
    const d = deps({ consent: vi.fn(() => Promise.reject(new Error('offline'))) });
    render(<AppNotice deps={d} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Kabul et' }));
    await waitFor(() => { expect(d.start).toHaveBeenCalledWith(false); });
  });
});
