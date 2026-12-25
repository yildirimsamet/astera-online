import { beforeEach, describe, expect, it, vi } from 'vitest';

const bridge = vi.hoisted(() => ({ begin: vi.fn(), append: vi.fn(), share: vi.fn(), pasted: vi.fn(), visitX: vi.fn() }));
const phone = vi.hoisted(() => ({ runtime: 'android', plugin: true }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isPluginAvailable: (name: string) => name === 'AsteraShare' && phone.plugin }, registerPlugin: () => bridge }));
vi.mock('../src/platform/runtime.js', () => ({ runtime: () => phone.runtime }));

import { canShareFilm, pastedPost, sendFilm, visitX } from '../src/platform/battleShare.js';

/** The film as the phone wrote it down. */
const written = (): Uint8Array => Uint8Array.from(bridge.append.mock.calls.flatMap(([{ data }]) => Array.from(atob(data as string), (c) => c.charCodeAt(0))));

describe('sharing a film from the app (owner 2026-12-25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    phone.runtime = 'android'; phone.plugin = true;
    vi.stubGlobal('VideoEncoder', vi.fn());
    for (const call of [bridge.begin, bridge.append]) call.mockResolvedValue(undefined);
    bridge.share.mockResolvedValue({ opened: 'x' });
  });

  it('is there only in an app that carries the plugin', () => {
    expect(canShareFilm()).toBe(true);
    phone.plugin = false;
    expect(canShareFilm()).toBe(false);
    phone.plugin = true; phone.runtime = 'browser';
    expect(canShareFilm()).toBe(false);
  });

  it('is not offered on a phone whose WebView cannot write a video: every try would fail', () => {
    vi.stubGlobal('VideoEncoder', undefined);
    expect(canShareFilm()).toBe(false);
  });

  it('hands the whole film over in order, in pieces the bridge can carry, then opens X with the words', async () => {
    const bytes = Uint8Array.from({ length: 1_700_001 }, (_, i) => (i * 31) % 256);
    expect(await sendFilm(new Blob([bytes]), 'words', 'x')).toBe('x');
    expect(bridge.begin).toHaveBeenCalledTimes(1);
    expect(bridge.append.mock.calls.length).toBeGreaterThan(1);
    expect(Buffer.from(written()).equals(Buffer.from(bytes))).toBe(true);
    expect(bridge.share).toHaveBeenCalledWith({ text: 'words', to: 'x' });
  });

  it('says so when the phone opened its own list instead of X', async () => {
    bridge.share.mockResolvedValue({ opened: 'any' });
    expect(await sendFilm(new Blob(['f']), 'words', 'x')).toBe('any');
  });

  it('fails aloud when nothing was opened', async () => {
    bridge.share.mockRejectedValue(new Error('no app'));
    await expect(sendFilm(new Blob(['f']), 'words', 'x')).rejects.toThrow('no app');
  });

  it('takes only a post\'s link from the clipboard', async () => {
    bridge.pasted.mockResolvedValue({ link: 'https://x.com/a/status/1845442658397049011' });
    expect(await pastedPost()).toBe('https://x.com/a/status/1845442658397049011');
    bridge.pasted.mockResolvedValue({ link: null });
    expect(await pastedPost()).toBeNull();
    bridge.pasted.mockResolvedValue({ link: 'my secret' });
    expect(await pastedPost()).toBeNull();
  });

  it('asks only for what was copied since, when nobody pressed a button for it', async () => {
    bridge.pasted.mockResolvedValue({ link: null });
    await pastedPost(1_798_230_000_000);
    expect(bridge.pasted).toHaveBeenLastCalledWith({ since: 1_798_230_000_000 });
    await pastedPost();
    expect(bridge.pasted).toHaveBeenLastCalledWith({});
  });

  it('brings X to the front', async () => {
    bridge.visitX.mockResolvedValue(undefined);
    await visitX();
    expect(bridge.visitX).toHaveBeenCalledTimes(1);
  });
});
