import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as PushModule from '../src/platform/push.js';

/** Bildirim Merkezi push (owner 2026-10-31): the phone's FCM address, kept on the server for paid alerts. */
type Listener = (event: unknown) => void;
const listeners = new Map<string, Listener[]>();
const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  createChannel: vi.fn(),
  register: vi.fn(),
  addListener: vi.fn(),
}));
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: plugin }));
const caps = vi.hoisted(() => ({ nativePush: true }));
vi.mock('../src/platform/runtime.js', () => ({ capabilities: () => caps }));
const shell = vi.hoisted((): { build: string | undefined } => ({ build: '17' }));
vi.mock('../src/platform/updateGate.js', () => ({ shellBuild: () => shell.build }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock('../src/platform/localNotifications.js', () => ({ refreshPhonePermission: refresh }));

/** The module keeps one token and one listener for the app's life: each test starts a fresh app. */
let connectPush: typeof PushModule.connectPush;
let disconnectPush: typeof PushModule.disconnectPush;
let onPushOpened: typeof PushModule.onPushOpened;
let setPushWanted: typeof PushModule.setPushWanted;
let pushWanted: typeof PushModule.pushWanted;

/** FCM answers `register()` with the phone's token. */
let fcmToken = 'token-1';
const api = { registerPushDevice: vi.fn(), forgetPushDevice: vi.fn() };
const connect = (ask = false, locale = 'tr') => connectPush(api, { locale, channelName: 'Saldırı uyarıları', ask });

beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  ({ connectPush, disconnectPush, onPushOpened, setPushWanted, pushWanted } = await import('../src/platform/push.js'));
  listeners.clear();
  plugin.addListener.mockImplementation((event: string, listener: Listener) => {
    listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    return Promise.resolve({ remove: vi.fn() });
  });
  plugin.checkPermissions.mockResolvedValue({ receive: 'granted' });
  plugin.requestPermissions.mockResolvedValue({ receive: 'granted' });
  plugin.createChannel.mockResolvedValue(undefined);
  plugin.register.mockImplementation(() => {
    for (const listener of listeners.get('registration') ?? []) listener({ value: fcmToken });
    return Promise.resolve();
  });
  api.registerPushDevice.mockResolvedValue(null);
  api.forgetPushDevice.mockResolvedValue(null);
});
afterEach(() => {
  vi.clearAllMocks();
  caps.nativePush = true;
  shell.build = '17';
  fcmToken = 'token-1';
});

/** The switch in the v2 Notification Center (owner 2026-12-24): this phone's own, kept across app starts. */
describe('battle news switched off on this phone', () => {
  it('takes the phone off the account and stays off it at the next start', async () => {
    await connect();
    await setPushWanted(api, false);
    expect(api.forgetPushDevice).toHaveBeenCalledWith('token-1');
    expect(pushWanted()).toBe(false);
    api.registerPushDevice.mockClear();
    expect(await connect()).toBe('off');
    expect(api.registerPushDevice).not.toHaveBeenCalled();
  });

  it('switched off without a connection, the next start tells the server', async () => {
    await connect();
    api.forgetPushDevice.mockRejectedValueOnce(new Error('offline'));
    await setPushWanted(api, false);
    expect(await connect()).toBe('off');
    expect(api.forgetPushDevice).toHaveBeenCalledTimes(2);
    // Told once: a phone the server has let go of is not named again.
    await connect();
    expect(api.forgetPushDevice).toHaveBeenCalledTimes(2);
  });

  it('comes back when the player asks for it again', async () => {
    await setPushWanted(api, false);
    expect(await connect(true)).toBe('on');
    expect(pushWanted()).toBe(true);
    expect(api.registerPushDevice).toHaveBeenCalled();
  });
});

describe('connecting the phone', () => {
  // Play v16 (2026-11-26) shipped without its Firebase file: FCM `register()` closes that app.
  // OTA releases reach v16, so the web never registers there, nor on a shell it could not name.
  it.each([['16'], [undefined]])('never registers on shell %s, which would close the app', async build => {
    shell.build = build;
    await expect(connect(true)).resolves.toBe('off');
    expect(plugin.register).not.toHaveBeenCalled();
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
  });

  it('does nothing where push does not exist', async () => {
    caps.nativePush = false;
    await expect(connect(true)).resolves.toBe('off');
    expect(plugin.checkPermissions).not.toHaveBeenCalled();
  });

  it('never prompts on its own: without the permission it waits', async () => {
    plugin.checkPermissions.mockResolvedValue({ receive: 'prompt' });
    await expect(connect()).resolves.toBe('off');
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
    expect(plugin.register).not.toHaveBeenCalled();
  });

  it('asks when the player asks, and stops at a refusal', async () => {
    plugin.checkPermissions.mockResolvedValue({ receive: 'prompt' });
    plugin.requestPermissions.mockResolvedValue({ receive: 'denied' });
    await expect(connect(true)).resolves.toBe('denied');
    expect(plugin.register).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
  });

  it('creates the raid channel before registering, then hands the token and language to the server', async () => {
    await expect(connect()).resolves.toBe('on');
    expect(plugin.createChannel).toHaveBeenCalledWith(expect.objectContaining({ id: 'alerts', name: 'Saldırı uyarıları', importance: 5 }));
    expect(plugin.createChannel.mock.invocationCallOrder[0]).toBeLessThan(plugin.register.mock.invocationCallOrder[0]!);
    expect(api.registerPushDevice).toHaveBeenCalledWith('token-1', 'tr', -new Date().getTimezoneOffset());
  });

  it('listens once, however often it connects, and sends the new language and a refreshed token', async () => {
    await connect();
    await connect(false, 'en');
    fcmToken = 'token-2';
    await connect(false, 'en');
    expect(plugin.addListener.mock.calls.filter(([name]) => name === 'registration')).toHaveLength(1);
    expect(plugin.addListener.mock.calls.filter(([name]) => name === 'pushNotificationActionPerformed')).toHaveLength(1);
    expect(api.registerPushDevice.mock.calls).toEqual([['token-1', 'tr', -new Date().getTimezoneOffset()], ['token-1', 'en', -new Date().getTimezoneOffset()], ['token-2', 'en', -new Date().getTimezoneOffset()]]);
  });

  it('never throws: a broken bridge or a server refusal leaves the game running', async () => {
    plugin.checkPermissions.mockRejectedValue(new Error('no bridge'));
    await expect(connect()).resolves.toBe('off');
    plugin.checkPermissions.mockResolvedValue({ receive: 'granted' });
    api.registerPushDevice.mockRejectedValue(new Error('offline'));
    await expect(connect()).resolves.toBe('on');
  });
});

