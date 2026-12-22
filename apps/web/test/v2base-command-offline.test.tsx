import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseCommand } from '@astera/rules/base2d';
import { Api, ApiError } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import { baseViewSchema, type BaseViewWire } from '../src/api/v2Schemas.js';
import { useBaseCommand } from '../src/v2base/useBaseCommand.js';

/**
 * AN ORDER WITH NO CONNECTION (owner 2026-12-22, D12-4: "Hemen geri al ve söyle"). It never reached the server, so the base
 * goes back to what the server last confirmed at once, and nothing after it in the queue is sent behind the player's back.
 */
const T0 = Date.now();
const confirmed = (version = 3): BaseViewWire => {
  const doc = settleDoc(starterBase(T0), T0);
  return baseViewSchema.parse({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'p1', version, serverNow: T0, doc: { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, ...['d2', 'd3', 'd4'].map((id) => ({ id, type: 'BUILDER_DOCK' as const, level: 1 }))], resources: { ALLOY: 50_000, CRYSTAL: 50_000, DEUTERIUM: 0 } } } });
};
const clear = (i: number): BaseCommand => ({ kind: 'CLEAR', id: confirmed().doc.obstacles[i]!.id });
const clearing = (v: BaseViewWire | undefined): number => v?.doc.obstacles.filter((o) => o.clearEndsAt !== undefined).length ?? -1;

function setup(answer: (n: number) => Promise<BaseViewWire>) {
  const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
  let n = 0;
  const v2Command = vi.spyOn(api, 'v2Command').mockImplementation(() => answer(n++));
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const start = confirmed();
  queries.setQueryData(keys.v2Base, start, { updatedAt: T0 });
  const onRefused = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queries}><ApiProvider api={api}>{children}</ApiProvider></QueryClientProvider>;
  const { result } = renderHook(() => useBaseCommand(onRefused), { wrapper });
  return { send: result.current, v2Command, onRefused, start, held: () => queries.getQueryData<BaseViewWire>(keys.v2Base), at: () => queries.getQueryState(keys.v2Base)?.dataUpdatedAt };
}

describe('a base command that cannot be sent', () => {
  for (const [name, error] of [['no network', new TypeError('Failed to fetch')], ['no server behind the address', new ApiError('UNREACHABLE', 'Lost contact', 502)]] as const) {
    it(`${name}: the guess is undone at once and the player is told`, async () => {
      const t = setup(() => Promise.reject(error));
      act(() => { expect(t.send(clear(0))).toBe(true); });
      expect(clearing(t.held())).toBe(1);
      await waitFor(() => { expect(t.onRefused).toHaveBeenCalledWith({ code: 'NETWORK' }); });
      expect(t.held()).toEqual(t.start);
      expect(t.at(), 'the clock keeps running from the moment the server spoke').toBe(T0);
    });
  }

  it('orders waiting behind it are not sent either, and it is said once', async () => {
    const t = setup(() => Promise.reject(new TypeError('Failed to fetch')));
    act(() => { t.send(clear(0)); t.send(clear(1)); t.send(clear(2)); });
    await waitFor(() => { expect(t.onRefused).toHaveBeenCalledTimes(1); });
    await act(async () => { await new Promise((r) => { setTimeout(r, 20); }); });
    expect(t.v2Command).toHaveBeenCalledTimes(1);
    expect(t.onRefused).toHaveBeenCalledTimes(1);
    expect(t.held()).toEqual(t.start);
  });

  it('what the server confirmed before the line dropped stays; the next order after it goes out', async () => {
    const after: BaseViewWire = { ...confirmed(4), trophies: 7 };
    const t = setup((n) => (n === 1 ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(n === 0 ? after : { ...after, version: 5 })));
    act(() => { t.send(clear(0)); t.send(clear(1)); });
    await waitFor(() => { expect(t.onRefused).toHaveBeenCalledTimes(1); });
    expect(t.held()).toEqual(after);
    act(() => { expect(t.send(clear(2))).toBe(true); });
    await waitFor(() => { expect(t.held()?.version).toBe(5); });
  });

  it('a refusal by the server is not a lost line: it says its own reason', async () => {
    const t = setup(() => Promise.reject(new ApiError('NO_BUILDER', 'No builder', 409)));
    act(() => { t.send(clear(0)); });
    await waitFor(() => { expect(t.onRefused).toHaveBeenCalledWith({ code: 'NO_BUILDER' }); });
  });
});
