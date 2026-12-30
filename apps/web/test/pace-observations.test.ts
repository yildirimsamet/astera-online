import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { analyticsBatchSchema } from '../src/api/analyticsSchemas.js';
import { PaceObservations, phoneClass } from '../src/lib/playerAnalytics/performance.js';
import { chooseAnalytics } from '../src/lib/playerAnalytics/preference.js';
import { recordFramePace, startPlayerAnalytics } from '../src/lib/playerAnalytics/runtime.js';
import { moveAutoStep, setRenderQuality } from '../src/lib/quality.js';

/** THE PACE ROW (owner 2026-12-26, v2 growth phase 3): each scene against the rate it asked for, and which class of phone. */
const urlText = (url: RequestInfo | URL): string => typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.stubEnv('VITE_ASTERA_PLAYER_ANALYTICS', '1'); vi.useFakeTimers(); setRenderQuality('auto'); moveAutoStep(0, 0); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });
const delivery = () => vi.fn<typeof fetch>(() => Promise.resolve(new Response(JSON.stringify({ visitorId: crypto.randomUUID(),
  credential: 'a'.repeat(43), expiresAt: new Date(Date.now() + 86_400_000).toISOString() }), { status: 201 })));
const rowsOf = (fetch: ReturnType<typeof delivery>) => fetch.mock.calls.filter(([url]) => urlText(url).endsWith('/events'))
  .flatMap(([, init]) => analyticsBatchSchema.parse(JSON.parse(typeof init?.body === 'string' ? init.body : '')).events)
  .filter((e) => e.properties.phase === 'frame_pace').map((e) => ({ name: e.name, ...e.properties }));

it('measures a frame against the asked rate: 100 is on time, whatever the rate', () => {
  for (const [took, wanted, value] of [[1_000 / 60, 60, 100], [1_000 / 24, 24, 100], [1_000 / 15, 15, 100], [50, 60, 300], [1_000 / 120, 60, 50]] as const) {
    const pace = new PaceObservations();
    for (let i = 0; i <= 200; i += 1) pace.frame(i * took, wanted, true);
    expect(pace.take()).toEqual({ count: 200, value });
    expect(pace.take()).toBeNull();
  }
});
it('leaves out hitches, a sleeping app and the first frame after it', () => {
  const pace = new PaceObservations();
  pace.frame(0, 60, true); pace.frame(400, 60, true); pace.frame(410, 60, false); pace.frame(420, 60, true);
  expect(pace.take()).toBeNull();
});
it('knows four classes of phone and nothing else', () => {
  expect([undefined, 'x', 0, 2, 3, 4, 6, 8, 32].map(phoneClass)).toEqual(['unknown', 'unknown', 'unknown', 'low', 'low', 'mid', 'mid', 'high', 'high']);
});

it('sends one row a minute for each scene, with the choice, the step and the class', async () => {
  chooseAnalytics('granted'); const fetch = delivery(); vi.stubGlobal('fetch', fetch);
  Object.defineProperty(navigator, 'deviceMemory', { value: 4, configurable: true });
  const stop = startPlayerAnalytics();
  try {
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i <= 10; i += 1) { recordFramePace('base', i * 50, 60); recordFramePace('galaxy', i * (1_000 / 24), 24); }
    // A step taken within the minute closes the row of the step before it.
    moveAutoStep(1, 0);
    for (let i = 0; i <= 5; i += 1) recordFramePace('battle', 10_000 + i * 25, 60);
    await vi.advanceTimersByTimeAsync(60_000);
    const row = { name: 'performance_summary', phase: 'frame_pace', code: 'mid' };
    expect(rowsOf(fetch)).toEqual([
      { ...row, surface: 'base', count: 10, value: 300, variant: 'auto-0' },
      { ...row, surface: 'galaxy', count: 10, value: 100, variant: 'auto-0' },
      { ...row, surface: 'battle', count: 5, value: 150, variant: 'auto-1' },
    ]);
    setRenderQuality('high');
    recordFramePace('base', 0, 60); recordFramePace('base', 20, 60);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(rowsOf(fetch).at(-1)).toMatchObject({ surface: 'base', variant: 'high' });
  } finally { stop(); Reflect.deleteProperty(navigator, 'deviceMemory'); }
});
it('records nothing without permission', async () => {
  chooseAnalytics('denied'); const fetch = delivery(); vi.stubGlobal('fetch', fetch);
  const stop = startPlayerAnalytics();
  for (let i = 0; i <= 10; i += 1) recordFramePace('battle', i * 50, 60);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(fetch).not.toHaveBeenCalled();
  stop();
});