describe('signing out', () => {
  it('takes this phone off the commander it alerted', async () => {
    await connect();
    await disconnectPush(api);
    expect(api.forgetPushDevice).toHaveBeenCalledWith('token-1');
  });

  it('remembers the token across app starts, so a later start can still take it off', async () => {
    await connect();
    vi.resetModules();
    ({ connectPush, disconnectPush } = await import('../src/platform/push.js'));
    await disconnectPush(api);
    expect(api.forgetPushDevice).toHaveBeenCalledWith('token-1');
    api.forgetPushDevice.mockClear();
    await disconnectPush(api);
    expect(api.forgetPushDevice).not.toHaveBeenCalled();
  });

  it('keeps the token to try again when the server could not be told', async () => {
    await connect();
    api.forgetPushDevice.mockRejectedValueOnce(new Error('offline'));
    await disconnectPush(api);
    await disconnectPush(api);
    expect(api.forgetPushDevice).toHaveBeenCalledTimes(2);
  });

  it('has nothing to forget on a phone that never connected, and never throws', async () => {
    await disconnectPush(api);
    expect(api.forgetPushDevice).not.toHaveBeenCalled();
    await connect();
    api.forgetPushDevice.mockRejectedValue(new Error('offline'));
    await expect(disconnectPush(api)).resolves.toBeUndefined();
  });
});

/*
  A TAP ON A RAID ALERT OPENS THE WORLD IT IS ABOUT (owner 2026-11-10). The push names the
  world; the app lands on its sheet, where the stock can be spent and the fleet sent out.
*/
describe('tapping an alert', () => {
  const world = '7b0c8a52-2d7e-4f5e-9c43-3f0a0b8d1e21';
  const raid = 'f3a1c6d2-9b4e-4c7a-8e15-6d2b0a9c4f37';
  const tap = (data: Record<string, string>) => {
    for (const listener of listeners.get('pushNotificationActionPerformed') ?? []) listener({ actionId: 'tap', notification: { data } });
  };

  it.each([
    ['incoming_attack', { panel: 'planet', planetId: world }],
    ['incoming_strategic', { panel: 'planet', planetId: world }],
    ['probe_detected', { panel: 'intel', stop: 'probes', planetId: world }],
    // v2 (owner 2026-12-24): a fleet waiting for its order goes to the battle, a battle fought to the log.
    ['raid_over', { panel: 'planet', open: 'battle', missionId: raid, planetId: world }],
    ['raided', { panel: 'planet', open: 'log', missionId: raid, planetId: world }],
    // Its gems, or the key that takes the link again, are on the Rewards page.
    ['battle_share', { panel: 'rewards', stop: 'share', planetId: world }],
  ])('sends %s to where it is dealt with', async (kind, expected) => {
    const opened = vi.fn();
    onPushOpened(opened);
    await connect();
    tap({ kind, refId: raid, alertId: raid, planetId: world });
    expect(opened).toHaveBeenCalledWith(expected);
  });

  it('keeps a tap that opened the app until the game is ready to take it, then hands it over once', async () => {
    await connect();
    tap({ kind: 'incoming_attack', refId: raid, planetId: world });
    const opened = vi.fn();
    onPushOpened(opened);
    expect(opened).toHaveBeenCalledWith({ panel: 'planet', planetId: world });
    const later = vi.fn();
    onPushOpened(later);
    expect(later).not.toHaveBeenCalled();
  });

  it('opens nothing for a push it cannot place, and stops listening when asked', async () => {
    const opened = vi.fn();
    const stop = onPushOpened(opened);
    await connect();
    tap({ kind: 'repair_done', refId: raid });
    tap({ kind: 'incoming_attack', refId: raid, planetId: 'not-a-world' });
    expect(opened).not.toHaveBeenCalled();
    stop();
    tap({ kind: 'incoming_attack', refId: raid, planetId: world });
    expect(opened).not.toHaveBeenCalled();
  });
});
