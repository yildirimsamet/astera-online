/**
 * THE SUPPORTED LANGUAGES, AND HOW A DEVICE IS ASKED WHICH ONE IT WANTS.
 *
 * Kept out of `index.ts` so the detector and the language switcher can both read
 * it without importing the i18next instance — a module that pulls in the whole
 * resource tree is a bad dependency for a button.
 *
 * ENGLISH IS THE FALLBACK (owner 2027-01-01; it was Turkish): a global game. Fallback here
 * means "what a device that asked for no supported language gets", so a phone set to
 * Korean lands on English. A device that asks for Japanese gets Japanese —
 * detection runs first and the fallback only catches what it misses.
 */

export const LANGUAGES = ['tr', 'en', 'fr', 'de', 'es', 'ja'] as const;
export type Language = (typeof LANGUAGES)[number];

/** What the switcher prints for each. Each language names itself, in itself. */
export const LANGUAGE_LABEL: Record<Language, string> = {
  tr: 'Türkçe',
  en: 'English',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
  ja: '日本語',
};

/** A to Z by their English names. */
const BY_ENGLISH_NAME: readonly Language[] = ['en', 'fr', 'de', 'ja', 'es', 'tr'];

/** How every list of languages is ordered (owner 2027-01-01): the player's own first, the rest A to Z by their English names. */
export const languageOrder = (own: Language): Language[] => [own, ...BY_ENGLISH_NAME.filter((language) => language !== own)];

/** The two-letter code on the chip in the header. */
export const LANGUAGE_SHORT: Record<Language, string> = {
  tr: 'TR',
  en: 'EN',
  fr: 'FR',
  de: 'DE',
  es: 'ES',
  ja: 'JA',
};

export const FALLBACK_LANGUAGE: Language = 'en';

/** Where a chosen language is remembered, so it survives a reload and a sign-out. */
export const LANGUAGE_STORAGE_KEY = 'astera.language';

export const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);

/**
 * Narrow a BCP-47 tag down to one of ours. `tr-TR` is Turkish; `en-GB` is English.
 *
 * Anything else returns null rather than the fallback, because the caller needs to
 * know the difference: a device asking for Korean has NOT asked for English, and
 * conflating the two here would make the stored-preference branch unreachable.
 */
export function matchLanguage(tag: string | undefined | null): Language | null {
  if (!tag) return null;
  const base = tag.toLowerCase().split('-')[0];
  return isLanguage(base) ? base : null;
}

/**
 * WHAT LANGUAGE THIS DEVICE IS IN, in the order the player would expect.
 *
 * 1. What they chose here before, if they ever did.
 * 2. Every language the browser reports, in the browser's own order of
 *    preference — `navigator.languages` and not just `navigator.language`,
 *    because a phone set to `de, en, tr` has said something useful about the
 *    second and third entries and reading only the first throws it away.
 * 3. English.
 */
export function detectLanguage(nav: Pick<Navigator, 'language' | 'languages'> = navigator): Language {
  // An explicitly shared public URL is authoritative; Wiki and game paths keep their policy.
  // This module is also consumed by Node-based contract tests and static publishing.
  const page: unknown = Reflect.get(globalThis, 'location');
  const pathname = typeof page === 'object' && page !== null && 'pathname' in page && typeof page.pathname === 'string' ? page.pathname : '';
  const route = /^\/(tr|en|fr|de|es|ja)\/?$/.exec(pathname)?.[1];
  if (isLanguage(route)) return route;
  const stored = readStored();
  if (stored) return stored;

  /**
   * `navigator.languages` is typed as always present and is not: Safari has
   * shipped versions where it is undefined, and a webview can leave it out
   * entirely. Spreading `undefined` throws, and it would throw on the very first
   * line of the app — so the guard stays and the lint rule is told why.
   */
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  const tags = [...(nav.languages ?? []), nav.language];
  for (const tag of tags) {
    const match = matchLanguage(tag);
    if (match) return match;
  }
  return FALLBACK_LANGUAGE;
}

/**
 * Storage can throw — Safari in private mode, a locked-down embedded webview —
 * and a language preference is never worth taking the game down for.
 */
export function readStored(): Language | null {
  try {
    const value = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguage(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeStored(language: Language): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Nothing to do. The choice holds for this session and is asked again next time.
  }
}
