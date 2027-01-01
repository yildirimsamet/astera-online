import { render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/i18n/index.js';
import { LanguagePicker } from '../src/game-ui/index.js';
import { LANGUAGE_LABEL, languageOrder, detectLanguage, type Language } from '../src/i18n/languages.js';
import { PublicLanding } from '../src/landing/public/PublicLanding.js';
import { LanguageSwitch } from '../src/ui/LanguageSwitch.js';

/** THE PLAYER'S OWN LANGUAGE FIRST, THE REST A TO Z BY THEIR ENGLISH NAMES (owner 2027-01-01): a global game, not a Turkish one. */
const nav = (...languages: string[]) => ({ language: languages[0] ?? '', languages });
const device = (...tags: string[]) => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(tags);
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(tags[0] ?? '');
};
const names = (order: Language[]) => order.map((l) => LANGUAGE_LABEL[l]);

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

describe('the order', () => {
  it.each([
    ['en', ['en', 'fr', 'de', 'ja', 'es', 'tr']],
    ['tr', ['tr', 'en', 'fr', 'de', 'ja', 'es']],
    ['ja', ['ja', 'en', 'fr', 'de', 'es', 'tr']],
  ] as const)('puts %s first and the rest A to Z', (own, order) => { expect(languageOrder(own)).toEqual(order); });

  it('takes the player\'s choice, then the phone\'s language, then English', () => {
    expect(detectLanguage(nav('de-DE'))).toBe('de');
    expect(detectLanguage(nav('ko-KR'))).toBe('en');
    localStorage.setItem('astera.language', 'fr');
    expect(detectLanguage(nav('de-DE'))).toBe('fr');
  });
});

describe('every list of languages', () => {
  it('the flags: a room read in Turkish does not bring its flag forward', () => {
    device('ko-KR');
    render(<LanguagePicker label="L" value="tr" onChange={() => undefined} />);
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(names(['en', 'fr', 'de', 'ja', 'es', 'tr']));
  });
  it('the flags stay put under the finger that picks one', () => {
    device('de-DE');
    const { rerender } = render(<LanguagePicker label="L" value="de" onChange={() => undefined} />);
    localStorage.setItem('astera.language', 'tr');
    rerender(<LanguagePicker label="L" value="tr" onChange={() => undefined} />);
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(names(['de', 'en', 'fr', 'ja', 'es', 'tr']));
  });
  it('the dropdown', () => {
    device('es-MX');
    render(<LanguageSwitch />);
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(names(['es', 'en', 'fr', 'de', 'ja', 'tr']));
  });
  it('the public page, by the language it is written in', () => {
    const page = new DOMParser().parseFromString(renderToStaticMarkup(<PublicLanding language="en" />), 'text/html');
    expect([...page.querySelectorAll('.landing-locale-menu a')].map((a) => a.textContent)).toEqual(names(['en', 'fr', 'de', 'ja', 'es', 'tr']));
  });
});
