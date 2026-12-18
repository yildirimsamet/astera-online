import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNativeMeta } from '../src/platform/meta.js';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Android Meta App Events bridge (K-6, K-7)', () => {
  it('stays completely silent on the web', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web');
    const plugin = {
      getAttributionIds: vi.fn(),
      setAdTrackingEnabled: vi.fn(),
      logEvent: vi.fn(),
    };
    const meta = createNativeMeta(plugin);
    expect(meta.available()).toBe(false);
    expect(await meta.getAttributionIds()).toEqual({ fbAnonId: null, adTrackingEnabled: false });
    await meta.setAdTrackingEnabled(true);
    await meta.logRegistration();
    await meta.logTutorialComplete();
    await meta.logInitiatedCheckout('gems-500');
    expect(plugin.getAttributionIds).not.toHaveBeenCalled();
    expect(plugin.setAdTrackingEnabled).not.toHaveBeenCalled();
    expect(plugin.logEvent).not.toHaveBeenCalled();
  });

  it('forwards standard Android app events and attribution IDs on Android', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    const plugin = {
      getAttributionIds: vi.fn(() => Promise.resolve({ fbAnonId: 'fb-anon-123', adTrackingEnabled: false })),
      setAdTrackingEnabled: vi.fn(() => Promise.resolve()),
      logEvent: vi.fn(() => Promise.resolve()),
    };
    const meta = createNativeMeta(plugin);
    expect(meta.available()).toBe(true);
    expect(await meta.getAttributionIds()).toEqual({ fbAnonId: 'fb-anon-123', adTrackingEnabled: false });

    await meta.setAdTrackingEnabled(true);
    expect(plugin.setAdTrackingEnabled).toHaveBeenCalledWith({ enabled: true });

    await meta.logRegistration();
    await meta.logTutorialComplete();
    await meta.logTutorialComplete();
    await meta.logInitiatedCheckout('gems-500');
    expect(plugin.logEvent).toHaveBeenCalledTimes(3);
    expect(plugin.logEvent).toHaveBeenNthCalledWith(1, { name: 'fb_mobile_complete_registration' });
    expect(plugin.logEvent).toHaveBeenNthCalledWith(2, { name: 'fb_mobile_tutorial_completion' });
    expect(plugin.logEvent).toHaveBeenNthCalledWith(3, { name: 'fb_mobile_initiated_checkout', params: { fb_content_id: 'gems-500' } });
  });

  it('respects an explicit Settings opt-out when UMP sync runs', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    const plugin = {
      getAttributionIds: vi.fn(),
      setAdTrackingEnabled: vi.fn(() => Promise.resolve()),
      logEvent: vi.fn(),
    };
    const meta = createNativeMeta(plugin);
    await meta.setAdTrackingEnabled(false);
    expect(meta.readAdTrackingPreference()).toBe(false);
    plugin.setAdTrackingEnabled.mockClear();

    await meta.syncFromConsent(true);
    expect(plugin.setAdTrackingEnabled).not.toHaveBeenCalled();
  });
});
