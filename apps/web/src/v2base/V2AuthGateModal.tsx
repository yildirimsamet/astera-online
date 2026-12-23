import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CountryCode } from '@astera/rules';
import type { CommunityPolicyConsent } from '../api/communityPolicySchemas.js';
import { GameButton, Glyph } from '../game-ui/index.js';
import { describeError } from '../i18n/errors.js';
import { validUsername } from '../lib/credentials.js';
import { ClaimDialog } from '../onboarding/ClaimDialog.js';
import { InviteNote } from './invites/InviteNote.js';

export type SandboxAuthMode = 'register' | 'login';

/**
 * MANDATORY REGISTER / SIGN-IN GATE FOR THE v2 GUEST SANDBOX (owner 2026-12-20).
 *
 * Uses the game-ui framed metallic dialog (`gk-skin`, `gk-dialog`, `gk-plate`, `gk-bolts`)
 * for both registration and sign-in so it matches every other modal in Astera Online v2.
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
          onClose={onClose}
          invite={<InviteNote />}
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

  const canLogin = validUsername(loginUser) && loginPass.length > 0;
  const loginLabel = busy ? t('landing.form.submitBusy') : t('landing.form.submitLogin');

  const submitLogin = (): void => {
    if (busy || !canLogin) return;
    const u = loginUser.trim();
    if (!validUsername(u) || !loginPass) {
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
      className="gk gk-scrim gk-skin v2-auth-scrim fixed inset-0 z-[75]"
      role="dialog"
      aria-modal="true"
      aria-label={t('landing.form.headingLogin')}
      data-testid="v2-sandbox-auth-login"
    >
      <div className="absolute inset-0" onClick={busy ? undefined : onClose} />
      <form
        className="gk-dialog gk-dialog--info gk-plate gk-bolts v2-auth-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          submitLogin();
        }}
      >
        <div className="gk-dialog__ribbon gk-display gk-outlined">
          {t('landing.form.headingLogin')}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          aria-label={t('base2.place.cancel')}
          className="v2-auth-close"
        >
          <Glyph id="close" className="gk-glyph" />
        </button>

        <div className="v2-auth-body">
          <div className="v2-auth-field">
            <label htmlFor={userId} className="v2-auth-label">
              {t('landing.form.nameLabel')}
            </label>
            <input
              id={userId}
              ref={userRef}
              type="text"
              autoComplete="username"
              value={loginUser}
              onChange={(e) => { setLoginUser(e.target.value); }}
              className="v2-auth-input"
              disabled={busy}
            />
          </div>
          <div className="v2-auth-field">
            <label htmlFor={passId} className="v2-auth-label">
              {t('landing.form.passwordLabel')}
            </label>
            <input
              id={passId}
              type="password"
              autoComplete="current-password"
              value={loginPass}
              onChange={(e) => { setLoginPass(e.target.value); }}
              className="v2-auth-input"
              disabled={busy}
            />
          </div>

          {loginError && (
            <p role="alert" className="v2-auth-error">
              {loginError}
            </p>
          )}

          <div className="mt-3">
            <GameButton submit wide tone="action" heavy pending={busy} disabledReason={!canLogin ? loginLabel : null} onPress={() => undefined}>
              {loginLabel}
            </GameButton>
          </div>

          <div className="v2-auth-links justify-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => { setLoginError(undefined); onMode('register'); }}
              className="v2-auth-link"
            >
              {t('base2.tutorial.authGate.switchRegister')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
