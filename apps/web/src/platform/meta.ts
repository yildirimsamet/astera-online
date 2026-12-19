import { Capacitor, registerPlugin } from '@capacitor/core';
import { runtime } from './runtime.js';

/**
 * META ANDROID APP EVENTS ADAPTER (owner 2026-12-18, K-6 & K-7 revised).
 *
 * Completely silent on web. On Android the SDK starts only when the app's Important notice
 * has been accepted (`shell/AppNotice.tsx` calls `start`), so the install event Meta matches
 * to a campaign carries the Advertising ID wherever Google's consent check allows ads. It
 * forwards standard non-purchase app events and provides `fbAnonId` so RevenueCat can forward
 * verified Google Play IAP `Purchase` events server-side to Meta Ads without double-counting.
 */
export interface AsteraMetaBridge {
  getAttributionIds: () => Promise<{ fbAnonId: string | null; adTrackingEnabled: boolean }>;
  setAdTrackingEnabled: (options: { enabled: boolean }) => Promise<void>;
  logEvent: (options: { name: string; params?: Record<string, string> }) => Promise<void>;
  start: (options: { adTracking: boolean }) => Promise<void>;
}

const nativePlugin = registerPlugin<AsteraMetaBridge>('AsteraMeta');

export interface NativeMeta {
  available: () => boolean;
  getAttributionIds: () => Promise<{ fbAnonId: string | null; adTrackingEnabled: boolean }>;
  setAdTrackingEnabled: (enabled: boolean) => Promise<void>;
  /** Starts the SDK after the Important notice; the Advertising ID follows consent unless Settings chose. */
  start: (canRequestAds: boolean) => Promise<void>;
  /** Syncs Meta GAID collection with UMP consent unless the player explicitly opted out in Settings. */
  syncFromConsent: (canRequestAds: boolean) => Promise<void>;
  readAdTrackingPreference: () => boolean;
  logRegistration: () => Promise<void>;
  logTutorialComplete: () => Promise<void>;
  logInitiatedCheckout: (itemId: string) => Promise<void>;
}

const META_TRACKING_KEY = 'astera.meta.adTracking.v1';
const META_TUTORIAL_KEY = 'astera.meta.tutorialDone.v1';

const readStored = (): '0' | '1' | null => {
  try {
    const val = localStorage.getItem(META_TRACKING_KEY);
    return val === '0' || val === '1' ? val : null;
  } catch {
    return null;
  }
};

const writeStored = (enabled: boolean): void => {
  try { localStorage.setItem(META_TRACKING_KEY, enabled ? '1' : '0'); } catch { /* ignore */ }
};

const readTutorialLogged = (): boolean => {
  try { return localStorage.getItem(META_TUTORIAL_KEY) === '1'; } catch { return false; }
};

const writeTutorialLogged = (): void => {
  try { localStorage.setItem(META_TUTORIAL_KEY, '1'); } catch { /* ignore */ }
};

export function createNativeMeta(bridge: AsteraMetaBridge = nativePlugin): NativeMeta {
  // An older app reached by OTA may lack the Meta plugin: then there is no Meta at all (review 2026-12-19).
  const isAndroid = (): boolean => runtime() === 'android' && Capacitor.isPluginAvailable('AsteraMeta');
  /** The last consent answer this launch; the Settings row shows what is actually in effect. */
  let consented = false;
  const effective = (canRequestAds: boolean): boolean => {
    const stored = readStored();
    return stored === null ? canRequestAds : stored === '1';
  };

  const setAdTrackingEnabled = async (enabled: boolean): Promise<void> => {
    if (!isAndroid()) return;
    writeStored(enabled);
    await bridge.setAdTrackingEnabled({ enabled }).catch(() => undefined);
  };

  return {
    available: isAndroid,

    async getAttributionIds() {
      if (!isAndroid()) return { fbAnonId: null, adTrackingEnabled: false };
      try {
        return await bridge.getAttributionIds();
      } catch {
        return { fbAnonId: null, adTrackingEnabled: false };
      }
    },

    setAdTrackingEnabled,

    async start(canRequestAds: boolean) {
      if (!isAndroid()) return;
      consented = canRequestAds;
      await bridge.start({ adTracking: effective(canRequestAds) }).catch(() => undefined);
    },

    async syncFromConsent(canRequestAds: boolean) {
      if (!isAndroid()) return;
      consented = canRequestAds;
      if (readStored() === '0') return;
      await bridge.setAdTrackingEnabled({ enabled: canRequestAds }).catch(() => undefined);
    },

    readAdTrackingPreference: () => effective(consented),

    async logRegistration() {
      if (!isAndroid()) return;
      await bridge.logEvent({ name: 'fb_mobile_complete_registration' }).catch(() => undefined);
    },

    async logTutorialComplete() {
      if (!isAndroid() || readTutorialLogged()) return;
      writeTutorialLogged();
      await bridge.logEvent({ name: 'fb_mobile_tutorial_completion' }).catch(() => undefined);
    },

    async logInitiatedCheckout(itemId: string) {
      if (!isAndroid()) return;
      await bridge.logEvent({
        name: 'fb_mobile_initiated_checkout',
        params: { fb_content_id: itemId },
      }).catch(() => undefined);
    },
  };
}

export const nativeMeta = createNativeMeta();
