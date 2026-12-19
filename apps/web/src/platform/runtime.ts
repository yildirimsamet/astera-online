import { Capacitor } from '@capacitor/core';

export type Runtime = 'web' | 'android' | 'ios' | 'unsupported-native';

/** PWA display mode and user-agent never prove the presence of a native bridge. */
export function runtime(): Runtime {
  if (!Capacitor.isNativePlatform()) return 'web';
  const platform = Capacitor.getPlatform();
  return platform === 'android' || platform === 'ios' ? platform : 'unsupported-native';
}

export interface CapabilityOptions {
  /** RevenueCat Android public API key (`goog_...`); store billing stays closed without it. */
  revenueCatKey?: string;
  /** The app carries RevenueCat's native plugin; an older app reached by OTA may not (review 2026-12-19). */
  billingPlugin?: boolean;
}

const isGoogleRcKey = (key: string | undefined): boolean =>
  typeof key === 'string' && /^goog_[a-zA-Z0-9_-]{6,}$/.test(key.trim());

/** Build/runtime disagreement closes optional services, not the game itself. */
export function resolveCapabilities(platform: Runtime, buildTarget: string, options: CapabilityOptions = {}) {
  const web = platform === 'web' && buildTarget === 'web';
  const storeBilling = platform === 'android' && isGoogleRcKey(options.revenueCatKey) && options.billingPlugin !== false;
  return {
    pwaInstall: web,
    browserFullscreen: web,
    webCheckout: web,
    webAds: web,
    webAnalytics: web,
    thirdPartyEmbeds: web,
    // Android store billing opens only when a real RevenueCat Google key is configured.
    storeBilling,
    /** Either web checkout (Polar/Shopier) or Android store billing (RevenueCat/Play) is open. */
    shopAvailable: web || storeBilling,
    /** Rewarded ads (AdMob, Android app only; owner 2026-11-10). Never on the web. */
    nativeRewardedAds: platform === 'android',
    /** Free queue alerts scheduled on the phone (Bildirim Merkezi, decision 3). */
    localNotifications: platform === 'android',
    nativePush: platform === 'android',
    /** Bildirim Merkezi: Android first, never on the web (owner 2026-10-30). */
    notificationCenter: platform === 'android',
  };
}

/** Read on use so live-reload still honours its native host. Imports have no native calls. */
export const capabilities = () => resolveCapabilities(runtime(), import.meta.env.VITE_ASTERA_PLATFORM ?? 'web', {
  revenueCatKey: import.meta.env.VITE_REVENUECAT_ANDROID_KEY ?? '',
  billingPlugin: Capacitor.isPluginAvailable('Purchases'),
});
