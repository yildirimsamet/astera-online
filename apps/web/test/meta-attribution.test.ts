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
      start: vi.fn(),
    };
    const meta = createNativeMeta(plugin);
    expect(meta.available()).toBe(false);
    expect(await meta.getAttributionIds()).toEqual({ fbAnonId: null, adTrackingEnabled: false });
    await meta.setAdTrackingEnabled(true);
    await meta.logRegistration();
    await meta.logTutorialComplete();
    await meta.logInitiatedCheckout('gems-500');
    await meta.start(true);
    expect(plugin.start).not.toHaveBeenCalled();
    expect(plugin.getAttributionIds).not.toHaveBeenCalled();
    expect(plugin.setAdTrackingEnabled).not.toHaveBeenCalled();
    expect(plugin.logEvent).not.toHaveBeenCalled();
  });

  it('stays silent in an older Android app that has no Meta plugin (review 2026-12-19)', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true);
    vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(false);
    const plugin = { getAttributionIds: vi.fn(), setAdTrackingEnabled: vi.fn(), logEvent: vi.fn(), start: vi.fn() };
    const meta = createNativeMeta(plugin);
    expect(meta.available()).toBe(false);
    await meta.start(true);
    await meta.setAdTrackingEnabled(true);
    await meta.logRegistration();
    expect(plugin.start).not.toHaveBeenCalled();
    expect(plugin.setAdTrackingEnabled).not.toHaveBeenCalled();
    expect(plugin.logEvent).not.toHaveBeenCalled();
  });

  it('forwards standard Android app events and attribution IDs on Android', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true);
    const plugin = {
      getAttributionIds: vi.fn(() => Promise.resolve({ fbAnonId: 'fb-anon-123', adTrackingEnabled: false })),
      setAdTrackingEnabled: vi.fn(() => Promise.resolve()),
      logEvent: vi.fn(() => Promise.resolve()),
      start: vi.fn(() => Promise.resolve()),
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
    vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true);
    const plugin = {
      getAttributionIds: vi.fn(),
      setAdTrackingEnabled: vi.fn(() => Promise.resolve()),
      logEvent: vi.fn(),
      start: vi.fn(() => Promise.resolve()),
    };
    const meta = createNativeMeta(plugin);
    await meta.setAdTrackingEnabled(false);
    expect(meta.readAdTrackingPreference()).toBe(false);
    plugin.setAdTrackingEnabled.mockClear();

    await meta.syncFromConsent(true);
    expect(plugin.setAdTrackingEnabled).not.toHaveBeenCalled();
  });

  /**
   * Owner 2026-12-18 (K-7 revised): the SDK starts once the app's Important notice is accepted,
   * and the Advertising ID goes with the very first launch event wherever Google's consent check
   * allows ads — the install is what Meta matches to the campaign.
   */
  describe('start after the Important notice', () => {
    const android = () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
      vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true);
      return {
        getAttributionIds: vi.fn(),
        setAdTrackingEnabled: vi.fn(() => Promise.resolve()),
        logEvent: vi.fn(),
        start: vi.fn(() => Promise.resolve()),
      };
    };

    it('starts with the Advertising ID on where consent allows ads and the player made no choice', async () => {
      const plugin = android();
      const meta = createNativeMeta(plugin);
      expect(meta.readAdTrackingPreference()).toBe(false);
      await meta.start(true);
      expect(plugin.start).toHaveBeenCalledWith({ adTracking: true });
      expect(meta.readAdTrackingPreference()).toBe(true);
    });

    it('starts without the Advertising ID where consent refuses ads', async () => {
      const plugin = android();
      const meta = createNativeMeta(plugin);
      await meta.start(false);
      expect(plugin.start).toHaveBeenCalledWith({ adTracking: false });
      expect(meta.readAdTrackingPreference()).toBe(false);
    });

    it('keeps the Settings choice over the consent answer, both ways', async () => {
      const plugin = android();
      const meta = createNativeMeta(plugin);
      await meta.setAdTrackingEnabled(false);
      await meta.start(true);
      expect(plugin.start).toHaveBeenLastCalledWith({ adTracking: false });
      await meta.setAdTrackingEnabled(true);
      await meta.start(false);
      expect(plugin.start).toHaveBeenLastCalledWith({ adTracking: true });
    });

    it('never throws when the bridge is missing', async () => {
      const plugin = android();
      plugin.start.mockImplementation(() => Promise.reject(new Error('not implemented')));
      await expect(createNativeMeta(plugin).start(true)).resolves.toBeUndefined();
    });
  });
});
