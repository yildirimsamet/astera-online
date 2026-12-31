import { PushNotifications } from '@capacitor/push-notifications';
import { refreshPhonePermission } from './localNotifications.js';
import { capabilities } from './runtime.js';
import { shellBuild } from './updateGate.js';
import { z } from 'zod';
import { observe } from '../lib/playerAnalytics/runtime.js';

/**
 * THE PHONE'S ADDRESS FOR PAID ALERTS (Bildirim Merkezi, FCM). Owner 2026-10-31.
 *
 * The server sends a raid alert to every FCM token the commander's account holds; this keeps
 * this phone's token there. It never prompts on its own: the permission is asked only when
 * the player asks (building the centre, the centre's own button, or a yes to `PushAsk`), and otherwise a phone
 * that already allows notifications connects quietly. Android shows notifications through
 * the one OS permission the free queue alerts also use, so the shared permission state is
 * refreshed after asking. The channel the server names (`alerts`) is created before the
 * token is handed out, or FCM would fall back to its own.
 */
const CHANNEL = 'alerts';
/**
 * Play v16 (2026-11-26) shipped without its Firebase file, and FCM `register()` closes that app.
 * OTA releases run on it, so they never register there, nor on a shell the bridge did not name.
 */
const canRegister = (): boolean => { const build = shellBuild(); return build !== undefined && build !== '16'; };
/** This phone can be reached at all: worth asking its player for the permission. */
export const pushAvailable = (): boolean => capabilities().nativePush && canRegister();
/** The last token handed to the server, kept across app starts: a phone whose notifications were
 * switched off in its settings must still be taken off the account, or alerts are paid for unseen. */
const STORE = 'astera:push-token';

function remembered(): string | null {
  try { return globalThis.localStorage.getItem(STORE); } catch { return null; }
}
function remember(value: string | null): void {
  try {
    if (value === null) globalThis.localStorage.removeItem(STORE);
    else globalThis.localStorage.setItem(STORE, value);
  } catch {
    // This start still knows it; the next one asks FCM again.
  }
}

/** The player took battle news off this phone (owner 2026-12-24): only their own yes connects it again. */
const OFF_STORE = 'astera:push-off';
export function pushWanted(): boolean {
  try { return globalThis.localStorage.getItem(OFF_STORE) === null; } catch { return true; }
}
function wantPush(on: boolean): void {
  try {
    if (on) globalThis.localStorage.removeItem(OFF_STORE);
    else globalThis.localStorage.setItem(OFF_STORE, '1');
  } catch {
    // The next start asks again what this phone wants.
  }
}
/** Off takes the phone off the account; on is `connectPush` with `ask`. */
export async function setPushWanted(api: PushApi, on: boolean): Promise<void> {
  wantPush(on);
  if (!on) await disconnectPush(api);
}

export interface PushApi {
  registerPushDevice(token: string, locale: string, utcOffsetMinutes?: number): Promise<unknown>;
  forgetPushDevice(token: string): Promise<unknown>;
}

let target: { api: PushApi; locale: string } | null = null;
let token: string | null = null;
let listening: Promise<unknown> | null = null;
let opening: Promise<unknown> | null = null;
const openedSchema = z.object({ notification: z.object({ data: z.object({
  refId: z.string().uuid(), kind: z.string().optional(), planetId: z.string().optional(),
}) }) });

/**
 * WHERE A TAPPED ALERT LANDS (owner 2026-11-10). A raid opens the world it is aimed at, where
 * the stock can be spent and the fleet sent out; a probe opens the readings of that world.
 * The same doors the in-game notices use (`DESTINATION` in `Signals`).
 */
export interface PushDestination {
  panel: 'planet' | 'intel' | 'rewards';
  stop?: 'probes' | 'share';
  planetId: string;
  /** v2 (owner 2026-12-24): the battle a fleet waits to begin, or the log a fought one stands in. */
  open?: 'battle' | 'log';
  missionId?: string;
}
const DOORS: Record<string, Omit<PushDestination, 'planetId' | 'missionId'>> = {
  incoming_attack: { panel: 'planet' },
  incoming_strategic: { panel: 'planet' },
  probe_detected: { panel: 'intel', stop: 'probes' },
  raid_over: { panel: 'planet', open: 'battle' },
  raided: { panel: 'planet', open: 'log' },
  battle_share: { panel: 'rewards', stop: 'share' },
};
let openedListener: ((to: PushDestination) => void) | null = null;
/** A tap that opened the app before the game could take it. */
let waiting: PushDestination | null = null;

/** The game takes taps from here; a tap that came first is handed over once. */
export function onPushOpened(listener: (to: PushDestination) => void): () => void {
  openedListener = listener;
  if (waiting) { const to = waiting; waiting = null; listener(to); }
  return () => { if (openedListener === listener) openedListener = null; };
}

/** Every `register()` answers with the token again, so a language change or a refreshed token is sent the same way. */
function post(): void {
  if (target && token) void target.api.registerPushDevice(token, target.locale, -new Date().getTimezoneOffset()).catch(() => undefined);
}

export async function connectPush(api: PushApi, options: { locale: string; channelName: string; ask: boolean; moment?: string }): Promise<'on' | 'denied' | 'off'> {
  if (!pushAvailable()) return 'off';
  if (options.ask) wantPush(true);
  else if (!pushWanted()) {
    // Switched off without a connection, the server still holds this phone: tell it now.
    await disconnectPush(api);
    return 'off';
  }
  target = { api, locale: options.locale };
  try {
    let receive = (await PushNotifications.checkPermissions()).receive;
    if (receive !== 'granted' && options.ask) {
      receive = (await PushNotifications.requestPermissions()).receive;
      observe('alert_permission', { code: receive === 'granted' ? 'granted' : 'denied', variant: 'push', ...(options.moment ? { subject: options.moment } : {}) }, 'live');
      void refreshPhonePermission();
    }
    if (receive !== 'granted') return options.ask ? 'denied' : 'off';
    listening ??= PushNotifications.addListener('registration', ({ value }) => { token = value; remember(value); post(); });
    opening ??= PushNotifications.addListener('pushNotificationActionPerformed', value => {
      const opened = openedSchema.safeParse(value);
      if (!opened.success) return;
      const { refId, kind, planetId } = opened.data.notification.data;
      observe('alert_opened', { refId, code: 'push' }, 'live');
      const door = kind === undefined ? undefined : DOORS[kind];
      const world = z.string().uuid().safeParse(planetId);
      if (!door || !world.success) return;
      const to = { ...door, planetId: world.data, ...(door.open ? { missionId: refId } : {}) };
      if (openedListener) openedListener(to);
      else waiting = to;
    });
    await listening;
    await opening;
    await PushNotifications.createChannel({ id: CHANNEL, name: options.channelName, importance: 5, visibility: 1, vibration: true });
    await PushNotifications.register();
    return 'on';
  } catch {
    return 'off';
  }
}

/**
 * Takes this phone off the signed-in account: at sign-out (the next commander on this phone must
 * not hear the last one's raids) and when the phone settings refuse notifications. Kept for a
 * retry if the server could not be told. Never throws.
 */
export async function disconnectPush(api: PushApi): Promise<void> {
  const known = token ?? remembered();
  target = null;
  if (!known) return;
  try {
    await api.forgetPushDevice(known);
    token = null;
    remember(null);
  } catch {
    // Still on the account; the next disconnect tries again, and a sign-in moves it anyway.
  }
}
