import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { z } from 'zod';
import { copyText } from '../lib/clipboard.js';
import { inviteInPath, keepInvite, pendingInvite } from '../lib/invite.js';
import { PUBLISHER_ORIGIN } from '../lib/publisherPages.js';
import { runtime } from './runtime.js';

/** Invites in the Android app (owner 2026-12-23, `AsteraInvitePlugin.java`). An older app has no such plugin. */
interface AsteraInviteBridge {
  /** The code the Play Store was opened with; null after the first read. */
  installCode: () => Promise<unknown>;
  share: (options: { text: string }) => Promise<void>;
}
const bridge = registerPlugin<AsteraInviteBridge>('AsteraInvite');
const inApp = (): boolean => runtime() === 'android' && Capacitor.isPluginAvailable('AsteraInvite');

const installCodeSchema = z.object({ code: z.string().nullable() });
const openedSchema = z.object({ url: z.string().url() });

/** An App Link the phone opened the game with. Anything but this site's invite link is not ours to read. */
function codeInLink(value: unknown): string | null {
  const opened = openedSchema.safeParse(value);
  if (!opened.success) return null;
  const url = new URL(opened.data.url);
  return url.origin === PUBLISHER_ORIGIN ? inviteInPath(url.pathname) : null;
}

const LAUNCH_KEY = 'astera:invite:launch';
/** Android hands the launch link out again after every reload, and when a closed game is brought back: it counts once. */
function readLaunchLink(value: unknown): void {
  const code = codeInLink(value);
  if (code === null || localStorage.getItem(LAUNCH_KEY) === code) return;
  localStorage.setItem(LAUNCH_KEY, code);
  keepInvite(code);
}

/** At launch: the link that opened the app, the links that open it later, and the code it was installed with. */
export async function startNativeInvites(): Promise<void> {
  if (runtime() !== 'android') return;
  try {
    if (Capacitor.isPluginAvailable('App')) {
      void App.addListener('appUrlOpen', (opened) => {
        const code = codeInLink(opened);
        if (code !== null) keepInvite(code);
      });
      readLaunchLink(await App.getLaunchUrl());
    }
  } catch { /* the app opens as it would without a link */ }
  try {
    if (!inApp()) return;
    const { code } = installCodeSchema.parse(await bridge.installCode());
    if (code !== null && pendingInvite() === null) keepInvite(code);
  } catch { /* no store on this phone */ }
}

/** The phone's own share sheet; where there is none, the link goes to the clipboard. */
export async function shareInvite(text: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (inApp()) {
      await bridge.share({ text: `${text} ${url}` });
      return 'shared';
    }
    if (typeof navigator.share === 'function') {
      await navigator.share({ text, url });
      return 'shared';
    }
  } catch (error) {
    // Closed without sending: the player's own choice.
    if (error instanceof DOMException && error.name === 'AbortError') return 'shared';
  }
  return await copyText(url) ? 'copied' : 'failed';
}
