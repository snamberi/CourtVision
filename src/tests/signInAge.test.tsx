// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AccountState } from '../cloud/account';

const signInWith = vi.fn<(provider: string) => Promise<void>>();
const signInWithEmail = vi.fn<(email: string) => Promise<void>>();
const updateProfile = vi.fn<(patch: { username: string }) => Promise<string | null>>();
const signedOut: AccountState = { status: 'signedOut', userId: null, email: null, provider: null, profile: null, sync: { state: 'idle', at: null, message: null } };
let account = signedOut;
vi.mock('../cloud/account', async () => {
  const real = await vi.importActual<typeof import('../cloud/account')>('../cloud/account');
  return { ...real, cloudEnabled: true, signInWith: (provider: string) => signInWith(provider),
    signInWithEmail: (email: string) => signInWithEmail(email), updateProfile: (patch: { username: string }) => updateProfile(patch), useAccount: () => account };
});
vi.mock('../cloud/signIn', async () => {
  const real = await vi.importActual<typeof import('../cloud/signIn')>('../cloud/signIn');
  return { ...real, useAccountWindow: () => 'signin' };
});
import { CloudRoot } from '../components/cloud/CloudRoot';
import { AGE_OK_KEY } from '../components/cloud/SignIn';
import { LINK_USED, setAuthError } from '../cloud/account';

beforeEach(() => {
  localStorage.clear();
  account = signedOut;
  signInWith.mockReset().mockResolvedValue(undefined);
  signInWithEmail.mockReset().mockResolvedValue(undefined);
  updateProfile.mockReset().mockResolvedValue(null);
});
afterEach(cleanup);

describe('accounts are 13 and up', () => {
  it('keeps the sign-in buttons off until the visitor confirms they are 13 or older, then remembers it', () => {
    render(<CloudRoot />);
    const google = screen.getByRole('button', { name: /Continue with Google/ }) as HTMLButtonElement;
    expect(google.disabled).toBe(true);
    fireEvent.click(google);
    expect(signInWith).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: /13 or older/ }));
    expect(google.disabled).toBe(false);
    expect(localStorage.getItem(AGE_OK_KEY)).toBe('1');
    fireEvent.click(google);
    expect(signInWith).toHaveBeenCalledWith('google');
  });
});

it('sends a one-time email link after the age check, without invoking Google sign-in', async () => {
  render(<CloudRoot />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Sign in with email' }), { target: { value: 'gm@gmail.com' } });
  const send = screen.getByRole('button', { name: 'Send sign-in link' }) as HTMLButtonElement;
  expect(send.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: /13 or older/ }));
  fireEvent.click(send);
  expect(signInWithEmail).toHaveBeenCalledWith('gm@gmail.com');
  expect(signInWith).not.toHaveBeenCalled();
  const told = (await screen.findByRole('status')).textContent;
  expect(told).toContain('gm@gmail.com'); expect(told).toContain('in any browser'); expect(told).not.toMatch(/same browser/);
});

it('a link that was used up leads to a window whose first thing is a new link', async () => {
  setAuthError(LINK_USED);
  render(<CloudRoot />);
  expect(screen.getByRole('dialog', { name: 'Get a new sign-in link' })).toBeTruthy(); expect(screen.getByRole('alert').textContent).toBe(LINK_USED);
  const send = screen.getByRole('button', { name: 'Send a new link' }), google = screen.getByRole('button', { name: /Continue with Google/ });
  expect(send.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByText(/Your account is free/)).toBeNull(); expect(screen.queryByLabelText('Password')).toBeNull();
  fireEvent.click(screen.getByRole('checkbox', { name: /13 or older/ }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Sign in with email' }), { target: { value: 'gm@gmail.com' } }); fireEvent.click(send);
  await waitFor(() => expect(signInWithEmail).toHaveBeenCalledWith('gm@gmail.com'));
  act(() => setAuthError(null));
});

function signInAs(username: string | null, id = 'first-gm') {
  account = { ...signedOut, status: 'signedIn', provider: 'google', userId: id,
    profile: { id, username, title: '', frame: '', level: 1, xp: 0, stats: {} } };
}

it('asks a new Google player for their GM name and lets them retry a taken name', async () => {
  updateProfile.mockResolvedValueOnce('That name is taken.');
  signInAs('player1234567');
  render(<CloudRoot />);
  const name = screen.getByRole('textbox', { name: 'GM name' });
  fireEvent.change(name, { target: { value: 'HoopGM' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
  expect((await screen.findByRole('alert')).textContent).toContain('That name is taken.');
  fireEvent.change(name, { target: { value: 'NewHoopGM' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(updateProfile).toHaveBeenLastCalledWith({ username: 'NewHoopGM' });
});

it('remembers keeping a generated name on this device and leaves established names alone', () => {
  signInAs('player1234567');
  const mounted = render(<CloudRoot />);
  fireEvent.click(screen.getByRole('button', { name: 'Keep @player1234567' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  mounted.unmount();
  const next = render(<CloudRoot />);
  expect(screen.queryByRole('dialog')).toBeNull();
  signInAs('HoopGM', 'existing-gm');
  next.rerender(<CloudRoot />);
  expect(screen.queryByRole('dialog')).toBeNull();
});
