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
const { MemberPanel, AnniversaryTrack } = await import('../components/cloud/MemberPanel');
const { openSignIn, closeSignIn } = await import('../cloud/signIn');
const { applyDeliveries } = await import('../relics/deliveries');
const { loadRelics, saveRelics } = await import('../relics/relics');
const { WELCOME_PACK } = await import('../profile/memberPerks');
const { equipped } = await import('../profile/profile');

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

describe('what the popup shows about you', () => {
  it('draws the welcome pack as tiles, with your own name in the new look', () => {
    localStorage.setItem('cv-profile-name', 'Coach');
    render(<WelcomeSignIn onDone={vi.fn()} />);
    const pack = screen.getByRole('region', { name: 'Your welcome pack' });
    expect([...pack.querySelectorAll('.reward-tile')].map(x => x.textContent!.trim())).toEqual(['1,000 coins', '5 Relic Spins', '1 Lucky Spin', '20 gems', "Members' Ball icon", 'GMSigned Ink name colour']);
    expect(pack.textContent).toContain('Coach');
    // Nobody who has only just arrived is told about progress they don't have.
    expect(screen.queryByText(/On this device now/)).toBeNull();
  });
  it('names what this device would keep', () => {
    saveRelics({ ...loadRelics(), owned: { a: 1, b: 2 } });
    render(<WelcomeSignIn onDone={vi.fn()} />);
    expect(screen.getByText(/On this device now/).textContent).toContain('2 relics');
  });
});

describe('the anniversary track', () => {
  const steps = () => [...document.querySelectorAll('.member-track li')].filter(x => !x.closest('.reward-tiles')).map(x => `${x.querySelector('b')!.textContent}${x.className ? ` (${x.className})` : ''}`);
  it('starts with the first year, then follows the account', () => {
    const now = new Date('2026-12-24T12:00:00Z');
    const a = render(<AnniversaryTrack since="2026-12-24T10:00:00Z" now={now} />);
    expect(steps()).toEqual(['Welcome pack (done)', '1 month (next)', '6 months', '1 year']);
    a.unmount(); const b = render(<AnniversaryTrack since="2026-11-24T10:00:00Z" now={now} />);
    expect(steps()).toEqual(['Welcome pack (done)', '1 month (done)', '6 months (next)', '1 year']);
    b.unmount(); render(<AnniversaryTrack since="2023-06-01T10:00:00Z" now={now} />);
    expect(steps()).toEqual(['1 year (done)', '2 years (done)', '3 years (done)', '4 years (next)']);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('57');
  });
});

describe('once registered', () => {
  it('puts the new look on with one tap', () => {
    h.status = 'signedIn';
    saveRelics({ ...applyDeliveries(loadRelics(), [WELCOME_PACK]), cosmetics: [...WELCOME_PACK.cosmetics!] });
    render(<MemberRewards />);
    fireEvent.click(screen.getByText('Wear the new look'));
    expect(equipped()).toMatchObject({ icon: 'member-ball', color: 'ink' });
    expect(screen.getByText('You’re wearing it').closest('button')!.disabled).toBe(true);
  });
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
    expect(guest.container.textContent).toContain('Post a score in Weekly Hunt this week. When 25 players have, everyone who did gets the reward.');
    expect(guest.container.textContent).toContain('9 of 25 players');
    expect([...guest.container.querySelectorAll('.reward-tile')].map(x => x.textContent!.trim())).toEqual(['500 coins', '2 Relic Spins', '5 gems']);
    guest.unmount(); h.status = 'signedIn';
    const play = vi.fn(); render(<CommunityEvents onPlay={play} />);
    await waitFor(() => fireEvent.click(screen.getByText('Play')));
    expect(play).toHaveBeenCalledWith('hunt');
  });
});
