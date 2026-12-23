import { collectorsFullAt, type BaseDoc } from '@astera/rules/base2d';
import { localAlertId, type LocalAlert } from './localAlerts.js';

/**
 * WHAT BRINGS A PLAYER BACK (owner 2026-12-24). Beside the queues' own alerts a v2 base sets a few reminders on the phone as
 * its player leaves; each says something that is true of the base at that hour. Coming back plans them anew, so one that has
 * not rung is dropped. Nothing rings after the seventh day.
 */
export const REMINDER_KINDS = ['idle', 'full', 'gift', 'day3', 'day7'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
export const IDLE_AFTER_MS = 45 * MIN;
/** A job that ends this soon is the visit's first message, and the idle drones stay unsaid. */
const FIRST_NEWS_MS = 60 * MIN;

export interface ReminderInput {
  leftAt: number;
  planetId: string;
  doc: BaseDoc;
  /** When the queues' own alerts ring. */
  jobs: readonly number[];
  /** The welcome week's next box; null once the week is over, or while it is not known. */
  gift: { box: number; readyAt: number } | null;
  /** When the last "drones are idle" was set to ring. */
  idleRangAt: number | null;
}

export function planReminders({ leftAt, planetId, doc, jobs, gift, idleRangAt }: ReminderInput): LocalAlert[] {
  const out: LocalAlert[] = [];
  const add = (subject: ReminderKind, at: number, count?: number): void => {
    const key = `remind:${planetId}:${subject}`;
    out.push({ id: localAlertId(key), key, category: 'remind', at, subject, ...(count === undefined ? {} : { count }) });
  };
  const { econ } = doc;
  const working = econ.buildings.some((b) => (b.upgradeEndsAt ?? 0) > leftAt) || (econ.otherJobs ?? []).some((job) => job.endsAt > leftAt);
  const newsSoon = jobs.some((at) => at > leftAt && at <= leftAt + FIRST_NEWS_MS);
  const saidToday = idleRangAt !== null && idleRangAt <= leftAt && leftAt - idleRangAt < DAY;
  if (!working && !newsSoon && !saidToday) add('idle', leftAt + IDLE_AFTER_MS);
  const full = collectorsFullAt(econ);
  if (full !== null && full > leftAt) add('full', full);
  if (gift && gift.readyAt > leftAt) add('gift', gift.readyAt, gift.box);
  add('day3', leftAt + 3 * DAY);
  add('day7', leftAt + 7 * DAY);
  return out;
}

const WAKE_HOUR = 8;
const SLEEP_HOUR = 23;

/** The 08:00 that ends the night `at` falls in, on the phone's own clock; null by day. */
function morningOf(at: number): number | null {
  const day = new Date(at);
  if (day.getHours() >= WAKE_HOUR && day.getHours() < SLEEP_HOUR) return null;
  if (day.getHours() >= SLEEP_HOUR) day.setDate(day.getDate() + 1);
  return day.setHours(WAKE_HOUR, 0, 0, 0);
}

const NIGHT_ORDER: readonly string[] = ['gift', 'full', 'idle', 'day3', 'day7'] satisfies readonly ReminderKind[];

/**
 * QUIET FROM 23:00 TO 08:00 on the phone's own clock (owner 2026-12-24), as the server's pushes are. A night leaves one
 * message at 08:00: its one job in its own words, two or more as a count, or the first of its reminders when no job ended.
 */
export function foldNights(alerts: readonly LocalAlert[]): LocalAlert[] {
  const nights = new Map<number, LocalAlert[]>();
  const out: LocalAlert[] = [];
  for (const alert of alerts) {
    const morning = morningOf(alert.at);
    if (morning === null) out.push(alert);
    else nights.set(morning, [...(nights.get(morning) ?? []), alert]);
  }
  for (const [at, night] of nights) {
    const jobs = night.filter((a) => a.category !== 'remind');
    const [first] = jobs.length > 0 ? jobs : [...night].sort((a, b) => NIGHT_ORDER.indexOf(a.subject ?? '') - NIGHT_ORDER.indexOf(b.subject ?? ''));
    if (!first) continue;
    // The count is in the key: one more job tonight sets the message anew.
    const key = `night:${String(at)}:${String(jobs.length)}`;
    out.push(jobs.length > 1 ? { id: localAlertId(key), key, category: 'night', at, count: jobs.length } : { ...first, at });
  }
  return out.sort((a, b) => a.at - b.at);
}
