import type { CommunityPolicyConsent } from '../src/api/communityPolicySchemas.js';
import { COMMUNITY_POLICY_VERSION } from '@astera/rules';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n/index.js';
import { CountryPicker } from '../src/v2/identity/CountryPicker.js';
import { Flag } from '../src/v2/identity/Flag.js';
import { isCountryCode } from '@astera/rules';
import { browserTimeZone, countryOfTimeZone, detectCountry } from '../src/v2/identity/country.js';
import { TIME_ZONE_COUNTRIES } from '../src/v2/identity/timeZoneCountries.js';
import { ClaimDialog } from '../src/onboarding/ClaimDialog.js';
import { ProfilePage } from '../src/shell/ProfilePage.js';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

afterEach(async () => {
  await i18n.changeLanguage('en');
});

const english = { languages: ['en-US'], language: 'en-US' };
const austrian = { languages: ['de-AT'], language: 'de-AT' };

/** The test machine's own clock must never decide a default. */
function stubTimeZone(timeZone: string): void {
  const formatter = new Intl.DateTimeFormat();
  const real = formatter.resolvedOptions.bind(formatter);
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function resolved(this: Intl.DateTimeFormat) {
    return { ...real(), timeZone };
  });
}

describe('country identity', () => {
  it('draws the authored SVG flag with a localised accessible name', () => {
    render(<Flag code="TR" language="en" />);
    const flag = screen.getByRole('img', { name: 'Türkiye' });
    expect(flag.getAttribute('src')).toMatch(/tr\.svg/);
  });

  it('falls back to the two-letter code when no flag exists', () => {
    render(<Flag code="XX" language="en" />);
    expect(screen.getByLabelText('XX')).toHaveTextContent('XX');
  });

  it('uses the device primary locale, then a clear language match, otherwise Türkiye', () => {
    expect(detectCountry({ languages: ['de-AT', 'en-US'], language: 'de-AT' })).toBe('AT');
    expect(detectCountry({ languages: ['en-US', 'tr-TR'], language: 'tr-TR' })).toBe('TR');
    expect(detectCountry({ languages: ['en-US'], language: 'ja' })).toBe('JP');
    expect(detectCountry({ languages: ['en-US'], language: 'en' })).toBe('TR');
    expect(detectCountry({ languages: ['tr', 'en'], language: 'tr' })).toBe('TR');
    expect(detectCountry({ languages: ['xx'], language: 'xx' })).toBe('TR');
  });

  it('prefers where the device clock is over the language it is set to', () => {
    expect(detectCountry(english, 'Europe/Istanbul')).toBe('TR');
    expect(detectCountry({ languages: ['tr-TR'], language: 'tr-TR' }, 'Europe/Berlin')).toBe('DE');
    expect(detectCountry(austrian, 'America/Sao_Paulo')).toBe('BR');
    for (const [zone, country] of [
      ['Asia/Tokyo', 'JP'], ['Australia/Sydney', 'AU'], ['Africa/Lagos', 'NG'], ['America/Mexico_City', 'MX'],
      ['Europe/London', 'GB'], ['Asia/Kolkata', 'IN'], ['Europe/Kyiv', 'UA'], ['Europe/Zurich', 'CH'],
      ['America/Toronto', 'CA'], ['Asia/Shanghai', 'CN'], ['America/New_York', 'US'],
    ] as const) {
      expect(detectCountry(english, zone), zone).toBe(country);
    }
  });

  it('reads the legacy identifiers Chrome and Safari can still report', () => {
    for (const [zone, country] of [
      ['Asia/Calcutta', 'IN'], ['Europe/Kiev', 'UA'], ['Asia/Katmandu', 'NP'], ['Asia/Saigon', 'VN'],
      ['Asia/Istanbul', 'TR'], ['Turkey', 'TR'], ['US/Eastern', 'US'], ['America/Buenos_Aires', 'AR'],
    ] as const) {
      expect(countryOfTimeZone(zone), zone).toBe(country);
    }
  });

  it('keeps a merged IANA zone in its own country', () => {
    for (const [zone, country] of [
      ['Europe/Oslo', 'NO'], ['Europe/Amsterdam', 'NL'], ['Atlantic/Reykjavik', 'IS'], ['Iceland', 'IS'], ['Europe/Vaduz', 'LI'],
    ] as const) {
      expect(countryOfTimeZone(zone), zone).toBe(country);
    }
  });

  it('falls back to the language for a clock that names no place', () => {
    for (const zone of ['UTC', 'Etc/UTC', 'Etc/GMT-3', '+03:00', 'Mars/Olympus', '', 'Atlantic/Jan_Mayen']) {
      expect(countryOfTimeZone(zone), zone).toBeUndefined();
      expect(detectCountry(austrian, zone), zone).toBe('AT');
    }
    expect(detectCountry(austrian)).toBe('AT');
  });

  it('lists every zone once, under a known country', () => {
    const seen = new Set<string>();
    for (const [country, zones] of Object.entries(TIME_ZONE_COUNTRIES)) {
      expect(isCountryCode(country), country).toBe(true);
      for (const zone of zones.split(' ')) {
        expect(seen.has(zone), zone).toBe(false);
        seen.add(zone);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(418);
  });

  it('reads the browser clock and survives an Intl failure', () => {
    stubTimeZone('Asia/Tokyo');
    expect(browserTimeZone()).toBe('Asia/Tokyo');
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => { throw new RangeError('no Intl'); });
    expect(browserTimeZone()).toBeUndefined();
  });
});

describe('the country picker', () => {
  it('keeps its search field at a comfortable touch height', () => {
    render(<CountryPicker value="TR" onSelect={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('searchbox')).toHaveClass('gk-field__input');
  });

  /** C26 (2026-11-15): the picker is a kit plate — rows a thumb's height, the chosen one lit and ticked. */
  it('is drawn in the game kit, the chosen country lit and ticked', async () => {
    render(<CountryPicker value="TR" onSelect={vi.fn()} onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Choose your country' });
    const names = [dialog, ...dialog.querySelectorAll('[class]')].flatMap((node) => (node.getAttribute('class') ?? '').split(/\s+/));
    expect(names.filter((name) => /(^|-)v2(-|$)/.test(name))).toEqual([]);
    const list = screen.getByRole('list', { name: 'Countries' });
    const chosen = within(list).getByRole('button', { name: /Türkiye/ });
    expect(chosen).toHaveAttribute('aria-pressed', 'true');
    expect(chosen.querySelector('.gk-glyph')).not.toBeNull();
    await userEvent.setup().click(within(list).getByRole('button', { name: /Japan/ }));
    expect(within(list).getByRole('button', { name: /Japan/ })).toHaveAttribute('aria-pressed', 'true');
    expect(chosen).toHaveAttribute('aria-pressed', 'false');
    expect(within(dialog).getByText('Japan', { selector: '.gk-cpick__now span' })).toBeInTheDocument();
  });

  it('opens above the game dock when launched from a sheet', async () => {
    const onClose = vi.fn();
    const { container } = render(
      <div className="relative z-40">
        <CountryPicker value="TR" onSelect={vi.fn()} onClose={onClose} />
      </div>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Choose your country' });
    expect(container).not.toContainElement(dialog);
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog).toHaveClass('z-[60]');

    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('keeps the current country first and returns a new selection', async () => {
    const onSelect = vi.fn();
    render(<CountryPicker value="DE" onSelect={onSelect} onClose={vi.fn()} />);

    const list = screen.getByRole('list', { name: 'Countries' });
    expect(within(list).getAllByRole('button')[0]).toHaveAccessibleName(/Germany/);
    await userEvent.setup().click(within(list).getByRole('button', { name: /Japan/ }));
    expect(onSelect).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Confirm country' }));
    expect(onSelect).toHaveBeenCalledWith('JP');
  });

  it('folds Turkish dotted and dotless i while searching local country names', async () => {
    await i18n.changeLanguage('tr');
    const onSelect = vi.fn();
    render(<CountryPicker value="TR" onSelect={onSelect} onClose={vi.fn()} />);

    await userEvent.setup().type(screen.getByRole('searchbox'), 'isp');
    const list = screen.getByRole('list', { name: 'Ülkeler' });
    expect(within(list).getAllByRole('button')).toHaveLength(1);
    await userEvent.setup().click(within(list).getByRole('button', { name: /İspanya/ }));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ülkeyi onayla' }));
    expect(onSelect).toHaveBeenCalledWith('ES');
  });

  it('starts the claim from the country of the device clock', async () => {
    stubTimeZone('Europe/Berlin');
    render(<ClaimDialog planetName="Kestrel" onClaim={vi.fn()} onSignIn={vi.fn()} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Commander name'), 'NewPilot');
    await user.click(screen.getByRole('button', { name: 'Continue with this name' }));
    expect(screen.getByRole('button', { name: /Germany/ })).toBeInTheDocument();
  });

  it('carries the selected country into the registration claim', async () => {
    stubTimeZone('America/New_York');
    const onClaim = vi.fn(() => Promise.resolve());
    render(<ClaimDialog planetName="Kestrel" onClaim={onClaim} onSignIn={vi.fn()} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Commander name'), 'NewPilot');
    await user.click(screen.getByRole('button', { name: 'Continue with this name' }));
    await user.click(screen.getByRole('button', { name: /United States/ }));
    await user.type(screen.getByRole('searchbox'), 'Japan');
    await user.click(within(screen.getByRole('list', { name: 'Countries' })).getByRole('button', { name: 'Japan' }));
    await user.click(screen.getByRole('button', { name: 'Confirm country' }));
    expect(screen.getByRole('button', { name: /Japan/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Password'), 'a-real-password');
    await user.click(screen.getByRole('button', { name: 'Join the galaxy' }));
    expect(onClaim).toHaveBeenCalledWith('NewPilot', 'a-real-password', 'JP', policyProof);
  });

  it('uses the v2 identity surface and marks a refused field accessibly', async () => {
    render(<ClaimDialog planetName="Kestrel" onClaim={vi.fn()} onSignIn={vi.fn()} />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading')).toHaveClass('v2-auth-heading');
    expect(dialog).toHaveAccessibleName(within(dialog).getByRole('heading').textContent);
    // Nothing typed yet: no complaint, and the press waits for a name.
    expect(within(dialog).getByLabelText('Commander name')).toHaveAttribute('aria-invalid', 'false');
    expect(within(dialog).getByRole('button', { name: 'Continue with this name' })).toBeDisabled();
    await userEvent.setup().type(within(dialog).getByLabelText('Commander name'), 'NewPilot');
    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Continue with this name' }));
    expect(dialog).toHaveAccessibleName(within(dialog).getByRole('heading').textContent);
  });

  it('corrects a taken commander name through Back while keeping the password', async () => {
    const onClaim = vi.fn(() => Promise.reject(new Error('taken')));
    const view = render(<ClaimDialog planetName="Kestrel" onClaim={onClaim} onSignIn={vi.fn()} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Commander name'), '李 小龙');
    await user.click(screen.getByRole('button', { name: 'Continue with this name' }));
    await user.type(screen.getByLabelText('Password'), 'a-real-password');
    await user.click(screen.getByRole('button', { name: 'Join the galaxy' }));
    view.rerender(<ClaimDialog planetName="Kestrel" onClaim={onClaim} onSignIn={vi.fn()} error="Name taken" />);
    expect(screen.getByLabelText('Commander name')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'false');
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.clear(screen.getByLabelText('Commander name'));
    await user.type(screen.getByLabelText('Commander name'), 'عَلِيّ');
    await user.click(screen.getByRole('button', { name: 'Continue with this name' }));
    expect(screen.getByLabelText('Password')).toHaveValue('a-real-password');
    await user.click(screen.getByRole('button', { name: 'Join the galaxy' }));
    expect(onClaim).toHaveBeenLastCalledWith('عَلِيّ', 'a-real-password', expect.any(String), policyProof);
  });

  it('marks only the field that failed local validation', async () => {
    render(<ClaimDialog planetName="Kestrel" onClaim={vi.fn()} onSignIn={vi.fn()} />);
    const user = userEvent.setup();
    const name = screen.getByLabelText('Commander name');
    await user.type(name, 'A');
    // The press is closed until the name is good, so the field says why at once (c014a771 closed it silently).
    expect(screen.getByRole('button', { name: 'Continue with this name' })).toBeDisabled();
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Use 2–32 letters, numbers, underscores or single spaces, in any language.')).toBeInTheDocument();
    await user.type(name, 'lice');
    expect(name).toHaveAttribute('aria-invalid', 'false');
    await user.click(screen.getByRole('button', { name: 'Continue with this name' }));
    const password = screen.getByLabelText('Password');
    await user.type(password, 'short');
    expect(screen.getByRole('button', { name: 'Join the galaxy' })).toBeDisabled();
    expect(password).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAttribute('aria-invalid', 'false');
  });

  it('hides the previous name refusal while a corrected claim is pending', async () => {
    let finish: (() => void) | undefined;
    const onClaim = vi.fn()
      .mockRejectedValueOnce(new Error('taken'))
      .mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    const view = render(<ClaimDialog planetName="Kestrel" onClaim={onClaim} onSignIn={vi.fn()} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Commander name'), 'First Pilot');
    await user.click(screen.getByRole('button', { name: 'Continue with this name' }));
    await user.type(screen.getByLabelText('Password'), 'a-real-password');
    await user.click(screen.getByRole('button', { name: 'Join the galaxy' }));
    view.rerender(<ClaimDialog planetName="Kestrel" onClaim={onClaim} onSignIn={vi.fn()} error="Name taken" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Name taken');
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.clear(screen.getByLabelText('Commander name'));
    await user.type(screen.getByLabelText('Commander name'), 'Second Pilot');
    await user.click(screen.getByRole('button', { name: 'Continue with this name' }));
    expect(screen.getByLabelText('Password')).toHaveValue('a-real-password');
    await user.click(screen.getByRole('button', { name: 'Join the galaxy' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    finish?.();
  });

  it('updates the commander country from the account menu', async () => {
    const onCountryChange = vi.fn(() => Promise.resolve());
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const api = new Api({ fetch: vi.fn() as unknown as typeof globalThis.fetch });
    render(
      <QueryClientProvider client={client}>
        <ApiProvider api={api}>
          <ProfilePage name="Orion" country="TR" onCountryChange={onCountryChange} onSignOut={vi.fn()} onBack={vi.fn()} />
        </ApiProvider>
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Türkiye/ }));
    await user.type(screen.getByRole('searchbox'), 'Spain');
    await user.click(within(screen.getByRole('list', { name: 'Countries' })).getByRole('button', { name: 'Spain' }));
    await user.click(screen.getByRole('button', { name: 'Confirm country' }));
    expect(onCountryChange).toHaveBeenCalledWith('ES');
  });
});

const policyProof: CommunityPolicyConsent = { version: COMMUNITY_POLICY_VERSION, locale: 'en' };
