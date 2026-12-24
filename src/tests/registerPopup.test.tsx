// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({ status: 'signedOut', events: [] as unknown[] }));
vi.mock('../cloud/account', async importOriginal => {
  const real = await importOriginal<typeof import('../cloud/account')>();
  const state = () => ({ status: h.status, userId: h.status === 'signedIn' ? 'me' : null, email: null, provider: null, since: '2026-10-05T00:00:00Z', profile: null, sync: { state: 'idle', at: null, message: null } });
  return { ...real, cloudEnabled: true, useAccount: state, getAccount: state };
});
vi.mock('../cloud/eventsClient', () => ({ loadLiveEvents: async () => h.events }));
vi.mock('../cloud/progressBackups', () => ({ listProgressBackups: async () => ({ day: '2026-12-23T10:00:00Z', week: null }), loadProgressBackup: vi.fn() }));
const { CloudRoot } = await import('../components/cloud/CloudRoot');
const { WelcomeSignIn } = await import('../components/cloud/WelcomeSignIn');
const { REGISTER_PERKS } = await import('../components/cloud/RegisterPerks');
const { MemberRewards } = await import('../components/cloud/MemberRewards');
const { CommunityEvents } = await import('../components/cloud/CommunityEventCard');
const { MemberPanel } = await import('../components/cloud/MemberPanel');
const { openSignIn, closeSignIn } = await import('../cloud/signIn');
const { applyDeliveries } = await import('../relics/deliveries');
const { loadRelics, saveRelics } = await import('../relics/relics');
const { WELCOME_PACK } = await import('../profile/memberPerks');

beforeEach(() => { localStorage.clear(); h.status = 'signedOut'; h.events = []; });
afterEach(() => { cleanup(); closeSignIn(); });

describe('the register popup', () => {
  it('lists all seven on the first visit, and playing without an account is one tap', () => {
    const done = vi.fn();
    render(<WelcomeSignIn onDone={done} />);
    for (const p of REGISTER_PERKS) expect(screen.getByText(p.title)).toBeTruthy();
    fireEvent.click(screen.getByText('Play without an account'));
    expect(done).toHaveBeenCalled();
    expect(localStorage.getItem('cv-signin-asked')).toBe('1');
  });
  it('lists them again next to the sign-in buttons, which still wait for the age box', () => {
    openSignIn();
    render(<CloudRoot />);
    expect(screen.getAllByRole('list', { name: 'What you get with a free account' })[0].children).toHaveLength(7);
    const google = screen.getByText(/Continue with Google/).closest('button')!;
    expect(google.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(google.disabled).toBe(false);
    fireEvent.click(screen.getByText('Not now'));
    expect(screen.queryByText(/Continue with Google/)).toBeNull();
  });
});

describe('once registered', () => {
  it('shows a new reward once', () => {
    h.status = 'signedIn';
    saveRelics(applyDeliveries(loadRelics(), [WELCOME_PACK]));
    const first = render(<MemberRewards />);
    expect(screen.getByText('Your welcome pack is here')).toBeTruthy();
    fireEvent.click(screen.getByText('Close'));
    expect(screen.queryByText('Your welcome pack is here')).toBeNull();
    first.unmount(); render(<MemberRewards />);
    expect(screen.queryByText('Your welcome pack is here')).toBeNull();
  });
  it('shows the next anniversary and the backups on the profile', async () => {
    h.status = 'signedIn';
    render(<MemberPanel />);
    expect(screen.getByText(/Registered since .*2026/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Bring back')).toBeTruthy());
  });
  it('shows an event to everyone, with registering as a guest\'s way in, and nothing when there is none', async () => {
    const none = render(<CommunityEvents onPlay={vi.fn()} />);
    await Promise.resolve(); expect(none.container.innerHTML).toBe('');
    none.unmount();
    h.events = [{ event: { id: 1, title: 'Hunt Week', board: 'hunt', week: '2026-W52', goal: 25, coins: 500, spins: 2, lucky: 0, gems: 5 }, players: 9 }];
    const guest = render(<CommunityEvents onPlay={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('Register to join')).toBeTruthy());
    expect(guest.container.textContent).toContain('9 of 25 players so far. Post a score in Weekly Hunt this week to help and earn 500 coins, 2 Relic Spins, 5 gems.');
    guest.unmount(); h.status = 'signedIn';
    const play = vi.fn(); render(<CommunityEvents onPlay={play} />);
    await waitFor(() => fireEvent.click(screen.getByText('Play')));
    expect(play).toHaveBeenCalledWith('hunt');
  });
});
