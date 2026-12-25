import { inviteCodeOf } from '@astera/rules';
import { z } from 'zod';
import { ApiError } from '../api/client.js';
import type { Referrals } from '../api/referralSchemas.js';
import { PUBLISHER_ORIGIN } from './publisherPages.js';

/**
 * AN INVITE ON ITS WAY IN (owner 2026-12-23). `/i/CODE` opens the game with a friend's code. The visitor may play for a
 * while before signing up, so the code waits on this device; the server hears it once, right after the account exists.
 */
const CODE_KEY = 'astera:invite';
const SEAL_KEY = 'astera:seal';
const KEPT_MS = 30 * 86_400_000;
const keptSchema = z.object({ code: z.string(), at: z.number() });

/** Storage a browser may refuse outright: then the page's own memory has to do. */
const memory = new Map<string, string>();
function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return memory.get(key) ?? null; }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
  }
}

export const inviteLink = (code: string): string => `${PUBLISHER_ORIGIN}/i/${code}`;
/** The invite in a shared battle's post (owner 2026-12-25), one letter longer: who came by a film can be counted. */
export const filmLink = (code: string): string => `${inviteLink(code)}?v`;

const listeners = new Set<() => void>();
/** A code arrived while the game runs: an app link opened by a commander who is already playing. */
export function onInvite(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function keepInvite(code: string): void {
  write(CODE_KEY, JSON.stringify({ code, at: Date.now() }));
  for (const listener of listeners) listener();
}
export function forgetInvite(): void { write(CODE_KEY, null); }

/** The code waiting on this device, or null. */
export function pendingInvite(): string | null {
  let raw: unknown;
  try { raw = JSON.parse(read(CODE_KEY) ?? 'null'); } catch { return null; }
  const kept = keptSchema.safeParse(raw);
  if (!kept.success || Date.now() - kept.data.at > KEPT_MS) return null;
  return inviteCodeOf(kept.data.code);
}

const INVITE_PATH = /^\/i(?:\/([^/]*))?\/?$/u;
/** The code in an invite link's path, or null. */
export const inviteInPath = (path: string): string | null => inviteCodeOf(INVITE_PATH.exec(path)?.[1] ?? '');

let arrived = false;
let cameWith = '';
/** The query the invite link came with: the visit's own measuring still wants its source. */
export const arrivalSearch = (): string => cameWith;
/** This page was opened by an invite link. */
export const arrivedByInvite = (): boolean => arrived;

/** Before anything reads the address: an invite link leaves its code here and becomes the game's own address. */
export function captureInvite(): void {
  if (!INVITE_PATH.test(window.location.pathname)) return;
  const code = inviteInPath(window.location.pathname);
  cameWith = window.location.search === '?v' ? '?utm_source=battle_film' : window.location.search;
  if (code !== null) {
    keepInvite(code);
    arrived = true;
  }
  window.history.replaceState(null, '', '/');
}

/** A value this device makes for itself once. It says nothing about the player and outlives signing out. */
export function inviteSeal(): string {
  const kept = z.string().uuid().safeParse(read(SEAL_KEY));
  if (kept.success) return kept.data;
  const made = crypto.randomUUID();
  write(SEAL_KEY, made);
  return made;
}

/** The server's own no: the code is nobody's, or not for this account. */
const isRefusal = (error: unknown): boolean =>
  error instanceof ApiError && (error.code === 'INVITE_CODE_UNKNOWN' || error.code === 'INVITE_REFUSED');

type Redeemed = Referrals | 'refused' | null;
let sending: Promise<Redeemed> | null = null;
/**
 * Takes the waiting code to the server: the new state, `refused`, or null when nothing was settled. No network, a busy
 * server, a lost session or closed invites leave the code for the next visit.
 */
export function redeemInvite(api: { acceptInvite: (code: string, seal: string) => Promise<Referrals> }): Promise<Redeemed> {
  sending ??= (async () => {
    const code = pendingInvite();
    if (code === null) return null;
    try {
      const view = await api.acceptInvite(code, inviteSeal());
      forgetInvite();
      return view;
    } catch (error) {
      const refused = isRefusal(error);
      if (refused || (error instanceof ApiError && error.status === 400)) forgetInvite();
      return refused ? 'refused' : null;
    }
  })().finally(() => { sending = null; });
  return sending;
}
