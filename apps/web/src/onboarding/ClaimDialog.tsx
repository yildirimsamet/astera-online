import { COMMUNITY_POLICY_VERSION } from '@astera/rules';
import type { CommunityPolicyConsent } from '../api/communityPolicySchemas.js';
import { CommunityPolicyNotice } from '../screens/CommunityPolicy.js';
import { matchLanguage } from '../i18n/languages.js';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MIN_PASSWORD, validUsername } from '../lib/credentials.js';
import { GameButton, Glyph } from '../game-ui/index.js';
import type { CountryCode } from '@astera/rules';
import { CountryPicker } from '../v2/identity/CountryPicker.js';
import { useNativeBack } from '../platform/nativeBack.js';
import { Flag } from '../v2/identity/Flag.js';
import { observe, ANALYTICS_READY_EVENT } from '../lib/playerAnalytics/runtime.js';
import { isAppActive, watchAppActivity } from '../platform/activity.js';
import { browserTimeZone, countryName, detectCountry } from '../v2/identity/country.js';

/**
 * THE WALL, AT THE ONE MOMENT THE PLAYER WANTS SOMETHING. D56.
 *
 * Two steps, one `<form>` so browser password managers capture both username and password
 * together. Styled with the game-ui framed metallic dialog (`gk-skin`, `gk-dialog`, `gk-plate`,
 * `gk-bolts`) to match the rest of v2 seamlessly.
 */
