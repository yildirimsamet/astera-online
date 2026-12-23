import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { AccountSecurityEntry } from '../src/screens/AccountSecuritySheet.js';
import { PasswordResetSheet } from '../src/screens/PasswordResetSheet.js';
import i18n from '../src/i18n/index.js';
const observations = vi.hoisted(() => ({ observe: vi.fn<(name: string, properties: Record<string, unknown>, mode?: string) => void>(), analyticsRecording: () => true, analyticsHeaders: () => ({ 'x-analytics-visitor': 'visit' }), ANALYTICS_READY_EVENT: 'astera:analytics-ready' }));
vi.mock('../src/lib/playerAnalytics/runtime.js', () => observations);

beforeEach(async () => { observations.observe.mockClear(); await i18n.changeLanguage('en'); });
afterEach(() => { vi.unstubAllEnvs(); });
function setup(path: 'account' | 'reset' | 'pending' | 'change') {
  const requested: { path: string; body: unknown }[] = [];
  const challenge = { challengeId: '11111111-1111-4111-8111-111111111111', purpose: path === 'reset' ? 'reset' : path === 'change' ? 'change_new' : 'bind', expiresAt: new Date(Date.now() + 600000).toISOString(), resendAvailableAt: new Date(Date.now() + (path === 'reset' ? 60000 : -1)).toISOString() };
  const fetcher: typeof fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    requested.push({ path: url, body });
    const result = url.endsWith('/security') ? { enabled: true, loginMethod: path === 'change' ? 'email' : 'username', email: path === 'change' ? 'old@example.com' : null, maskedEmail: path === 'change' ? 'o•••@example.com' : null, verifiedAt: path === 'change' ? new Date().toISOString() : null,
      pending: path === 'pending' || path === 'change' ? { ...challenge, target: path === 'change' ? 'new@example.com' : 'pilot@example.com', deliveryStatus: requested.filter(call => call.path.endsWith('/security')).length > 1 ? 'failed' : 'queued' } : null }
      : url.endsWith('/verify') || url.endsWith('/complete') || url.endsWith('/confirm-new') ? { ok: true, reauthenticate: true }
      : challenge;
    return Promise.resolve(new Response(JSON.stringify(result), { status: 200, headers: { 'content-type': 'application/json' } }));
  };
  const api = new Api({ fetch: fetcher }); const ended = vi.fn(); api.onSessionEnded(ended);
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={queries}><ApiProvider api={api}>{path === 'reset' ? <PasswordResetSheet onClose={vi.fn()} /> : <AccountSecurityEntry />}</ApiProvider></QueryClientProvider>);
  return { requested, ended };
}
describe('account email surfaces', () => {
  it('observes visible recovery help separately from sending a recovery request', () => {
    vi.stubEnv('VITE_ASTERA_PLAYER_ANALYTICS', '1');
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 100));
    setup('reset');
    expect(observations.observe).toHaveBeenCalledWith('surface_visible', { surface: 'password_recovery', subject: 'password_reset' });
    expect(observations.observe.mock.calls.some(([name]) => name === 'recovery_result')).toBe(false);
  });
  it('uses the pending new address after resuming an email change, rather than the old verified one', async () => {
    const { ended } = setup('change');
    fireEvent.click(await screen.findByRole('button', { name: /change email/i }));
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '012345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    await waitFor(() => { expect(ended).toHaveBeenCalledWith('email', 'new@example.com'); });
  });
  it('shows a delayed delivery failure while the pending verification stays open', async () => {
    const { requested } = setup('pending');
    const entry = await screen.findByRole('button', { name: /add email/i });
    vi.useFakeTimers();
    try {
      fireEvent.click(entry);
      await act(async () => { await vi.advanceTimersByTimeAsync(5100); });
      expect(requested.filter(call => call.path.endsWith('/security'))).toHaveLength(2);
      expect(screen.getByRole('alert')).toHaveTextContent('The email could not be delivered');
      expect(screen.getByLabelText('Verification code')).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });
  it('explains the optional recovery benefit and switches to code verification before ending the session', async () => {
    const { requested, ended } = setup('account');
    fireEvent.click(await screen.findByRole('button', { name: /add email/i }));
    expect(screen.getByText(/username sign-in will stop/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'pilot@example.com' } });
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'correct-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    const code = await screen.findByLabelText('Verification code');
    expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    const user = userEvent.setup(); await user.click(code); await user.paste('012 345');
    expect(code).toHaveValue('012345');
    expect(ended).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    await waitFor(() => { expect(ended).toHaveBeenCalledWith('email', 'pilot@example.com'); });
    // This server never said it can keep the session: it would refuse the unknown word.
    expect(requested.find(r => r.path.endsWith('/verify'))?.body).toEqual({ challengeId: '11111111-1111-4111-8111-111111111111', code: '012345' });
  });
  it('stays signed in after the first email when the server can keep this device (owner 2026-12-23)', async () => {
    const requested: { path: string; body: unknown }[] = [];
    let verified = false;
    const challenge = { challengeId: '11111111-1111-4111-8111-111111111111', purpose: 'bind', expiresAt: new Date(Date.now() + 600000).toISOString(), resendAvailableAt: new Date().toISOString() };
    const fetcher: typeof fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      requested.push({ path: url, body: typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : null });
      if (url.endsWith('/email/verify')) verified = true;
      const result = url.endsWith('/security') ? { enabled: true, canKeepSession: true, loginMethod: verified ? 'email' : 'username', email: verified ? 'pilot@example.com' : null,
        maskedEmail: verified ? 'p•••@example.com' : null, verifiedAt: verified ? new Date().toISOString() : null, pending: verified ? null : { ...challenge, target: 'pilot@example.com', deliveryStatus: 'delivered' } }
        : url.endsWith('/refresh') ? { accountId: 'a1', username: 'vantage', displayName: 'Vantage', country: 'TR', accessToken: 'new', loginEmail: 'pilot@example.com' }
          : { ok: true, reauthenticate: false };
      return Promise.resolve(new Response(JSON.stringify(result), { status: 200, headers: { 'content-type': 'application/json' } }));
    };
    const api = new Api({ fetch: fetcher }); const ended = vi.fn(); api.onSessionEnded(ended);
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ApiProvider api={api}><AccountSecurityEntry /></ApiProvider></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: /add email/i }));
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '012345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    expect(await screen.findByRole('button', { name: /p•••@example.com/ })).toBeInTheDocument();
    await waitFor(() => { expect(screen.queryByLabelText('Verification code')).toBeNull(); });
    expect(ended).not.toHaveBeenCalled();
    const paths = requested.map((r) => r.path.replace(/^.*\/api/, '/api'));
    expect(requested.find((r) => r.path.endsWith('/email/verify'))?.body).toEqual({ challengeId: challenge.challengeId, code: '012345', keepSession: true });
    // The new session is taken before anything else is asked with the old one.
    expect(paths[paths.indexOf('/api/auth/email/verify') + 1]).toBe('/api/auth/refresh');
  });
  it('requires matching new passwords before submitting a reset code', async () => {
    const { requested, ended } = setup('reset');
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'pilot@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    fireEvent.change(await screen.findByLabelText('Verification code'), { target: { value: '012345' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-correct-password' } });
    fireEvent.change(screen.getByLabelText('Repeat new password'), { target: { value: 'different-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(requested.some(r => r.path.endsWith('/complete'))).toBe(false);
    fireEvent.change(screen.getByLabelText('Repeat new password'), { target: { value: 'new-correct-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    await waitFor(() => { expect(ended).toHaveBeenCalledWith('password'); });
    expect(observations.observe.mock.calls.map(([, properties]) => properties.phase)).toEqual(['request_attempted', 'challenge_issued', 'complete_attempted', 'completed']);
    expect(JSON.stringify(observations.observe.mock.calls)).not.toContain('pilot@example.com');
    expect(JSON.stringify(observations.observe.mock.calls)).not.toContain('new-correct-password');
  });
  it('lets a player correct a mistyped reset email without waiting for the resend cooldown', async () => {
    setup('reset');
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'typo@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByLabelText('Verification code');
    expect(screen.getByRole('button', { name: /resend available/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Use another email' }));
    expect(screen.getByLabelText('Email address')).toHaveValue('typo@example.com');
    expect(sessionStorage.getItem('astera:password-reset')).toBeNull();
  });
});

/** C25 (2026-11-15): the recovery email and the password reset on the kit. */
describe('account email surfaces on the kit', () => {
  it('draws the security sheet in the game kit', async () => {
    setup('account');
    fireEvent.click(await screen.findByRole('button', { name: /add email/i }));
    const form = document.querySelector('[data-security-sheet]');
    expect(form?.closest('.gk-sheet')).not.toBeNull();
    const names = [form!, ...form!.querySelectorAll('[class]')].flatMap((node) => (node.getAttribute('class') ?? '').split(/\s+/));
    expect(names.filter((name) => /(^|-)v2(-|$)/.test(name))).toEqual([]);
  });

  it('says the code it waits for instead of a dead button', async () => {
    setup('pending');
    fireEvent.click(await screen.findByRole('button', { name: /add email/i }));
    expect(screen.getByRole('button', { name: 'Enter the 6-digit code' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '012345' } });
    expect(screen.getByRole('button', { name: 'Verify email' })).toBeEnabled();
  });

  it('shows and hides a password from a press beside the field', async () => {
    setup('account');
    fireEvent.click(await screen.findByRole('button', { name: /add email/i }));
    const field = screen.getByLabelText('Current password');
    expect(field).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(field).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(field).toHaveAttribute('type', 'password');
  });

  it('still sends the reset request from the Enter key', async () => {
    const { requested } = setup('reset');
    const field = screen.getByLabelText('Email address');
    fireEvent.change(field, { target: { value: 'pilot@example.com' } });
    fireEvent.submit(field);
    await screen.findByLabelText('Verification code');
    expect(requested.some(r => r.path.endsWith('/request'))).toBe(true);
  });
});
