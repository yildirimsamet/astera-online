import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
