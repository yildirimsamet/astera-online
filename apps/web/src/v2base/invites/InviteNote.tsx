import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { INVITE_CODE_LENGTH, REFERRAL, inviteCodeOf } from '@astera/rules';
import { ApiError } from '../../api/client.js';
import { useApi } from '../../api/context.js';
import { forgetInvite, keepInvite, pendingInvite } from '../../lib/invite.js';

/**
 * WHO CALLED THIS VISITOR, on the sign-up screen (owner 2026-12-23). A link has already left its code on the device; a
 * code told by voice is typed here. It never holds a sign-up back: without an answer the code simply waits.
 */
export function InviteNote() {
  const { t } = useTranslation();
  const api = useApi();
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [offered, setOffered] = useState(false);
  const [typed, setTyped] = useState(() => pendingInvite() ?? '');
  const [answer, setAnswer] = useState<{ code: string; name: string | null } | 'unknown' | null>(null);
  const code = inviteCodeOf(typed);

  useEffect(() => {
    let live = true;
    api.authCapabilities().then((doors) => { if (live) setOffered(doors.referrals === true); }, () => undefined);
    return () => { live = false; };
  }, [api]);

  useEffect(() => {
    setAnswer(null);
    if (!offered || code === null) return undefined;
    let live = true;
    api.inviteFrom(code).then(
      ({ name }) => {
        if (!live) return;
        keepInvite(code);
        setAnswer({ code, name });
      },
      (error: unknown) => {
        if (!live) return;
        const unknown = error instanceof ApiError && error.code === 'INVITE_CODE_UNKNOWN';
        if (unknown) forgetInvite();
        else keepInvite(code);
        setOpen(true);
        setAnswer(unknown ? 'unknown' : { code, name: null });
      },
    );
    return () => { live = false; };
  }, [api, code, offered]);

  if (!offered) return null;
  if (answer !== null && answer !== 'unknown') {
    return (
      <p className="v2-auth-note" role="note">
        <b className="block text-v2-ink">{answer.name === null ? t('invite.saved', { code: answer.code }) : t('invite.from', { name: answer.name })}</b>
        {t('invite.steps', { level: REFERRAL.friendLevel, gems: REFERRAL.friendGems })}
      </p>
    );
  }
  if (!open) {
    // A code from the link is being asked about: the closed question would only flash.
    if (code !== null) return null;
    return <button type="button" className="v2-auth-link" onClick={() => { setOpen(true); }}>{t('invite.ask')}</button>;
  }
  return (
    <div className="v2-auth-field">
      <label className="v2-auth-label" htmlFor={fieldId}>{t('invite.code')}</label>
      <input
        id={fieldId}
        name="invite"
        className={`v2-auth-input${answer === 'unknown' ? ' v2-auth-input--bad' : ''}`}
        aria-invalid={answer === 'unknown'}
        value={typed}
        onChange={(event) => { setTyped(event.target.value); }}
        // The form's own press is "continue with this name"; Enter here only means the code is complete.
        onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={INVITE_CODE_LENGTH * 2}
      />
      {answer === 'unknown' && <p className="v2-auth-error" role="alert">{t('errors.INVITE_CODE_UNKNOWN')}</p>}
    </div>
  );
}
