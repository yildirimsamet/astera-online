import { Capacitor, registerPlugin } from '@capacitor/core';
import { z } from 'zod';
import { nativeMeta } from './meta.js';
import { capabilities } from './runtime.js';

/**
 * THE ANDROID REWARDED-AD BRIDGE (`AsteraAdsPlugin.java`).
 *
 * The SDK is never started at app launch: `prepare` runs Google's consent check
 * and initialises the SDK the first time an offer is actually used. Nothing that
 * crosses this bridge is trusted to grant a reward — `earned` only decides whether
 * the client waits for the server's verdict.
 */
export interface AsteraAdsPlugin {
  prepare: () => Promise<unknown>;
  /** Google's consent check alone (form where required), without starting the ad SDK. */
  consent: () => Promise<unknown>;
  load: (input: { adUnitId: string }) => Promise<unknown>;
  show: (input: { adUnitId: string; userId: string; customData: string }) => Promise<unknown>;
  privacyOptions: () => Promise<unknown>;
}

export type AdFailureCode = 'UNAVAILABLE' | 'NO_FILL' | 'NOT_READY' | 'FAILED';

export class AdFailure extends Error {
  constructor(readonly code: AdFailureCode) {
    super(`Rewarded ad failed: ${code}`);
    this.name = 'AdFailure';
  }
}

const preparedSchema = z.object({ canRequestAds: z.boolean(), privacyOptionsRequired: z.boolean() });
export type AdsPrepared = z.infer<typeof preparedSchema>;
const shownSchema = z.object({ earned: z.boolean() });
const nativeError = z.object({ code: z.enum(['NO_FILL', 'NOT_READY', 'FAILED']) });

/**
 * Google's consent form tells us whether this player's region needs a way back to
 * the ad privacy choice (EEA, UK). That is only learnt on the first prepare, and
 * Settings must keep the way back on later launches before any ad is offered.
 */
const PRIVACY_KEY = 'astera.ads.privacy.v1';
const remember = (required: boolean): void => {
  try { localStorage.setItem(PRIVACY_KEY, required ? '1' : '0'); } catch { /* Storage may be blocked; the next prepare learns it again. */ }
};
const remembered = (): boolean => {
  try { return localStorage.getItem(PRIVACY_KEY) === '1'; } catch { return false; }
};

const failure = (error: unknown): AdFailure => {
  const parsed = nativeError.safeParse(error);
  return new AdFailure(parsed.success ? parsed.data.code : 'FAILED');
};

export interface NativeAds {
  available: () => boolean;
  prepare: () => Promise<AdsPrepared>;
  /** The Important notice's consent check: never throws, and "no ads" wherever it cannot be asked. */
  consent: () => Promise<AdsPrepared>;
  load: (adUnitId: string) => Promise<void>;
  show: (input: { adUnitId: string; userId: string; customData: string }) => Promise<{ earned: boolean }>;
  privacyOptions: () => Promise<void>;
  /** Settings shows "Ad privacy choices" only when the last consent check asked for it. */
  privacyRequired: () => boolean;
}

export function createNativeAds(plugin: AsteraAdsPlugin = registerPlugin<AsteraAdsPlugin>('AsteraAds')): NativeAds {
  const available = () => capabilities().nativeRewardedAds && Capacitor.isPluginAvailable('AsteraAds');
  let prepared: Promise<AdsPrepared> | null = null;
  const guard = () => { if (!available()) throw new AdFailure('UNAVAILABLE'); };
  return {
    available,
    prepare: () => {
      if (!available()) return Promise.reject(new AdFailure('UNAVAILABLE'));
      prepared ??= plugin.prepare().then((answer) => {
        const parsed = preparedSchema.parse(answer);
        remember(parsed.privacyOptionsRequired);
        void nativeMeta.syncFromConsent(parsed.canRequestAds);
        return parsed;
      }).catch((error: unknown) => {
        prepared = null;
        throw failure(error);
      });
      return prepared;
    },
    consent: async () => {
      const refused: AdsPrepared = { canRequestAds: false, privacyOptionsRequired: false };
      if (!available()) return refused;
      try {
        const parsed = preparedSchema.parse(await plugin.consent());
        remember(parsed.privacyOptionsRequired);
        return parsed;
      } catch {
        return refused;
      }
    },
    load: async (adUnitId) => {
      guard();
      await plugin.load({ adUnitId }).catch((error: unknown) => { throw failure(error); });
    },
    show: async (input) => {
      guard();
      const answer = await plugin.show(input).catch((error: unknown) => { throw failure(error); });
      const parsed = shownSchema.safeParse(answer);
      if (!parsed.success) throw new AdFailure('FAILED');
      return parsed.data;
    },
    privacyOptions: async () => {
      guard();
      await plugin.privacyOptions().catch((error: unknown) => { throw failure(error); });
    },
    privacyRequired: () => available() && remembered(),
  };
}

export const nativeAds = createNativeAds();
