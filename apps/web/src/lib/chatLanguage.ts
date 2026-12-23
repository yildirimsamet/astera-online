import { useSyncExternalStore } from 'react';
import i18n, { currentLanguage } from '../i18n/index.js';
import { isLanguage, type Language } from '../i18n/languages.js';

const STORAGE_KEY = 'astera.chat.language.v1';
const listeners = new Set<() => void>();
/** The pick a blocked or full store could not keep: it stands for this visit. */
let unsaved: Language | null = null;

function chatLanguage(): Language {
  if (unsaved !== null) return unsaved;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
    // A blocked preference store must not prevent the chat from opening.
  }
  return currentLanguage();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  i18n.on('languageChanged', listener);
  return () => {
    listeners.delete(listener);
    i18n.off('languageChanged', listener);
  };
}

export function setChatLanguage(next: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, next);
    unsaved = null;
  } catch {
    unsaved = next;
  }
  for (const listener of [...listeners]) listener();
}

/** The galaxy room the player reads: their own pick, else the game's language. The chat and every count of it ask here. */
export const useChatLanguage = (): Language => useSyncExternalStore(subscribe, chatLanguage);
