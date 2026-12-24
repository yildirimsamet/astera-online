import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';
import { commandCenterLevel, type BaseCommand, type BaseDoc } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { newer, ordersOut } from './baseQuery.js';
import { predict } from './commands.js';

export interface Refusal { code: string; params?: Record<string, string | number> }
/** A failed call as a refusal; without the server's own word it is the connection's. */
export const refusalOf = (error: unknown): Refusal => (error instanceof ApiError ? { code: error.code, ...(error.params ? { params: error.params } : {}) } : { code: 'NETWORK' });

const miningDockLevel = (doc: BaseDoc): number =>
  Math.max(0, ...doc.econ.buildings.filter((b) => b.type === 'MINING_DOCK').map((b) => b.level));

/** The order never reached the server: no network, or nobody answering for it. Anything else is the server's own word. */
const lostLine = (error: unknown): boolean => !(error instanceof ApiError) || error.code === 'UNREACHABLE';

/**
 * SEND A BASE COMMAND (notebook §10.7, step 4.4; EN-21). The guess goes on screen at once; wire
 * sends run strictly in order so rapid sequences (e.g. quick wall lines) arrive and confirm in
 * sequence without mid-batch flicker; a failure refetches the truth. A command the rules refuse
 * is not sent: `onRefused` hears why. Returns whether it went out.
 *
 * NO CONNECTION (owner 2026-12-22, D12-4: "Hemen geri al ve söyle"): the base goes back to what the server last confirmed
 * at once, the orders queued behind are dropped with it, and it is said once. Nothing is sent again later unseen.
 *
 * `onAnswered` hears when the last order out has been answered.
 */
export function useBaseCommand(onRefused: (refusal: Refusal) => void, onAnswered?: () => void): (cmd: BaseCommand) => boolean {
  const api = useApi();
  const queries = useQueryClient();
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** What the server last said, and when: where a lost order falls back to. */
  const confirmed = useRef<{ view: BaseViewWire; at: number } | null>(null);
  /** Raised when the line is lost: an order queued under an older count is not sent. */
  const lost = useRef(0);
  return useCallback((cmd: BaseCommand) => {
    const held = queries.getQueryData<BaseViewWire>(keys.v2Base);
    if (!held) return false;
    const prevKm = commandCenterLevel(held.doc.econ);
    const prevDock = miningDockLevel(held.doc);
    const anchor = queries.getQueryState(keys.v2Base)?.dataUpdatedAt ?? Date.now();
    const guess = predict(held, cmd, held.serverNow + (Date.now() - anchor));
    if (!guess.ok) {
      onRefused(guess.params === undefined ? { code: guess.code } : { code: guess.code, params: guess.params });
      return false;
    }
    const sent = ordersOut(queries);
    if (sent.orders.size === 0 || confirmed.current === null) confirmed.current = { view: held, at: anchor };
    queries.setQueryData(keys.v2Base, guess.view);
    const order = { at: Date.now() };
    sent.orders.add(order);
    const line = lost.current;
    queue.current = queue.current.then(async () => {
      if (line !== lost.current) return;
      try {
        const view = await api.v2Command(cmd);
        sent.orders.delete(order);
        confirmed.current = { view, at: Date.now() };
        if (sent.orders.size === 0) {
          if (newer(queries.getQueryData<BaseViewWire>(keys.v2Base), view)) queries.setQueryData(keys.v2Base, view);
          if (sent.heldBack) void queries.invalidateQueries({ queryKey: keys.v2Base });
          sent.heldBack = false;
          onAnswered?.();
        }
        // Refresh galaxy reads that depend on Command Center (probe cost, asteroid band, its reward tier) or Mining Dock (prospector hold).
        const nextKm = commandCenterLevel(view.doc.econ);
        const nextDock = miningDockLevel(view.doc);
        if (nextKm !== prevKm) {
          for (const queryKey of [keys.intel, keys.miningField, keys.miningStatus, keys.planet, keys.rewards]) {
            void queries.invalidateQueries({ queryKey });
          }
        } else if (nextDock !== prevDock) {
          for (const queryKey of [keys.miningStatus, keys.planet]) {
            void queries.invalidateQueries({ queryKey });
          }
        }
      } catch (error: unknown) {
        if (lostLine(error)) {
          lost.current += 1;
          sent.orders.clear();
          if (confirmed.current) queries.setQueryData(keys.v2Base, confirmed.current.view, { updatedAt: confirmed.current.at });
          onRefused({ code: 'NETWORK' });
        } else {
          sent.orders.delete(order);
          onRefused({ code: error instanceof ApiError ? error.code : 'OTHER' });
        }
        sent.heldBack = false;
        void queries.invalidateQueries({ queryKey: keys.v2Base });
      }
    });
    return true;
  }, [api, queries, onRefused, onAnswered]);
}
