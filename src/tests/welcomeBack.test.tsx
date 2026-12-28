// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { mergeStorage, SYNC_KEYS } from '../cloud/merge';
import { WHATS_NEW_KEY, LATEST_RELEASE } from '../content/whatsNewLatest';
import { loadRelics } from '../relics/relics';
import { noteActivity } from '../retention/activity';
import { noteVisit } from '../retention/streak';
import { AWAY_DAYS, collectGift, currentAbsence, giftFor, mergeVisits, noteVisitDay, readVisits, VISITS_KEY } from '../retention/welcomeBack';

const mocks = vi.hoisted(() => ({ account: { status: 'signedOut', sync: { at: null } } as { status: string; waiting?: boolean; sync: { at: number | null } } }));
vi.mock('../cloud/account', async original => ({ ...await original<object>(), useAccount: () => ({ userId: null, email: null, provider: null, profile: null, ...mocks.account }) }));
const { useWelcomeBack } = await import('../components/WelcomeBack');
const { MainMenu } = await import('../components/MainMenu');
const { WelcomeBackDialog } = await import('../components/WelcomeBackDialog');

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00Z`);
const visit = (day: string) => { noteVisitDay(at(day)); noteVisit(at(day)); };
beforeEach(() => { localStorage.clear(); mocks.account = { status: 'signedOut', sync: { at: null } }; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('who counts as back', () => {
  it('needs a full week away, and never greets a new player', () => {
    visit('2026-12-10');
    expect(currentAbsence(at('2026-12-10'))).toBeNull();
    visit('2026-12-16');
    expect(currentAbsence(at('2026-12-16'))).toBeNull();
    visit('2026-12-23');
    expect(currentAbsence(at('2026-12-23'))).toEqual({ from: '2026-12-16', days: AWAY_DAYS });
  });
  it('knows a player from before the update by the daily streak', () => {
    noteVisit(at('2026-12-01'));
    noteActivity('hunt', 'League Hunt: 7 series', 'h1', at('2026-12-01').getTime());
    visit('2026-12-28');
    expect(currentAbsence(at('2026-12-28'))).toEqual({ from: '2026-12-01', days: 27 });
  });
  it('doesn\'t guess when today was already counted by the older version', () => {
    noteActivity('hunt', 'League Hunt: 7 series', 'h1', at('2026-12-01').getTime());
    noteVisit(at('2026-12-28', 9));
    noteVisitDay(at('2026-12-28'));
    expect(currentAbsence(at('2026-12-28'))).toBeNull();
  });
  it('holds an uncollected gift for a few days, then lets it go', () => {
    visit('2026-12-01'); visit('2026-12-20'); visit('2026-12-21');
    expect(currentAbsence(at('2026-12-21'))?.from).toBe('2026-12-01');
    expect(currentAbsence(at('2026-12-23'))?.from).toBe('2026-12-01');
    expect(currentAbsence(at('2026-12-24'))).toBeNull();
  });
  it('ignores damaged storage', () => {
    localStorage.setItem(VISITS_KEY, '{"days":["x",3,"2026-99-99","2026-12-02"]}');
    expect(readVisits().days).toEqual(['2026-12-02']);
    localStorage.setItem(VISITS_KEY, 'nope');
    expect(readVisits().days).toEqual([]);
  });
});

describe('two devices on one account', () => {
  it('forgets the absence once the account says you played elsewhere', () => {
    expect(SYNC_KEYS as readonly string[]).toContain(VISITS_KEY);
    visit('2026-12-01'); visit('2026-12-20');
    expect(currentAbsence(at('2026-12-20'))).not.toBeNull();
    const merged = mergeStorage({ [VISITS_KEY]: localStorage.getItem(VISITS_KEY)! }, { [VISITS_KEY]: JSON.stringify({ days: ['2026-12-06', '2026-12-12', '2026-12-18'] }) });
    localStorage.setItem(VISITS_KEY, merged[VISITS_KEY]!);
    expect(currentAbsence(at('2026-12-20'))).toBeNull();
  });
  it('keeps a short list, newest days first to stay', () => {
    const a = { days: Array.from({ length: 8 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`) };
    expect(mergeVisits(a, { days: ['2026-12-20'] }).days).toHaveLength(8);
    expect(mergeVisits(a, { days: ['2026-12-20'] }).days.at(-1)).toBe('2026-12-20');
  });
  it('waits for the first sync before it greets anyone', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: at('2026-12-20') });
    visit('2026-12-01'); visit('2026-12-20');
    const seen: unknown[] = [];
    const Probe = () => { seen.push(useWelcomeBack().due); return null; };
    mocks.account = { status: 'loading', sync: { at: null } };
    const { rerender } = render(<Probe />);
    expect(seen.at(-1)).toBe('wait');
    mocks.account = { status: 'signedIn', sync: { at: null } };
    rerender(<Probe />);
    expect(seen.at(-1)).toBe('wait');
    mocks.account = { status: 'signedIn', sync: { at: 1 } };
    rerender(<Probe />);
    expect(seen.at(-1)).toMatchObject({ days: 19 });
  });
  it('gives up quietly when the account can\'t be reached', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: at('2026-12-20') });
    visit('2026-12-01'); visit('2026-12-20');
    let due: unknown;
    const Probe = () => { due = useWelcomeBack().due; return null; };
    mocks.account = { status: 'signedOut', waiting: true, sync: { at: null } };
    render(<Probe />);
    expect(due).toBe('wait');
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(due).toBeNull();
  });
});

