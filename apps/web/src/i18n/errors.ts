import i18n from './index.js';
import { PAIR_RAIDS } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { en } from './locales/en/index.js';
import { moon as enMoon } from './locales/en/moon.js';
import { moonT } from './moon.js';
import { refusalKey } from '../v2base/names.js';
import { hullName, instrumentName } from './names.js';

/**
 * A REFUSAL, IN THE PLAYER'S LANGUAGE, WITH ITS FIGURES INTACT.
 *
 * Known codes and their params explain verified game rules in the active locale.
 * Unknown codes, JavaScript errors and incomplete older-server params use a
 * neutral localised message. Raw diagnostics cannot establish a safe next action
 * or a transaction's outcome and do not belong in player-facing copy.
 */

const CATALOGUE = en.errors;

/** The queue names a `QUEUE_FULL` refusal carries, as the screens call them. */
const QUEUE_NAME: Record<string, 'planet.queue.construction' | 'planet.queue.yard' | 'repairStation.queue'> = {
  construction: 'planet.queue.construction',
  yard: 'planet.queue.yard',
  repair: 'repairStation.queue',
};

/** The three entries that are not server codes. */
const NOT_A_CODE = new Set(['unknown', 'unreachable', 'streamFailed']);

const isKnown = (code: string): code is keyof typeof CATALOGUE =>
  Object.hasOwn(CATALOGUE, code) && !NOT_A_CODE.has(code);

type MoonErrorCode = keyof typeof enMoon.errors;
const isMoonError = (code: string): code is MoonErrorCode =>
  Object.hasOwn(enMoon.errors, code);

/**
 * NAMED THINGS ARRIVE AS IDS AND ARE RESOLVED HERE.
 *
 * `hull` and `instrument` are `DART` and `TELESCOPE` on the wire, because the
 * server has no business holding a Turkish name for a Wasp — `packages/rules` is
 * the shared source of truth and it is deliberately language-free. Resolving them
 * at the last moment is what lets one refusal read "Evde yeterli Atmaca yok" and
 * "Not enough Wasp at home" from the same payload.
 */
function resolve(params: Record<string, string | number>): Record<string, string | number> {
  const out = { ...params };
  if (typeof out.hull === 'string') out.hull = hullName(out.hull) ?? out.hull;
  if (typeof out.instrument === 'string') {
    out.instrument = instrumentName(out.instrument) ?? out.instrument;
  }
  // A full queue is named in words; the server sends its lower-cased id.
  if (typeof out.queue === 'string') {
    const lane = QUEUE_NAME[out.queue];
    if (lane) out.queue = i18n.t(lane);
  }
  return out;
}

/** The early quit's bans (owner 2026-12-08) and the day's limits: each ends at a time, like the personal raid cooldown. */
const TIMED = ['PERSONAL_RAID_COOLDOWN', 'FLEET_UPSET', 'TARGET_QUIT', 'TARGET_RAID_LIMIT', 'FRIENDLY_LIMIT', 'TARGET_FRIENDLY', 'CLAN_CEASEFIRE'] as const;
const isTimed = (code: string): code is (typeof TIMED)[number] => TIMED.some((timed) => timed === code);

/** A refusal that ends at a time, said with that time in the player's own clock; null for any other code and without one. */
export function timedRefusal(code: string, params?: Record<string, string | number>): string | null {
  const until = params?.until;
  const at = typeof until === 'string' ? Date.parse(until) : NaN;
  if (!isTimed(code) || !Number.isFinite(at)) return null;
  return i18n.t(`errors.${code}`, {
    ...(code === 'TARGET_RAID_LIMIT' ? { count: PAIR_RAIDS.limit, hours: PAIR_RAIDS.windowMs / 3_600_000 } : {}),
    until: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'medium' }).format(at),
  });
}

/**
 * @param err anything a mutation or a query can reject with.
 * @returns one sentence, ready to put in a toast.
 */
export function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'UNREACHABLE') return i18n.t('errors.unreachable');
    if (err.code === 'STREAM_FAILED') return i18n.t('errors.streamFailed');
    // OUT_OF_RANGE is shared with ships, probes and the Telescope: only the Gözcü's own refusal says Gözcü.
    if (isMoonError(err.code) && (err.code !== 'OUT_OF_RANGE' || err.params?.context === 'gozcu')) return moonT(`errors.${err.code}`);
    if (isTimed(err.code)) return timedRefusal(err.code, err.params) ?? i18n.t('errors.unknown');
    // F0.9: the window in the player's own clock, the day named on its start.
    if (err.code === 'MAINTENANCE_LANDING' || err.code === 'MAINTENANCE_IN_FLIGHT') {
      const from = typeof err.params?.startsAt === 'string' ? Date.parse(err.params.startsAt) : NaN;
      const to = typeof err.params?.endsAt === 'string' ? Date.parse(err.params.endsAt) : NaN;
      if (!Number.isFinite(from) || !Number.isFinite(to)) return i18n.t('errors.unknown');
      return i18n.t(`errors.${err.code}`, {
        from: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(from),
        to: new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' }).format(to),
      });
    }
    // A base's own refusals (owner 2026-12-03), where an old order meets one: a weapon launched at a shield.
    if (!isKnown(err.code) && refusalKey(err.code) !== 'OTHER') return i18n.t(`base2.refuse.${refusalKey(err.code)}`);
    if (isKnown(err.code)) {
      // `context` rides in with the params, so a code with two wordings — a
      // locked galaxy with or without a frontier to point at — resolves to
      // `SERVER_LOCKED_frontier` without a branch here.
      const message = i18n.t(`errors.${err.code}`, resolve(err.params ?? {}));
      return message.includes('{{') ? i18n.t('errors.unknown') : message;
    }
  }
  return i18n.t('errors.unknown');
}
