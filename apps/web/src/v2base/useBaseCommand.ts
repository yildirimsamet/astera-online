import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';
import { commandCenterLevel, type BaseCommand, type BaseDoc } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { newer, predict } from './commands.js';

export interface Refusal { code: string; params?: Record<string, string | number> }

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
 */
export function useBaseCommand(onRefused: (refusal: Refusal) => void): (cmd: BaseCommand) => boolean {
  const api = useApi();
  const queries = useQueryClient();
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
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
    if (pending.current === 0) confirmed.current = { view: held, at: anchor };
    queries.setQueryData(keys.v2Base, guess.view);
    pending.current += 1;
    const line = lost.current;
    queue.current = queue.current.then(async () => {
      if (line !== lost.current) return;
      try {
        const view = await api.v2Command(cmd);
        pending.current -= 1;
        confirmed.current = { view, at: Date.now() };
        if (pending.current === 0 && newer(queries.getQueryData<BaseViewWire>(keys.v2Base), view)) {
          queries.setQueryData(keys.v2Base, view);
        }
        // Refresh galaxy reads that depend on Command Center (probe cost, asteroid band) or Mining Dock (prospector hold).
        const nextKm = commandCenterLevel(view.doc.econ);
        const nextDock = miningDockLevel(view.doc);
        if (nextKm !== prevKm) {
          for (const queryKey of [keys.intel, keys.miningField, keys.miningStatus, keys.planet]) {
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
          pending.current = 0;
          if (confirmed.current) queries.setQueryData(keys.v2Base, confirmed.current.view, { updatedAt: confirmed.current.at });
          onRefused({ code: 'NETWORK' });
        } else {
          pending.current -= 1;
          onRefused({ code: error instanceof ApiError ? error.code : 'OTHER' });
        }
        void queries.invalidateQueries({ queryKey: keys.v2Base });
      }
    });
    return true;
  }, [api, queries, onRefused]);
}
