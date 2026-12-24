import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import i18n from '../src/i18n/index.js';
import { V2AuthGateModal } from '../src/v2base/V2AuthGateModal.js';

const onLogin = vi.fn<(username: string, password: string) => Promise<void>>();
const open = () => render(<V2AuthGateModal mode="login" onMode={vi.fn()} onClaim={vi.fn()} onLogin={onLogin} onClose={vi.fn()} />);
const fill = (identifier: string, password: string) => {
  fireEvent.change(screen.getByLabelText('Username or email'), { target: { value: identifier } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
};
const submit = () => screen.getByRole('button', { name: 'Sign in' });

beforeEach(async () => {
  await i18n.changeLanguage('en');
  onLogin.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('signing in from the practice base (owner 2026-12-24)', () => {
  it.each([['an email', ' pilot.one+play@example.com ', 'pilot.one+play@example.com'], ['a commander name', 'Kaya Reis', 'Kaya Reis']])('takes %s', async (_what, typed, sent) => {
    open();
    fill(typed, 'correct horse');
    expect(submit()).toBeEnabled();
    fireEvent.click(submit());
    await waitFor(() => { expect(onLogin).toHaveBeenCalledWith(sent, 'correct horse'); });
  });

  it.each([['no name', '   ', 'correct horse'], ['no password', 'pilot@example.com', '']])('stays closed with %s', (_what, identifier, password) => {
    open();
    fill(identifier, password);
    expect(submit()).toBeDisabled();
    fireEvent.click(submit());
    expect(onLogin).not.toHaveBeenCalled();
  });
});

describe('a forgotten password at the practice base (owner 2026-12-25)', () => {
  const setup = () => {
    const sent: { path: string; body: unknown }[] = [];
    const challenge = { challengeId: '11111111-1111-4111-8111-111111111111', purpose: 'reset', expiresAt: new Date(Date.now() + 600_000).toISOString(), resendAvailableAt: new Date(Date.now() + 60_000).toISOString() };
    const fetcher: typeof fetch = (input, init) => {
      const path = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      sent.push({ path, body: typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : null });
      return Promise.resolve(new Response(JSON.stringify(path.endsWith('/complete') ? { ok: true, reauthenticate: true } : challenge), { status: 200, headers: { 'content-type': 'application/json' } }));
    };
    const api = new Api({ fetch: fetcher });
    const ended = vi.fn();
    api.onSessionEnded(ended);
    render(<ApiProvider api={api}><V2AuthGateModal mode="login" onMode={vi.fn()} onClaim={vi.fn()} onLogin={onLogin} onClose={vi.fn()} /></ApiProvider>);
    return { sent, ended };
  };
  const forgot = () => screen.getByRole('button', { name: 'Forgot password?' });

  beforeEach(() => { sessionStorage.clear(); });

  it('sends a code to the address and sets the new password', async () => {
    const { sent, ended } = setup();
    fireEvent.click(forgot());
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'pilot@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    fireEvent.change(await screen.findByLabelText('Verification code'), { target: { value: '012345' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-correct-password' } });
    fireEvent.change(screen.getByLabelText('Repeat new password'), { target: { value: 'new-correct-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    await waitFor(() => { expect(ended).toHaveBeenCalledWith('password'); });
    expect(sent.map(({ path }) => path)).toEqual(['/api/auth/password/reset/request', '/api/auth/password/reset/complete']);
    expect(sent[0]?.body).toMatchObject({ email: 'pilot@example.com' });
    expect(onLogin).not.toHaveBeenCalled();
  });

  // The sheet stands at z 40 and this dialog at 75: drawn together, the reset would open behind the sign-in.
  it('stands in place of the sign-in, and closing it brings back what was typed', () => {
    setup();
    fill('pilot@example.com', 'wrong horse');
    fireEvent.click(forgot());
    expect(screen.getByRole('dialog', { name: 'Reset password' })).toBeInTheDocument();
    expect(screen.queryByTestId('v2-sandbox-auth-login')).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Reset password' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Username or email')).toHaveValue('pilot@example.com');
    expect(submit()).toBeEnabled();
  });
});
