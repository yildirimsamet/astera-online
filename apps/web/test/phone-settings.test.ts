import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canOpenAlertSettings, openAlertSettings } from '../src/platform/phoneSettings.js';

/** The way to the phone's own switch for our alerts (owner 2026-12-23): only a shell that carries the plugin can open it. */
afterEach(() => { vi.restoreAllMocks(); });
const shell = (native: boolean, plugin: boolean): void => {
  vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(native);
  vi.spyOn(Capacitor, 'isPluginAvailable').mockImplementation((name) => plugin && name === 'AsteraSettings');
};

describe('the phone’s alert settings', () => {
  it('cannot be opened from a browser, nor from a shell built before the plugin', () => {
    shell(false, true); expect(canOpenAlertSettings()).toBe(false);
    shell(true, false); expect(canOpenAlertSettings()).toBe(false);
  });
  it('open from a shell that has the plugin', async () => {
    shell(true, true);
    const openAlerts = vi.fn().mockResolvedValue(undefined);
    expect(canOpenAlertSettings()).toBe(true);
    await expect(openAlertSettings({ openAlerts })).resolves.toBe(true);
    expect(openAlerts).toHaveBeenCalledOnce();
  });
  it('say so when the phone would not open them', async () => {
    shell(true, true);
    await expect(openAlertSettings({ openAlerts: vi.fn().mockRejectedValue(new Error('no screen')) })).resolves.toBe(false);
  });
});
