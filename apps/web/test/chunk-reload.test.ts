import { beforeEach, expect, it, vi } from 'vitest';
import { installChunkReload } from '../src/lib/chunkReload.js';

/*
  Sentry WEB-7/9/A/B/C/D/E (iPhone, Firefox; 2026-11-20…27): a code chunk or its CSS failed to load
  ("Importing a module script failed", "Unable to preload CSS"). The files were on the server (200):
  the phone's network dropped the fetch, and the player landed on the crash floor. A fresh page load
  fetches them again; a second failure soon after is left to the floor, so a dead network cannot loop.
*/
const fire = (target: EventTarget): Event => {
  const event = new Event('vite:preloadError', { cancelable: true });
  target.dispatchEvent(event);
  return event;
};
let now = 1_000_000;
beforeEach(() => { sessionStorage.clear(); now = 1_000_000; });

it('reloads once when a chunk fails to load, instead of showing the crash floor', () => {
  const target = new EventTarget(), reload = vi.fn();
  installChunkReload(target, sessionStorage, reload, () => now);
  expect(fire(target).defaultPrevented).toBe(true);
  expect(reload).toHaveBeenCalledOnce();
});

it('lets a second failure within a minute through, so a dead network does not reload forever', () => {
  const target = new EventTarget(), reload = vi.fn();
  installChunkReload(target, sessionStorage, reload, () => now);
  fire(target);
  now += 30_000;
  expect(fire(target).defaultPrevented).toBe(false);
  expect(reload).toHaveBeenCalledOnce();
  now += 60_000;
  expect(fire(target).defaultPrevented).toBe(true);
  expect(reload).toHaveBeenCalledTimes(2);
});