export function ClaimDialog({
  planetName,
  onClaim,
  onSignIn,
  onClose,
  error,
  introduction,
  invite,
}: {
  planetName: string;
  onClaim: (username: string, password: string, countryCode?: CountryCode, policy?: CommunityPolicyConsent) => Promise<void>;
  onSignIn: () => void;
  /** Optional close button for modal contexts where the player may return to the sandbox. */
  onClose?: () => void;
  /** A refusal from the claim, already translated. */
  error?: string;
  /** Shown before the final commitment; describes this opening's actual contents. */
  introduction?: string;
  /** Who called this visitor, on the first step (`v2base/invites/InviteNote.tsx`). */
  invite?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const [step, setStep] = useState<'name' | 'password'>('name');
  useEffect(() => {
    const capture = () => { if (isAppActive()) observe('claim_step_visible', { phase: step }, 'live'); };
    capture(); const stop = watchAppActivity(capture);
    window.addEventListener(ANALYTICS_READY_EVENT, capture);
    return () => { stop(); window.removeEventListener(ANALYTICS_READY_EVENT, capture); };
  }, [step]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [problemField, setProblemField] = useState<'name' | 'password' | null>(null);
  const [busy, setBusy] = useState(false);
  const [submittedUsername, setSubmittedUsername] = useState<string | null>(null);
  const [countryCode, setCountryCode] = useState<CountryCode>(() => detectCountry(navigator, browserTimeZone()));
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const nameId = useId();
  const passwordId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (step === 'name') nameRef.current?.focus();
    else passwordRef.current?.focus();
  }, [step]);
  useEffect(() => {
    if (error && step === 'password') passwordRef.current?.focus();
  }, [error, step]);

  const naming = step === 'name';
  const nameOk = validUsername(username);
  const passOk = password.length >= MIN_PASSWORD;
  const canSubmit = naming ? nameOk : nameOk && passOk;
  const submitLabel = busy
    ? t('onboarding.claim.working')
    : naming
      ? t('onboarding.claim.next')
      : t('onboarding.claim.submit');
  const backToName = (): void => {
    setProblem(null);
    setProblemField(null);
    setStep('name');
  };
  useNativeBack(panel, busy ? () => undefined : naming ? onClose : backToName);
  // The press stays closed until the field is good, so a field already typed in says why at once.
  const liveField = naming ? (username.trim() !== '' && !nameOk ? 'name' : null) : (password !== '' && !passOk ? 'password' : null);
  const badField = problemField ?? liveField;
  const liveProblem = liveField === 'name'
    ? t('landing.form.badName')
    : liveField === 'password' ? t('landing.form.shortPassword', { count: MIN_PASSWORD }) : undefined;
  const complaint = problem ?? liveProblem ?? (!busy && submittedUsername === username.trim() ? error : undefined);
  const serverComplaint = !problem && !busy && submittedUsername === username.trim() && !!error;

  const submit = (): void => {
    if (busy) return;

    if (!validUsername(username)) {
      setProblem(t('landing.form.badName'));
      setProblemField('name');
      nameRef.current?.focus();
      return;
    }
    if (naming) {
      setProblem(null);
      setProblemField(null);
      setStep('password');
      return;
    }

    if (password.length < MIN_PASSWORD) {
      setProblem(t('landing.form.shortPassword', { count: MIN_PASSWORD }));
      setProblemField('password');
      return;
    }
    setProblem(null);
    setProblemField(null);
    setSubmittedUsername(username.trim());
    setBusy(true);
    void (async () => {
      try {
        await onClaim(username.trim(), password, countryCode, { version: COMMUNITY_POLICY_VERSION, locale: matchLanguage(i18n.resolvedLanguage) ?? 'en' });
      } catch {
        setBusy(false);
      }
    })();
  };

  return (
    <div
      ref={panel}
      className="gk gk-scrim gk-skin v2-auth-scrim"
      role="dialog"
      aria-modal="true"
      aria-label={naming
        ? t('onboarding.claim.headingName')
        : t('onboarding.claim.headingPassword', { name: username.trim() })}
    >
      <div className="absolute inset-0" onClick={busy ? undefined : onClose} />

      <form
        className="gk-dialog gk-dialog--info gk-plate gk-bolts v2-auth-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="gk-dialog__ribbon gk-display gk-outlined">
          {naming ? t('onboarding.claim.eyebrowName') : t('onboarding.claim.eyebrowPassword')}
        </div>

        {onClose && (
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={t('base2.place.cancel')}
            className="v2-auth-close"
          >
            <Glyph id="close" className="gk-glyph" />
          </button>
        )}

        <div className="v2-auth-body">
          <h2 className="v2-auth-heading">
            {naming
              ? t('onboarding.claim.headingName')
              : t('onboarding.claim.headingPassword', { name: username.trim() })}
          </h2>
          <p className="v2-auth-copy">
            {naming
              ? t('onboarding.claim.lineName', { name: planetName })
              : t('onboarding.claim.linePassword')}
          </p>

          {/* Keep username mounted for password managers; Back makes it editable. */}
          <div hidden={!naming} className="v2-auth-field">
            <label className="v2-auth-label" htmlFor={nameId}>
              {t('onboarding.claim.nameLabel')}
            </label>
            <input
              id={nameId}
              ref={nameRef}
              name="username"
              className={`v2-auth-input${badField === 'name' || serverComplaint ? ' v2-auth-input--bad' : ''}`}
              aria-invalid={badField === 'name' || serverComplaint}
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                setProblem(null);
                setProblemField(null);
              }}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={64}
              placeholder={t('landing.form.namePlaceholder')}
            />
          </div>

          {!naming && (
            <>
              <div className="v2-auth-field">
                <label className="v2-auth-label" htmlFor={passwordId}>
                  {t('onboarding.claim.passwordLabel')}
                </label>
                <input
                  id={passwordId}
                  ref={passwordRef}
                  name="password"
                  className={`v2-auth-input${badField === 'password' ? ' v2-auth-input--bad' : ''}`}
                  aria-invalid={badField === 'password'}
                  type="password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setProblem(null);
                    setProblemField(null);
                  }}
                  autoComplete="new-password"
                  maxLength={200}
                  placeholder={t('landing.form.passwordPlaceholder', { count: MIN_PASSWORD })}
                />
              </div>
              <button
                type="button"
                className="v2-auth-country"
                onClick={() => { setCountryPickerOpen(true); }}
              >
                <span className="v2-auth-label">{t('country.label')}</span>
                <Flag code={countryCode} language={i18n.resolvedLanguage ?? 'en'} />
                <span className="flex-1 truncate text-v2-ink">{countryName(countryCode, i18n.resolvedLanguage ?? 'en')}</span>
                <span className="text-v2-self">{t('country.change')}</span>
              </button>
            </>
          )}

          {complaint !== undefined && (
            <p className="v2-auth-error" role="alert">
              {complaint}
            </p>
          )}

          {naming && invite}
          {!naming && introduction && (
            <p className="v2-auth-note" role="note">
              {introduction}
            </p>
          )}
          {!naming ? <div className="mt-1"><CommunityPolicyNotice /></div> : null}

          <div className="mt-3">
            <GameButton submit wide tone="action" heavy pending={busy} disabledReason={!canSubmit ? submitLabel : null} onPress={() => undefined}>
              {submitLabel}
            </GameButton>
          </div>

          <div className="v2-auth-links">
            <button
              type="button"
              className="v2-auth-link"
              onClick={onSignIn}
            >
              {t('onboarding.haveAccount')}
            </button>
            {!naming && (
              <button
                type="button"
                className="v2-auth-link"
                onClick={backToName}
              >
                {t('onboarding.claim.back')}
              </button>
            )}
          </div>
        </div>
      </form>

      {countryPickerOpen && (
        <CountryPicker
          value={countryCode}
          onSelect={(next) => {
            setCountryCode(next);
            setCountryPickerOpen(false);
          }}
          onClose={() => { setCountryPickerOpen(false); }}
        />
      )}
    </div>
  );
}
