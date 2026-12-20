import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CountryCode } from '@astera/rules';
import type { CommunityPolicyConsent } from '../api/communityPolicySchemas.js';
import { describeError } from '../i18n/errors.js';
import { ClaimDialog } from '../onboarding/ClaimDialog.js';
import { Button } from '../v2/kit/Surface.js';

export type SandboxAuthMode = 'register' | 'login';

/**
 * MANDATORY REGISTER / SIGN-IN GATE FOR THE v2 GUEST SANDBOX (owner 2026-12-20).
 *
 * Triggered when the guest taps Attack (Test Raid) after training their first Swarm, or when a
 * returning player taps Sign In from the sandbox top bar.
 * - New commander: completes ClaimDialog -> server replays exact sandbox commands onto their new
 *   galaxy planet -> continues straight into the Practice Raid.
 * - Returning commander: signs into their existing account -> sandbox discarded cleanly.
 */
export function V2AuthGateModal({
  mode,
  onMode,
  onClaim,
  onLogin,
  onClose,
}: {
  mode: SandboxAuthMode;
  onMode: (next: SandboxAuthMode) => void;
  onClaim: (username: string, password: string, countryCode?: CountryCode, policy?: CommunityPolicyConsent) => Promise<void>;
  onLogin: (username: string, password: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [claimError, setClaimError] = useState<string | undefined>(undefined);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const userId = useId();
  const passId = useId();
  const userRef = useRef<HTMLInputElement>(null);

  if (mode === 'register') {
    return (
      <div className="fixed inset-0 z-[75]" data-testid="v2-sandbox-auth-register">
        <ClaimDialog
          planetName="Astera"
          introduction={t('base2.tutorial.authGate.intro')}
          {...(claimError !== undefined ? { error: claimError } : {})}
          onClaim={async (username, password, country, policy) => {
            setClaimError(undefined);
            try {
              await onClaim(username, password, country, policy);
            } catch (err) {
              setClaimError(describeError(err));
              throw err;
            }
          }}
          onSignIn={() => {
            setClaimError(undefined);
            onMode('login');
          }}
        />
      </div>
    );
  }

  const submitLogin = (): void => {
    if (busy) return;
    const u = loginUser.trim();
    if (!u || !loginPass) {
      setLoginError(t('landing.form.badName'));
      userRef.current?.focus();
      return;
    }
    setLoginError(undefined);
    setBusy(true);
    void (async () => {
      try {
        await onLogin(u, loginPass);
      } catch (err) {
        setLoginError(describeError(err));
        setBusy(false);
      }
    })();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center pb-[var(--consent-h,0px)] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('landing.form.headingLogin')}
      data-testid="v2-sandbox-auth-login"
    >
      <div className="absolute inset-0 bg-v2-void/75" onClick={busy ? undefined : onClose} />
      <form
        className="relative max-h-[calc(92*var(--app-vh))] w-full max-w-md overflow-y-auto rounded-t-sheet border border-b-0 border-v2-line bg-v2-panel px-4 pb-[calc(18px+env(safe-area-inset-bottom))] pt-4 font-v2-ui text-v2-ink shadow-2xl sm:rounded-sheet sm:border-b sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          submitLogin();
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-micro font-semibold uppercase tracking-wide text-v2-ink-3">Astera Online</p>
            <h2 className="mt-1 text-figure font-semibold leading-tight text-v2-ink">{t('landing.form.headingLogin')}</h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={t('base2.place.cancel')}
            className="rounded-control px-2 py-1 text-label text-v2-ink-2 hover:text-v2-ink"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 grid gap-3">
          <div>
            <label htmlFor={userId} className="block text-label font-medium text-v2-ink-2">
              {t('landing.form.nameLabel')}
            </label>
            <input
              id={userId}
              ref={userRef}
              type="text"
              autoComplete="username"
              value={loginUser}
              onChange={(e) => { setLoginUser(e.target.value); }}
              className="mt-1 w-full rounded-control border border-v2-line bg-v2-void/80 px-3 py-2.5 text-body text-v2-ink outline-none focus:border-v2-self"
              disabled={busy}
            />
          </div>
          <div>
            <label htmlFor={passId} className="block text-label font-medium text-v2-ink-2">
              {t('landing.form.passwordLabel')}
            </label>
            <input
              id={passId}
              type="password"
              autoComplete="current-password"
              value={loginPass}
              onChange={(e) => { setLoginPass(e.target.value); }}
              className="mt-1 w-full rounded-control border border-v2-line bg-v2-void/80 px-3 py-2.5 text-body text-v2-ink outline-none focus:border-v2-self"
              disabled={busy}
            />
          </div>
          {loginError && (
            <p role="alert" className="m-0 rounded-control border border-v2-hostile/50 bg-v2-hostile/15 px-3 py-2 text-label text-v2-hostile">
              {loginError}
            </p>
          )}
          <Button type="submit" variant="primary" className="w-full" disabled={busy}>
            {busy ? t('landing.form.submitBusy') : t('landing.form.submitLogin')}
          </Button>
          <button
            type="button"
            disabled={busy}
            onClick={() => { setLoginError(undefined); onMode('register'); }}
            className="mt-1 text-center text-label text-v2-self underline underline-offset-2 hover:text-v2-ink"
          >
            {t('base2.tutorial.authGate.switchRegister')}
          </button>
        </div>
      </form>
    </div>
  );
}
