import { registerPlugin } from '@capacitor/core';
import { runtime } from './runtime.js';

/**
 * META ANDROID APP EVENTS ADAPTER (owner 2026-12-18, K-6 & K-7).
 *
 * Completely silent on web. On Android, forwards standard non-purchase app events and
 * provides `fbAnonId` so RevenueCat can forward verified Google Play IAP `Purchase` events
 * server-side to Meta Ads without double-counting.
 */
export interface AsteraMetaBridge {
  getAttributionIds: () => Promise<{ fbAnonId: string | null; adTrackingEnabled: boolean }>;
  setAdTrackingEnabled: (options: { enabled: boolean }) => Promise<void>;
  logEvent: (options: { name: string; params?: Record<string, string> }) => Promise<void>;
}

const nativePlugin = registerPlugin<AsteraMetaBridge>('AsteraMeta');

export interface NativeMeta {
  available: () => boolean;
  getAttributionIds: () => Promise<{ fbAnonId: string | null; adTrackingEnabled: boolean }>;
  setAdTrackingEnabled: (enabled: boolean) => Promise<void>;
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
  const isAndroid = (): boolean => runtime() === 'android';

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

    async syncFromConsent(canRequestAds: boolean) {
      if (!isAndroid()) return;
      if (readStored() === '0') return;
      await bridge.setAdTrackingEnabled({ enabled: canRequestAds }).catch(() => undefined);
    },

    readAdTrackingPreference: () => readStored() === '1',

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
