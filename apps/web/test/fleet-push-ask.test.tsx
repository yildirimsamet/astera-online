import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/i18n/index.js';

/** THE FIRST FLEET ASKS FOR THE PHONE'S PERMISSION (owner 2026-12-21): once, right after it leaves. */
const push = vi.hoisted(() => ({ available: true, connect: vi.fn() }));
vi.mock('../src/platform/push.js', () => ({ pushAvailable: () => push.available, connectPush: push.connect }));
const phone = vi.hoisted(() => ({ display: 'prompt' }));
vi.mock('../src/platform/localNotifications.js', () => ({ usePhonePermission: () => phone }));
const api = vi.hoisted(() => ({ marker: 'api' }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
const { FleetPushAsk } = await import('../src/v2base/FleetPushAsk.js');

beforeEach(() => { localStorage.clear(); push.available = true; phone.display = 'prompt'; push.connect.mockReset().mockResolvedValue('on'); });
afterEach(() => { vi.clearAllMocks(); });
const ask = () => { const onClose = vi.fn(); return { onClose, ...render(<FleetPushAsk onClose={onClose} />) }; };

describe('the ask after a launch', () => {
  it('says why it matters: the fleet waits only five minutes for the order', () => {
    ask();
    expect(screen.getByRole('dialog')).toHaveTextContent(/5 minutes/);
  });

  it('asks the phone only on the yes, then closes', async () => {
    const { onClose } = ask();
    expect(push.connect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Notify me' }));
    expect(push.connect).toHaveBeenCalledOnce();
    expect(push.connect).toHaveBeenCalledWith(api, expect.objectContaining({ ask: true, locale: 'en' }));
    await waitFor(() => { expect(onClose).toHaveBeenCalledOnce(); });
  });

  it('takes "Not now" without asking the phone, and never comes back', () => {
    const first = ask();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(first.onClose).toHaveBeenCalledOnce();
    expect(push.connect).not.toHaveBeenCalled();
    first.unmount();
    ask();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('comes once even if the app is closed on it', () => {
    ask().unmount();
    ask();
    expect(screen.queryByRole('dialog')).toBeNull();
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

  it('stays away where push does not reach: the web, and a shell without it', () => {
    push.available = false;
    ask();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is shown by the galaxy once a base fleet has left', () => {
    const source = readFileSync(resolve(__dirname, '../src/screens/GalaxyView.tsx'), 'utf8');
    expect(source).toContain('onLaunched={() => { close(); setFleetLeft(true); }}');
    expect(source).toContain('{fleetLeft && <FleetPushAsk onClose={() => { setFleetLeft(false); }} />}');
  });
});