describe('the gift', () => {
  it('pays once per absence and grows with the time away', () => {
    visit('2026-12-01'); visit('2026-12-20');
    const before = loadRelics(), away = currentAbsence(at('2026-12-20'))!;
    collectGift(away); collectGift(away);
    const after = loadRelics();
    expect(after.spins - before.spins).toBe(5);
    expect(after.coins - before.coins).toBe(800);
    expect((after.gems ?? 0) - (before.gems ?? 0)).toBe(30);
    expect(currentAbsence(at('2026-12-20'))).toBeNull();
    expect(giftFor(7).coins).toBeLessThan(giftFor(14).coins);
    expect(giftFor(14).coins).toBeLessThan(giftFor(30).coins);
  });
  it('is never worth more than the daily chests of the days missed (2 spins and 200 coins each)', () => {
    for (const days of [7, 14, 30]) { expect(giftFor(days).spins).toBeLessThanOrEqual(days * 2); expect(giftFor(days).coins).toBeLessThanOrEqual(days * 200); }
  });
});

describe('the window', () => {
  const league = { id: 'l1', name: 'My Lakers', updatedAt: 5, controlledTeamName: 'Los Angeles Lakers', season: '2026' } as never;
  const setup = () => {
    vi.useFakeTimers({ toFake: ['Date'], now: at('2026-12-20') });
    localStorage.setItem(WHATS_NEW_KEY, '2027-07-10');
    noteActivity('perfect', '82-0 run: 78-4, champions', 'p1', at('2026-12-01').getTime());
    visit('2026-12-01'); visit('2026-12-20');
    const on = { onDone: vi.fn(), onResume: vi.fn(), onOpenMode: vi.fn() };
    render(<WelcomeBackDialog absence={currentAbsence()!} saves={[league]} {...on} />);
    return on;
  };
  it('shows the gift, where you left off and what\'s new, and collects on the way out', () => {
    const on = setup();
    const text = document.body.textContent!;
    expect(text).toContain('It’s been 19 days');
    expect(text).toContain('Last time: 82-0 run: 78-4, champions');
    expect(text).toContain('My Lakers');
    expect(text).toContain('Update 51.3');
    expect(text).toContain('Winter Wonderland is on');
    expect(loadRelics().spins).toBe(0);
    fireEvent.click(screen.getByText('Collect and play'));
    expect(on.onDone).toHaveBeenCalledTimes(1);
    expect(loadRelics().spins).toBe(5);
    expect(localStorage.getItem(WHATS_NEW_KEY)).toBe(LATEST_RELEASE);
  });
  it('resumes a league and still pays', async () => {
    const on = setup();
    fireEvent.click(screen.getByText('My Lakers'));
    await waitFor(() => expect(on.onResume).toHaveBeenCalledWith('l1'));
    expect(loadRelics().spins).toBe(5);
  });
});

describe('on the main menu', () => {
  const menu = () => {
    const nothing = () => {};
    return render(<MainMenu section="play" onSection={nothing} onStart={nothing} onFirstGame={nothing} onFirstCareer={nothing} busy={null} saves={[]} onOpenContinue={nothing} onResume={nothing} onOpenMode={nothing} onOpenHoliday={nothing} onCode={() => null}
      onCommunity={nothing} onProfile={nothing} onProfileTab={nothing} onLocker={nothing} onFriends={nothing} onFriendList={nothing} onCloset={nothing} onSettings={nothing} onRelics={nothing} onShop={nothing} onRoad={nothing} />);
  };
  beforeEach(() => {
    localStorage.setItem('cv-theme', 'original'); localStorage.setItem('cv-signin-asked', '1'); localStorage.setItem('courtvision:consent', 'x');
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  });
  const today = () => new Date().toISOString().slice(0, 10);
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
  it('greets a returning player in place of the update notes, once', async () => {
    noteVisit(daysAgo(20));
    localStorage.setItem(WHATS_NEW_KEY, '2027-07-10');
    menu();
    expect(await screen.findByText('Welcome back', {}, { timeout: 5_000 })).toBeTruthy();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(readVisits().days.at(-1)).toBe(today());
    fireEvent.click(screen.getByText('Collect and play'));
    await waitFor(() => expect(screen.queryByText('Welcome back')).toBeNull());
    expect(screen.queryByText('What’s new')).toBeNull();
    cleanup();
    menu();
    await act(async () => { await new Promise(r => setTimeout(r, 300)); });
    expect(screen.queryByText('Welcome back')).toBeNull();
  });
  it('shows a player who was here yesterday the usual update notes', async () => {
    noteVisit(daysAgo(1));
    localStorage.setItem(WHATS_NEW_KEY, '2027-07-10');
    menu();
    expect(await screen.findByText('What’s new', {}, { timeout: 5_000 })).toBeTruthy();
    expect(screen.queryByText('Welcome back')).toBeNull();
  });
});
