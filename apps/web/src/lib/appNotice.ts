import { z } from 'zod';

/**
 * THE ANDROID APP'S IMPORTANT NOTICE, WRITTEN DOWN PER DEVICE (owner 2026-12-18, K-7 revised).
 *
 * Accepting it is what starts the Meta SDK, so the record is versioned like `consent.ts`:
 * when the terms or the privacy policy change what a player agrees to, raise the version
 * and every device sees the notice once more. Storage may throw; then the notice simply
 * asks again next launch.
 */
export const APP_NOTICE_STORAGE_KEY = 'astera.appNotice';

/** Raise this whenever the terms or the privacy policy change what was agreed to. */
export const APP_NOTICE_VERSION = 1;

const recordSchema = z.object({ version: z.number().int(), at: z.string() });

export function appNoticeAccepted(): boolean {
  try {
    const parsed = recordSchema.safeParse(JSON.parse(localStorage.getItem(APP_NOTICE_STORAGE_KEY) ?? 'null'));
    return parsed.success && parsed.data.version === APP_NOTICE_VERSION;
  } catch {
    return false;
  }
}

export function recordAppNotice(now: Date = new Date()): void {
  try {
    localStorage.setItem(APP_NOTICE_STORAGE_KEY, JSON.stringify({ version: APP_NOTICE_VERSION, at: now.toISOString() }));
  } catch { /* Not remembered: the notice asks again next launch. */ }
}
