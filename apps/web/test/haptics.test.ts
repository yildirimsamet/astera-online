import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Vibration is a choice made on this device (owner 2026-12-22): on until the player turns it off. */
const buzz = vi.fn(() => true);
const load = async () => { vi.resetModules(); return import('../src/lib/haptics.js'); };

beforeEach(() => {
  localStorage.clear(); buzz.mockClear();
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: buzz });
});
afterEach(() => { Reflect.deleteProperty(navigator, 'vibrate'); vi.restoreAllMocks(); });

describe('vibration', () => {
  it('is on until the player says otherwise', async () => {
    const { haptic, vibrate, hapticsEnabled } = await load();
    expect(hapticsEnabled()).toBe(true);
    haptic('tap'); vibrate([18, 24, 12]);
    expect(buzz.mock.calls).toEqual([[10], [[18, 24, 12]]]);
  });

  it('turned off, nothing vibrates, and it stays off after a reload', async () => {
    const first = await load();
    first.setHapticsEnabled(false);
    first.haptic('quake'); first.vibrate(10);
    const second = await load();
    expect(second.hapticsEnabled()).toBe(false);
    second.haptic('commit');
    expect(buzz).not.toHaveBeenCalled();
    second.setHapticsEnabled(true);
    second.haptic('tap');
    expect(buzz).toHaveBeenCalledTimes(1);
    expect((await load()).hapticsEnabled()).toBe(true);
  });

  it('a store that refuses to be written still leaves the switch working', async () => {
    const { haptic, setHapticsEnabled } = await load();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('read only'); });
    setHapticsEnabled(false); haptic('tap');
    expect(buzz).not.toHaveBeenCalled();
  });

  it('knows a device that cannot vibrate, and stays quiet there', async () => {
    const { canVibrate, haptic } = await load();
    expect(canVibrate()).toBe(true);
    Reflect.deleteProperty(navigator, 'vibrate');
    expect(canVibrate()).toBe(false);
    expect(() => { haptic('tap'); }).not.toThrow();
  });

  it('a short buzz never cuts a longer one still playing: a star won as the Command Center goes up (measured 2026-12-22: 30 ms)', async () => {
    vi.useFakeTimers({ now: 0, toFake: ['performance'] });
    const { haptic } = await load();
    haptic('quake');
    vi.advanceTimersByTime(30);
    haptic('commit'); haptic('tap');
    expect(buzz).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    haptic('commit');
    expect(buzz).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(10);
    haptic('quake');
    expect(buzz).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('a computer whose browser only claims to vibrate is offered no switch', async () => {
    const { canVibrate } = await load();
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 0 });
    expect(canVibrate()).toBe(false);
    Reflect.deleteProperty(navigator, 'maxTouchPoints');
    expect(canVibrate()).toBe(true);
  });
});
