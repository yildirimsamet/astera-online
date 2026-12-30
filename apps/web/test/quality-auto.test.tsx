import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import i18n from '../src/i18n/index.js';
import { MenuPanel } from '../src/shell/MenuPanel.js';
import {
  AUTO_PRESETS, QUALITY_CHOICES, QUALITY_PRESETS, moveAutoStep, qualityChoice, renderPreset, renderQuality, setRenderQuality, useBakedQuality, useRenderPreset,
} from '../src/lib/quality.js';

/** "OTOMATİK" (owner 2026-12-26, v2 growth phase 3): what a device starts with, what it keeps, and what the menu says. */
const DAY = 86_400_000;
const STEP = 'astera.quality.auto';
/** The store as a fresh page reads it. */
const opened = async () => { vi.resetModules(); return import('../src/lib/quality.js'); };

beforeEach(() => { localStorage.clear(); setRenderQuality('auto'); moveAutoStep(0, 0); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('what a device opens with', () => {
  it('a device that never chose is Automatic, at the picture it had', async () => {
    localStorage.clear();
    const q = await opened();
    expect([q.qualityChoice(), q.renderQuality(), q.autoStep()]).toEqual(['auto', 'balanced', 0]);
    expect(q.renderPreset()).toEqual(QUALITY_PRESETS.balanced);
    // Nothing is written for a player who chose nothing.
    expect(localStorage.length).toBe(0);
  });
  it.each(['high', 'balanced', 'low'] as const)('a device that chose %s keeps it, whatever step is stored', async (choice) => {
    localStorage.setItem('astera.quality', choice);
    localStorage.setItem(STEP, `3:${String(Date.now())}`);
    const q = await opened();
    expect([q.qualityChoice(), q.renderQuality()]).toEqual([choice, choice]);
    expect(q.renderPreset()).toEqual(QUALITY_PRESETS[choice]);
  });
  it('opens at the step it found', async () => {
    localStorage.setItem(STEP, `2:${String(Date.now() - 6 * DAY)}`);
    const q = await opened();
    expect([q.autoStep(), q.renderQuality(), q.renderPreset().dprCap]).toEqual([2, 'balanced', 1.25]);
  });
  it('tries one step up after seven days, and a week later one more', async () => {
    localStorage.setItem(STEP, `3:${String(Date.now() - 8 * DAY)}`);
    expect((await opened()).autoStep()).toBe(2);
    expect((await opened()).autoStep()).toBe(2);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 8 * DAY);
    expect((await opened()).autoStep()).toBe(1);
  });
  it('a clock that was set back does not hold a step for ever', async () => {
    localStorage.setItem(STEP, `3:${String(Date.now() + 400 * DAY)}`);
    expect((await opened()).autoStep()).toBe(2);
  });
  it.each(['', '7:1', 'x', '2', '-1:5', '{"step":2}', '2:1e9'])('a broken value (%j) is no step', async (value) => {
    localStorage.setItem(STEP, value);
    localStorage.setItem('astera.quality', 'ultra');
    const q = await opened();
    expect([q.qualityChoice(), q.autoStep()]).toEqual(['auto', 0]);
  });
  it('works for the session without storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('closed'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('closed'); });
    const q = await opened();
    expect(q.qualityChoice()).toBe('auto');
    expect(() => { q.moveAutoStep(3, 3); }).not.toThrow();
    expect(q.renderQuality()).toBe('low');
  });
});

describe('the steps', () => {
  it('begin at Balanced, end at Low, and only take pixels away', () => {
    expect(AUTO_PRESETS[0]).toBe(QUALITY_PRESETS.balanced);
    expect(AUTO_PRESETS[3]).toBe(QUALITY_PRESETS.low);
    expect(AUTO_PRESETS.map((p) => p.dprCap)).toEqual([1.75, 1.5, 1.25, 1]);
    expect(AUTO_PRESETS.map((p) => p.multisampling)).toEqual([4, 4, 4, 2]);
  });
  it('a move redraws the scenes; only a proven step is kept on the device', () => {
    const { result } = renderHook(() => useRenderPreset());
    act(() => { moveAutoStep(1, 0); });
    expect(result.current.dprCap).toBe(1.5);
    expect(localStorage.getItem(STEP)).toBeNull();
    act(() => { moveAutoStep(1, 1); });
    expect(localStorage.getItem(STEP)).toMatch(/^1:\d{13}$/);
  });
  it('leave what is baked once as it is; only the player bakes it again', () => {
    const { result } = renderHook(() => useBakedQuality());
    act(() => { moveAutoStep(3, 3); });
    expect(renderQuality()).toBe('low');
    expect(result.current).toBe('balanced');
    act(() => { setRenderQuality('high'); });
    expect(result.current).toBe('high');
    act(() => { setRenderQuality('low'); });
    expect(result.current).toBe('low');
  });
  it('says nothing to a player who chose', () => {
    setRenderQuality('high');
    moveAutoStep(3, 3);
    expect(renderQuality()).toBe('high');
    expect(renderPreset()).toBe(QUALITY_PRESETS.high);
    setRenderQuality('auto');
    expect(renderPreset()).toBe(QUALITY_PRESETS.low);
  });
});

describe('the menu', () => {
  const show = () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(JSON.stringify({ servers: [], placement: null }), { headers: { 'content-type': 'application/json' } })));
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queries}><ApiProvider api={new Api({ fetch })}>{children}</ApiProvider></QueryClientProvider>
    );
    render(<MenuPanel page="settings" galaxy="Vantage" shard="EU-1" endsAt={null} onOpen={vi.fn()} onSignOut={vi.fn()} />, { wrapper });
  };
  const rung = (id: (typeof QUALITY_CHOICES)[number]) => screen.getByRole('radio', { name: i18n.t(`menu.quality.${id}`) });
  const now = (id: 'balanced' | 'low') => i18n.t('menu.qualityHint.auto', { now: i18n.t(`menu.quality.${id}`) });

  it('offers four, Automatic first and in force', () => {
    show();
    expect(QUALITY_CHOICES).toEqual(['auto', 'high', 'balanced', 'low']);
    for (const id of QUALITY_CHOICES) expect(rung(id)).toHaveAttribute('aria-checked', String(id === 'auto'));
  });
  it('says the picture in force under Automatic, and follows it', () => {
    show();
    expect(screen.getByText(now('balanced'))).toBeInTheDocument();
    act(() => { moveAutoStep(3, 3); });
    expect(screen.getByText(now('low'))).toBeInTheDocument();
    fireEvent.click(rung('high'));
    expect(qualityChoice()).toBe('high');
    expect(screen.getByText(i18n.t('menu.qualityHint.high'))).toBeInTheDocument();
  });
  it.each(['tr', 'en', 'de', 'fr', 'es', 'ja'])('%s names all four and the state', async (lng) => {
    const t = i18n.getFixedT(lng);
    await i18n.loadLanguages(lng);
    for (const id of QUALITY_CHOICES) expect(t(`menu.quality.${id}`)).not.toContain('menu.');
    expect(t('menu.qualityHint.auto', { now: 'XX' })).toContain('XX');
  });
});
