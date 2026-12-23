import { beforeEach, describe, expect, it, vi } from 'vitest';

const CODE = 'KH7PQ2XM';
const platform = { runtime: 'android', plugins: ['AsteraInvite', 'App'] };
const launch = vi.fn();
let opened: (event: unknown) => void = () => undefined;
const bridge = { installCode: vi.fn(), share: vi.fn() };
vi.mock('@capacitor/core', () => ({
  Capacitor: { isPluginAvailable: (name: string) => platform.plugins.includes(name) },
  registerPlugin: () => bridge,
}));
vi.mock('@capacitor/app', () => ({ App: {
  getLaunchUrl: launch,
  addListener: (_name: string, listener: typeof opened) => { opened = listener; return Promise.resolve({ remove: () => Promise.resolve() }); },
} }));
vi.mock('../src/platform/runtime.js', () => ({ runtime: () => platform.runtime }));
const copyText = vi.fn();
vi.mock('../src/lib/clipboard.js', () => ({ copyText }));

const { forgetInvite, onInvite, pendingInvite, keepInvite } = await import('../src/lib/invite.js');
const { shareInvite, startNativeInvites } = await import('../src/platform/invites.js');
const link = (code: string) => `https://asteraonline.space/i/${code}`;

beforeEach(() => {
  localStorage.clear();
  platform.runtime = 'android';
  platform.plugins = ['AsteraInvite', 'App'];
  launch.mockReset().mockResolvedValue(undefined);
  bridge.installCode.mockReset().mockResolvedValue({ code: null });
  bridge.share.mockReset().mockResolvedValue(undefined);
  copyText.mockReset().mockResolvedValue(true);
  Reflect.deleteProperty(navigator, 'share');
});

describe('an invite reaching the app (owner 2026-12-23)', () => {
  it('reads the code the store was opened with', async () => {
    bridge.installCode.mockResolvedValue({ code: CODE });
    await startNativeInvites();
    expect(pendingInvite()).toBe(CODE);
  });

  it('reads the link that opened the app, before the store\'s code', async () => {
    launch.mockResolvedValue({ url: link(CODE) });
    bridge.installCode.mockResolvedValue({ code: 'AAAAAAAA' });
    await startNativeInvites();
    expect(pendingInvite()).toBe(CODE);
  });

  /** Android hands the same launch link out again after every reload, and when a closed game is brought back. */
  it('reads the link that opened the app once, and a new one again', async () => {
    launch.mockResolvedValue({ url: link(CODE) });
    await startNativeInvites();
    forgetInvite();
    await startNativeInvites();
    expect(pendingInvite()).toBeNull();
    launch.mockResolvedValue({ url: link('AAAAAAAA') });
    await startNativeInvites();
    expect(pendingInvite()).toBe('AAAAAAAA');
  });

  it('keeps a code that still waits when the app starts again', async () => {
    launch.mockResolvedValue({ url: link(CODE) });
    await startNativeInvites();
    await startNativeInvites();
    expect(pendingInvite()).toBe(CODE);
  });

  it('reads a link opened while the app runs, and tells the game', async () => {
    await startNativeInvites();
    const heard = vi.fn();
    const stop = onInvite(heard);
    opened({ url: link(CODE) });
    expect(pendingInvite()).toBe(CODE);
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    keepInvite(CODE);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it.each(['https://asteraonline.space/profile', 'https://evil.example/i/KH7PQ2XM', 'http://asteraonline.space/i/KH7PQ2XM', 'nonsense', undefined])('ignores any other link (%s)', async (url) => {
    launch.mockResolvedValue(url === undefined ? { nothing: 1 } : { url });
    await startNativeInvites();
    expect(pendingInvite()).toBeNull();
  });

  it('starts an older app, and one whose bridge fails, without a code', async () => {
    platform.plugins = ['App'];
    await startNativeInvites();
    expect(bridge.installCode).not.toHaveBeenCalled();
    platform.plugins = ['AsteraInvite', 'App'];
    bridge.installCode.mockRejectedValue(new Error('no store'));
    launch.mockRejectedValue(new Error('no bridge'));
    await expect(startNativeInvites()).resolves.toBeUndefined();
    expect(pendingInvite()).toBeNull();
  });

  it('does nothing in a browser', async () => {
    platform.runtime = 'web';
    await startNativeInvites();
    expect(launch).not.toHaveBeenCalled();
    expect(bridge.installCode).not.toHaveBeenCalled();
  });
});

describe('sending an invite', () => {
  it('opens the phone\'s own share sheet in the app', async () => {
    expect(await shareInvite('Join me', link(CODE))).toBe('shared');
    expect(bridge.share).toHaveBeenCalledWith({ text: `Join me ${link(CODE)}` });
  });

  it('opens the browser\'s share sheet, and copies nothing when it is closed again', async () => {
    platform.runtime = 'web';
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    expect(await shareInvite('Join me', link(CODE))).toBe('shared');
    expect(share).toHaveBeenCalledWith({ text: 'Join me', url: link(CODE) });
    share.mockRejectedValue(new DOMException('closed', 'AbortError'));
    expect(await shareInvite('Join me', link(CODE))).toBe('shared');
    expect(copyText).not.toHaveBeenCalled();
  });

  it.each([['an older app', 'android'], ['a browser without a share sheet', 'web']])('copies the link in %s', async (_name, where) => {
    platform.runtime = where;
    platform.plugins = ['App'];
    expect(await shareInvite('Join me', link(CODE))).toBe('copied');
    expect(copyText).toHaveBeenCalledWith(link(CODE));
    copyText.mockResolvedValue(false);
    expect(await shareInvite('Join me', link(CODE))).toBe('failed');
  });

  it('copies the link when the share sheet breaks', async () => {
    bridge.share.mockRejectedValue(new Error('no activity'));
    expect(await shareInvite('Join me', link(CODE))).toBe('copied');
  });
});
