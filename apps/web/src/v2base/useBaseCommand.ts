import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { BaseCommand } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { newer, predict } from './commands.js';

export interface Refusal { code: string; params?: Record<string, string | number> }

/**
 * SEND A BASE COMMAND (notebook §10.7, step 4.4; EN-21). The guess goes on screen at once; the
 * answer replaces it unless the phone already holds a later base; a failure refetches the truth.
 * A command the rules refuse is not sent: `onRefused` hears why. Returns whether it went out.
 */
export function useBaseCommand(onRefused: (refusal: Refusal) => void): (cmd: BaseCommand) => boolean {
  const api = useApi();
  const queries = useQueryClient();
  return useCallback((cmd: BaseCommand) => {
    const held = queries.getQueryData<BaseViewWire>(keys.v2Base);
    if (!held) return false;
    const anchor = queries.getQueryState(keys.v2Base)?.dataUpdatedAt ?? Date.now();
    const guess = predict(held, cmd, held.serverNow + (Date.now() - anchor));
    if (!guess.ok) {
      onRefused(guess.params === undefined ? { code: guess.code } : { code: guess.code, params: guess.params });
      return false;
    }
    queries.setQueryData(keys.v2Base, guess.view);
    api.v2Command(cmd).then((view) => {
      if (newer(queries.getQueryData<BaseViewWire>(keys.v2Base), view)) queries.setQueryData(keys.v2Base, view);
    }, (error: unknown) => {
      onRefused({ code: error instanceof ApiError ? error.code : 'NETWORK' });
      void queries.invalidateQueries({ queryKey: keys.v2Base });
    });
    return true;
  }, [api, queries, onRefused]);
}
