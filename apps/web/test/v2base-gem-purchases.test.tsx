import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import { createQueryClient } from '../src/api/queryClient.js';
import i18n from '../src/i18n/index.js';

/** The show itself has its own test (`game-ui/gem-delivery`): here it is a card with the two moments the host hears. */
vi.mock('../src/game-ui/GemDelivery.js', () => ({
  GemDelivery: (p: { gems: number; pack?: string; onCollect: () => void; onLand: () => void; onDone: () => void }) => (
    <div role="dialog" aria-label={`${String(p.gems)} ${p.pack ?? '-'}`}>
      <button type="button" onClick={p.onCollect}>collect</button><button type="button" onClick={p.onLand}>land</button><button type="button" onClick={p.onDone}>done</button>
    </div>
  ),
}));
const { GemPurchases } = await import('../src/v2base/GemPurchases.js');
const { heldGems, holdGems, releaseGems, useLandedGems } = await import('../src/v2base/gemsLanding.js');

beforeEach(async () => { await i18n.changeLanguage('en'); });
afterEach(() => { cleanup(); releaseGems(); vi.useRealTimers(); });

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));

function host(purchases: { id: number; gems: number }[], ready = true) {
  const asked: string[] = [];
  const seen: unknown[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>((input, init) => {
    const path = new URL(input instanceof Request ? input.url : input, 'http://localhost').pathname;
    asked.push(path);
    if (path === '/api/v2/gems/purchases') return json({ purchases });
    if (path === '/api/v2/gems/purchases/seen') { seen.push(JSON.parse(init?.body as string)); return json({ ok: true }); }
    return Promise.reject(new Error(`unexpected ${path}`));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const readBase = vi.fn(() => { asked.push('base'); return Promise.resolve({ gems: 1 }); });
  client.setQueryDefaults(keys.v2Base, { queryFn: readBase });
  client.setQueryData(keys.v2Base, { gems: 0 });
  const ui = (on: boolean) => <QueryClientProvider client={client}><ApiProvider api={new Api({ fetch })}><GemPurchases ready={on} /></ApiProvider></QueryClientProvider>;
  const view = render(ui(ready));
  return { asked, seen, client, readBase, setReady: (on: boolean) => { view.rerender(ui(on)); } };
}

describe('a paid pack is celebrated once', () => {
  it('names the pack, keeps the counter back until the gems land, and tells the server once they are taken', async () => {
    const h = host([{ id: 7, gems: 2_500 }]);
    expect(await screen.findByRole('dialog', { name: '2500 Crate of Gems' })).toBeInTheDocument();
    expect(heldGems()).toBe(2_500);
    expect(h.seen).toEqual([]);
    fireEvent.click(screen.getByText('collect'));
    await waitFor(() => { expect(h.seen).toEqual([{ ids: [7] }]); });
    expect(heldGems()).toBe(2_500);
    fireEvent.click(screen.getByText('land'));
    expect(heldGems()).toBe(0);
    fireEvent.click(screen.getByText('done'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reads the base again first, so the figure under it already holds the pack', async () => {
    const h = host([{ id: 7, gems: 500 }]);
    await screen.findByRole('dialog');
    expect(h.readBase).toHaveBeenCalledTimes(1);
  });

  it('several packs waiting are one delivery', async () => {
    const h = host([{ id: 7, gems: 500 }, { id: 9, gems: 1_200 }]);
    expect(await screen.findByRole('dialog', { name: '1700 -' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('collect'));
    await waitFor(() => { expect(h.seen).toEqual([{ ids: [7, 9] }]); });
  });

  it('does not come twice when a read overtakes the answer', async () => {
    const h = host([{ id: 7, gems: 500 }]);
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByText('collect'));
    fireEvent.click(screen.getByText('done'));
    await act(async () => { await h.client.refetchQueries({ queryKey: keys.v2GemPurchases }); });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('waits while other gems are on their way to the counter, which holds one figure at a time', async () => {
    holdGems(250);
    const h = host([{ id: 7, gems: 500 }]);
    await waitFor(() => { expect(h.client.getQueryData(keys.v2GemPurchases)).toHaveLength(1); });
    await act(async () => { await new Promise((next) => { setTimeout(next, 20); }); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(heldGems()).toBe(250);
    act(() => { releaseGems(); });
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(heldGems()).toBe(500);
  });

  it('waits while a battle or a loading scene has the screen, and then comes', async () => {
    const h = host([{ id: 7, gems: 500 }], false);
    await waitFor(() => { expect(h.asked).toContain('/api/v2/gems/purchases'); });
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(heldGems()).toBe(0);
    h.setReady(true);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('once it has begun, it is not taken away', async () => {
    const h = host([{ id: 7, gems: 500 }]);
    await screen.findByRole('dialog');
    h.setReady(false);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('a read that failed once is tried again, as every read is', async () => {
    let asked = 0;
    const fetch = vi.fn<typeof globalThis.fetch>((input) => {
      const path = new URL(input instanceof Request ? input.url : input, 'http://localhost').pathname;
      if (path === '/api/v2/gems/purchases') { asked += 1; return asked === 1 ? Promise.reject(new TypeError('network')) : json({ purchases: [{ id: 7, gems: 500 }] }); }
      return Promise.reject(new Error(`unexpected ${path}`));
    });
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retryDelay: 1 } });
    render(<QueryClientProvider client={client}><ApiProvider api={new Api({ fetch })}><GemPurchases ready /></ApiProvider></QueryClientProvider>);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('nothing bought: nothing shown, and the base is not read again', async () => {
    const h = host([]);
    await waitFor(() => { expect(h.client.getQueryData(keys.v2GemPurchases)).toEqual([]); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(h.readBase).not.toHaveBeenCalled();
  });
});

describe('the gem counter while a pack is delivered', () => {
  const Pill = ({ gems }: { gems: number }) => <p>{useLandedGems(gems)}</p>;
  const { holdGems } = { holdGems: async (n: number) => { (await import('../src/v2base/gemsLanding.js')).holdGems(n); } };

  it('shows what was there before the pack, then rolls up to the truth', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] });
    const v = render(<Pill gems={2_797} />);
    await act(async () => { await holdGems(2_500); });
    expect(v.container).toHaveTextContent('297');
    act(() => { releaseGems(); });
    act(() => { vi.advanceTimersByTime(200); });
    const mid = Number(v.container.textContent);
    expect(mid).toBeGreaterThan(297);
    expect(mid).toBeLessThan(2_797);
    act(() => { vi.advanceTimersByTime(1_200); });
    expect(v.container).toHaveTextContent('2797');
  });

  it('never shows the full figure for a moment before the roll', async () => {
    const said: number[] = [];
    const Told = () => { const shown = useLandedGems(2_797); said.push(shown); return <p>{shown}</p>; };
    render(<Told />);
    await act(async () => { await holdGems(2_500); });
    said.length = 0;
    act(() => { releaseGems(); });
    expect(said[0]).toBe(297);
    expect(said).not.toContain(2_797);
  });

  it('never shows less than nothing, and a debt as it is', async () => {
    const v = render(<Pill gems={300} />);
    await act(async () => { await holdGems(2_500); });
    expect(v.container).toHaveTextContent(/^0$/);
    v.rerender(<Pill gems={-40} />);
    expect(v.container).toHaveTextContent('-40');
  });
});
