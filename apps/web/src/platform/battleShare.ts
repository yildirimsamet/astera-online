import { Capacitor, registerPlugin } from '@capacitor/core';
import { postIdIn } from '@astera/rules';
import { z } from 'zod';
import { runtime } from './runtime.js';

/** A battle's film on its way out of the Android app (owner 2026-12-25, `AsteraSharePlugin.java`). An older app has no such plugin. */
interface AsteraShareBridge {
  /** An empty film in the app's cache; the one before it goes. */
  begin: () => Promise<void>;
  /** The film's next piece, base64. */
  append: (options: { data: string }) => Promise<void>;
  /** Opens X's own composer with the film and the words, or the phone's list of apps. */
  share: (options: { text: string; to: ShareTo }) => Promise<unknown>;
  /** The link of a post on X, if that is what the clipboard holds; nothing else of it. `since` (ms): only if it was copied after. */
  pasted: (options: { since?: number }) => Promise<unknown>;
  /** Brings X to the front, or its site where there is no app. */
  visitX: () => Promise<void>;
}
export type ShareTo = 'x' | 'any';
const bridge = registerPlugin<AsteraShareBridge>('AsteraShare');
const openedSchema = z.object({ opened: z.enum(['x', 'any']) });
const pastedSchema = z.object({ link: z.string().nullable() });

/** An old WebView has no `VideoEncoder`: a film could never be made on it. */
export const canShareFilm = (): boolean => runtime() === 'android' && Capacitor.isPluginAvailable('AsteraShare') && typeof VideoEncoder !== 'undefined';

/** A piece the bridge carries in one message without holding the page up. */
const PIECE = 768 * 1024;
const base64 = (piece: Blob): Promise<string> => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => { done(typeof reader.result === 'string' ? reader.result.split(',')[1] ?? '' : ''); };
  reader.onerror = () => { fail(reader.error ?? new Error('The film could not be read')); };
  reader.readAsDataURL(piece);
});

/** Writes the film down on the phone and opens `to` with it. Answers what was opened: a phone without X shows its list. */
export async function sendFilm(film: Blob, text: string, to: ShareTo): Promise<ShareTo> {
  await bridge.begin();
  for (let at = 0; at < film.size; at += PIECE) await bridge.append({ data: await base64(film.slice(at, at + PIECE)) });
  return openedSchema.parse(await bridge.share({ text, to })).opened;
}

export async function pastedPost(since?: number): Promise<string | null> {
  const { link } = pastedSchema.parse(await bridge.pasted(since === undefined ? {} : { since }));
  return link !== null && postIdIn(link) !== null ? link : null;
}

export const visitX = (): Promise<void> => bridge.visitX();
