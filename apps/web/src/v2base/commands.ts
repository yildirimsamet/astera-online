import { applyCommand, settleDoc, type BaseCommand } from '@astera/rules/base2d';
import type { BaseViewWire } from '../api/v2Schemas.js';

/**
 * A PRESS'S RESULT BEFORE THE ANSWER (notebook §10.7, step 4.4; EN-21). The base settled to the
 * server's now, the command applied by the same rules the server runs, and that now stamped on
 * the guess so the clock keeps running from it.
 */
export function predict(view: BaseViewWire, cmd: BaseCommand, now: number):
  { ok: true; view: BaseViewWire } | { ok: false; code: string; params?: Record<string, string | number> } {
  const r = applyCommand(settleDoc(view.doc, Math.max(now, view.doc.econ.settledAt)), cmd, now);
  return r.ok ? { ok: true, view: { ...view, serverNow: now, doc: r.doc } } : r;
}

/** An answer replaces what the phone holds unless the phone already holds a later version. */
export const newer = (held: BaseViewWire | undefined, incoming: BaseViewWire): boolean => held === undefined || incoming.version >= held.version;
