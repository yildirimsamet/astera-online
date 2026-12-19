import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { capabilities, resolveCapabilities, runtime } from '../src/platform/runtime.js';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('one platform boundary for web, PWA, Android and iOS', () => {
  it('keeps an installed PWA in the web platform', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web');
    expect(runtime()).toBe('web');
    expect(capabilities()).toMatchObject({ pwaInstall: true, browserFullscreen: true, webCheckout: true, webAds: true, webAnalytics: true });
  });

  it.each(['android', 'ios'])('uses the real native bridge for %s, even with a web development build', platform => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(platform);
    expect(runtime()).toBe(platform);
    expect(capabilities()).toMatchObject({ pwaInstall: false, browserFullscreen: false, webCheckout: false, webAds: false, webAnalytics: false });
  });

  it('fails closed for an unrecognised native runtime instead of treating it as a browser', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('future-platform');
    expect(runtime()).toBe('unsupported-native');
    expect(capabilities().webCheckout).toBe(false);
  });

  it.each(['native-local', 'native-staging', 'native-production'])('does not enable web services when a %s bundle opens in a browser', target => {
    expect(resolveCapabilities('web', target)).toMatchObject({ pwaInstall: false, browserFullscreen: false, webCheckout: false, webAds: false, webAnalytics: false });
  });

  it('does not enable store billing just because a native bridge exists', () => {
    for (const platform of ['web', 'android', 'ios', 'unsupported-native'] as const) {
      expect(resolveCapabilities(platform, 'native-production')).toMatchObject({ storeBilling: false });
    }
  });

  it('enables store billing in the Android app only when a RevenueCat Google key is configured', () => {
    expect(resolveCapabilities('android', 'native-production', { revenueCatKey: 'goog_live_abc123' })).toMatchObject({
      storeBilling: true,
      shopAvailable: true,
      webCheckout: false,
    });
    expect(resolveCapabilities('web', 'web', { revenueCatKey: 'goog_live_abc123' })).toMatchObject({
      storeBilling: false,
      shopAvailable: true,
      webCheckout: true,
    });
    expect(resolveCapabilities('ios', 'native-production', { revenueCatKey: 'goog_live_abc123' })).toMatchObject({
      storeBilling: false,
      shopAvailable: false,
    });
  });

  it('keeps the store closed in an older app that has no billing plugin, whatever key the bundle carries (review 2026-12-19)', () => {
    expect(resolveCapabilities('android', 'native-production', { revenueCatKey: 'goog_live_abc123', billingPlugin: false })).toMatchObject({
      storeBilling: false,
      shopAvailable: false,
    });
  });

  it('offers rewarded ads in the Android app only, hidden on the web (owner 2026-11-10)', () => {
    expect(resolveCapabilities('android', 'native-production').nativeRewardedAds).toBe(true);
    for (const platform of ['web', 'ios', 'unsupported-native'] as const) {
      expect(resolveCapabilities(platform, 'native-production').nativeRewardedAds).toBe(false);
    }
    expect(resolveCapabilities('web', 'web').nativeRewardedAds).toBe(false);
  });

  it('sends paid raid alerts by push in the Android app only (owner 2026-10-31)', () => {
    expect(resolveCapabilities('android', 'native-production').nativePush).toBe(true);
    for (const platform of ['web', 'ios', 'unsupported-native'] as const) {
      expect(resolveCapabilities(platform, 'native-production').nativePush).toBe(false);
    }
  });

  it('opens the Notification Center and its free phone alerts in the Android app only (owner 2026-10-30)', () => {
    expect(resolveCapabilities('android', 'native-production')).toMatchObject({ notificationCenter: true, localNotifications: true });
    for (const platform of ['web', 'ios', 'unsupported-native'] as const) {
      expect(resolveCapabilities(platform, 'native-production').localNotifications).toBe(false);
    }
    for (const platform of ['web', 'ios', 'unsupported-native'] as const) {
      expect(resolveCapabilities(platform, 'native-production').notificationCenter).toBe(false);
    }
    expect(resolveCapabilities('web', 'web').notificationCenter).toBe(false);
  });

  it('does not open web services with an invalid build target', () => {
    expect(resolveCapabilities('web', 'typo')).toMatchObject({ webCheckout: false, webAds: false });
  });
});
