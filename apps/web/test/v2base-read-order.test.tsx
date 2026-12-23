import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import { baseViewSchema, type BaseViewWire } from '../src/api/v2Schemas.js';
import { ORDER_HOLD_MS, v2BaseQuery } from '../src/v2base/baseQuery.js';
import { useBaseCommand } from '../src/v2base/useBaseCommand.js';

/**
 * AN OLD READ NEVER UNDOES A NEWER BASE (state review 2026-12-23, MP-02). A read of the base asked for before an order and
 * answered after it put the old base back: the price just paid returned and the work just started vanished.
 */
const T0 = Date.now();
const OBSTACLE = starterBase(T0).obstacles[0]!.id;
const view = (version: number, alloy: number, over: Partial<BaseViewWire> = {}): BaseViewWire => {
  const doc = settleDoc(starterBase(T0), T0);
  return { ...baseViewSchema.parse({
    km: 1, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'p1', version, serverNow: T0,
    doc: { ...doc, econ: { ...doc.econ, resources: { ALLOY: alloy, CRYSTAL: 50_000, DEUTERIUM: 0 } } },
  }), ...over };
};

function mount() {
  const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
  const gets: ((v: BaseViewWire) => void)[] = [];
  const posts: { answer: (v: BaseViewWire) => void; fail: (e: unknown) => void }[] = [];
  vi.spyOn(api, 'v2Base').mockImplementation(() => new Promise((r) => { gets.push(r); }));
  vi.spyOn(api, 'v2Command').mockImplementation(() => new Promise((answer, fail) => { posts.push({ answer, fail }); }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(keys.v2Base, view(3, 50_000));
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><ApiProvider api={api}>{children}</ApiProvider></QueryClientProvider>;
  const { result } = renderHook(() => ({ send: useBaseCommand(() => undefined), q: useQuery(v2BaseQuery(api, client)) }), { wrapper });
  const held = () => client.getQueryData<BaseViewWire>(keys.v2Base)!;
  const settle = async (run: () => void) => { await act(async () => { run(); await new Promise((r) => { setTimeout(r, 10); }); }); };
  return {
    client, gets, posts, held, settle,
    clear: () => { act(() => { result.current.send({ kind: 'CLEAR', id: OBSTACLE }); }); },
    working: () => held().doc.obstacles.find((o) => o.id === OBSTACLE)?.clearEndsAt !== undefined,
  };
}

afterEach(cleanup);

describe('a base read and a base order that cross', () => {
  it('a read asked before the order and answered after it is not believed', async () => {
    const m = mount();
    await waitFor(() => { expect(m.gets).toHaveLength(1); });
    m.clear();
    await waitFor(() => { expect(m.posts).toHaveLength(1); });
    await m.settle(() => { m.posts[0]!.answer(view(4, 40_000)); });
    await m.settle(() => { m.gets[0]!(view(3, 50_000)); });
    expect(m.held().version).toBe(4);
    expect(m.held().doc.econ.resources.ALLOY).toBe(40_000);
  });

  it('while the order is out no read takes its result off the screen, whenever it was asked', async () => {
    const m = mount();
    await waitFor(() => { expect(m.gets).toHaveLength(1); });
    m.clear();
    expect(m.working()).toBe(true);
    await m.settle(() => { m.gets[0]!(view(3, 50_000)); });
    expect(m.working()).toBe(true);
    void m.client.refetchQueries({ queryKey: keys.v2Base });
    await waitFor(() => { expect(m.gets).toHaveLength(2); });
    await m.settle(() => { m.gets[1]!(view(3, 50_000)); });
    expect(m.working()).toBe(true);
  });

  it('a read held back that way is asked for again once the order is answered: it may have known of a landing', async () => {
    const m = mount();
    await waitFor(() => { expect(m.gets).toHaveLength(1); });
    m.clear();
    await waitFor(() => { expect(m.posts).toHaveLength(1); });
    await m.settle(() => { m.gets[0]!(view(5, 90_000)); });
    await m.settle(() => { m.posts[0]!.answer(view(4, 40_000)); });
    await waitFor(() => { expect(m.gets).toHaveLength(2); });
    await m.settle(() => { m.gets[1]!(view(5, 90_000)); });
    expect(m.held()).toMatchObject({ version: 5, doc: { econ: { resources: { ALLOY: 90_000 } } } });
  });

  it('an order whose line hangs holds reads back for a while, not for ever', async () => {
    const m = mount();
    await waitFor(() => { expect(m.gets).toHaveLength(1); });
    m.clear();
    await m.settle(() => { m.gets[0]!(view(3, 50_000)); });
    expect(m.working()).toBe(true);
    const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + ORDER_HOLD_MS + 1);
    void m.client.refetchQueries({ queryKey: keys.v2Base });
    await waitFor(() => { expect(m.gets).toHaveLength(2); });
    await m.settle(() => { m.gets[1]!(view(5, 90_000)); });
    later.mockRestore();
    expect(m.held()).toMatchObject({ version: 5, doc: { econ: { resources: { ALLOY: 90_000 } } } });
  });

  it('an order nobody interrupted asks for nothing more', async () => {
    const m = mount();
    await waitFor(() => { expect(m.gets).toHaveLength(1); });
    await m.settle(() => { m.gets[0]!(view(3, 50_000)); });
    m.clear();
    await waitFor(() => { expect(m.posts).toHaveLength(1); });
    await m.settle(() => { m.posts[0]!.answer(view(4, 40_000)); });
    expect(m.gets).toHaveLength(1);
  });

  it('holding an old read back never turns the base\'s clock back', async () => {
    const m = mount();
    await waitFor(() => { expect(m.gets).toHaveLength(1); });
    m.clear();
    await waitFor(() => { expect(m.posts).toHaveLength(1); });
    await m.settle(() => { m.posts[0]!.answer(view(4, 40_000, { serverNow: T0 + 60_000 })); });
    await m.settle(() => { m.gets[0]!(view(3, 50_000)); });
    const at = m.client.getQueryState(keys.v2Base)!.dataUpdatedAt;
    expect(m.held().serverNow + (Date.now() - at)).toBeGreaterThanOrEqual(T0 + 60_000);
  });

  it('believes a read of the same version: a probe takes its price without a new one', async () => {
    const m = mount();
    await waitFor(() => { expect(m.gets).toHaveLength(1); });
    await m.settle(() => { m.gets[0]!(view(3, 49_000)); });
    expect(m.held().doc.econ.resources.ALLOY).toBe(49_000);
  });

  it('believes a lower version of another base: a new galaxy starts over', async () => {
    const m = mount();
    await waitFor(() => { expect(m.gets).toHaveLength(1); });
    await m.settle(() => { m.gets[0]!(view(1, 1_000, { planetId: 'p2' })); });
    expect(m.held()).toMatchObject({ planetId: 'p2', version: 1 });
  });

  it('after a refused order the truth is read again and believed', async () => {
    const m = mount();
    await waitFor(() => { expect(m.gets).toHaveLength(1); });
    await m.settle(() => { m.gets[0]!(view(3, 50_000)); });
    m.clear();
    await waitFor(() => { expect(m.posts).toHaveLength(1); });
    await m.settle(() => { m.posts[0]!.fail(new Error('offline')); });
    await waitFor(() => { expect(m.gets).toHaveLength(2); });
    await m.settle(() => { m.gets[1]!(view(3, 50_000)); });
    expect(m.working()).toBe(false);
  });
});
