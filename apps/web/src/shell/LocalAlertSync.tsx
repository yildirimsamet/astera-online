import type { BaseDoc } from '@astera/rules/base2d';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { usePending, useWelcome } from '../api/queries.js';
import { useWorld } from '../api/world.js';
import { baseAlertWorld } from '../lib/baseAlerts.js';
import { clockOffset, serverNow } from '../lib/clock.js';
import { localAlertText } from '../lib/localAlertText.js';
import { planLocalAlerts } from '../lib/localAlerts.js';
import { foldNights, planReminders } from '../lib/reminders.js';
import { isAppActive, watchAppActivity } from '../platform/activity.js';
import { syncLocalAlerts, useLocalAlertSettings, usePhonePermission } from '../platform/localNotifications.js';
import { capabilities } from '../platform/runtime.js';

/** The phone fires on its own clock; rounding keeps a drifting offset from rescheduling every read. */
const onDevice = (serverMs: number): number => Math.round((serverMs - clockOffset()) / 10_000) * 10_000;

/** While the player is in the game, what ends this soon is seen there: early builds take seconds, and the phone would ring over each. */
const IN_GAME_LEAD_MS = 2 * 60_000;

/**
 * The reminders count from the leave. A phone may close the game without a word, so they stand while it is open too, counted
 * from the end of the running ten minutes and moved on with them.
 */
const IN_GAME_STEP_MS = 10 * 60_000;

/** When "your drones are idle" was last set to ring, for the one a day (`planReminders`). */
const IDLE_STORE = 'astera:idle-reminder-at';
function readIdleAt(): number | null {
  try { return Number(localStorage.getItem(IDLE_STORE)) || null; } catch { return null; }
}
function keepIdleAt(at: number | null): void {
  try {
    if (at === null) localStorage.removeItem(IDLE_STORE);
    else localStorage.setItem(IDLE_STORE, String(at));
  } catch { /* At worst it says it twice in a day. */ }
}

/**
 * KEEPS THE PHONE'S FREE QUEUE ALERTS EQUAL TO THE QUEUES (Bildirim Merkezi, decision 3).
 * Every read of the worlds or the flights re-plans; a cancelled or paused order simply drops
 * out of the plan and its alert is cancelled. Switched off — by the player, or by the phone
 * settings taking the permission away — the plan is empty. The text is worded in the game's
 * language, and a language change rewords what is already scheduled.
 *
 * In v2 (owner 2026-12-21) the queues are the base's own document; the old world's stay empty there. Beside them stand the
 * reminders that bring a player back, and the phone's night is one message in the morning (owner 2026-12-24, `reminders.ts`).
 */
export function LocalAlertSync({ v2 = false, base }: { v2?: boolean; base?: { planetId: string; doc: BaseDoc } | undefined }) {
  const { worlds } = useWorld();
  const pending = usePending().data?.pending;
  const settings = useLocalAlertSettings();
  const { display } = usePhonePermission();
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const inGame = useSyncExternalStore(watchAppActivity, isAppActive);
  const active = settings.enabled && display === 'granted';
  const gift = useWelcome(v2 && active).data?.welcome;
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!v2 || !inGame) return;
    const timer = window.setInterval(() => { setStep(n => n + 1); }, IN_GAME_STEP_MS);
    return () => { window.clearInterval(timer); };
  }, [v2, inGame]);
  useEffect(() => {
    if (!capabilities().localNotifications) return;
    // An unread permission or unread worlds is not "nothing to alert": wait rather than cancel everything.
    if (display === 'unknown' || (active && (worlds.length === 0 || (v2 && !base)))) return;
    const now = serverNow();
    const jobs = !active ? [] : planLocalAlerts({
      now: now + (inGame ? IN_GAME_LEAD_MS : 0),
      prefs: settings.prefs,
      worlds: base ? [baseAlertWorld(base, worlds.find(world => world.planet.id === base.planetId)?.planet.name ?? '')] : worlds.map(world => ({
        id: world.planet.id,
        name: world.planet.name,
        construction: world.queues?.CONSTRUCTION ?? [],
        yard: world.queues?.YARD ?? [],
        research: world.researchQueue ?? [],
      })),
      pending: pending ?? [],
    });
    const idleAt = readIdleAt();
    const reminders = active && v2 && base && settings.prefs.remind ? planReminders({
      leftAt: inGame ? Math.ceil(now / IN_GAME_STEP_MS) * IN_GAME_STEP_MS : now,
      planetId: base.planetId,
      doc: base.doc,
      jobs: jobs.map(alert => alert.at),
      gift: gift?.box != null && gift.readyAt ? { box: gift.box, readyAt: gift.readyAt.getTime() } : null,
      idleRangAt: idleAt,
    }) : [];
    const plan = foldNights([...jobs, ...reminders].map(alert => ({ ...alert, at: onDevice(alert.at) })));
    const idle = plan.find(alert => alert.subject === 'idle');
    if (idle) keepIdleAt(idle.at);
    // One that has not rung yet and is no longer set never will.
    else if (idleAt !== null && idleAt > now) keepIdleAt(null);
    void syncLocalAlerts(plan, localAlertText, lang);
  }, [worlds, pending, settings, display, active, lang, v2, base, inGame, gift, step]);
  return null;
}
