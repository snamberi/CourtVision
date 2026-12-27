// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { currentSeason } from '../cloud/ranked';
import { ACHIEVEMENTS } from '../simulation/frontOffice';
import { MODE_ACHIEVEMENTS } from '../profile/modeAchievements';
import type { GmLegacy } from '../storage/gmLegacy';

const mocks = vi.hoisted(() => ({ account: {} as Record<string, unknown>, profile: null as unknown, rarity: {} as Record<string, number>, reported: [] as string[] }));
vi.mock('../cloud/account', async original => ({ ...await original<object>(), cloudEnabled: true, useAccount: () => mocks.account, getAccount: () => mocks.account, supa: async () => { throw new Error('offline'); } }));
vi.mock('../cloud/boards', async original => ({ ...await original<object>(), loadProfile: async () => mocks.profile, loadProfileCareers: async () => [], achievementRarity: async () => mocks.rarity, loadWeeklyRanks: async () => [{ board: 'hunt', label: 'Weekly Hunt', rank: 2, of: 14 }], report: async (id: string) => { mocks.reported.push(id); } }));
vi.mock('../cloud/social', async original => ({ ...await original<object>(), noteProfileView: () => {}, loadVisitors: async () => ({ today: 1, week: 6 }) }));
vi.mock('../cloud/rankedBadge', async original => ({ ...await original<object>(), loadBestFinish: async () => null }));
vi.mock('../cloud/friends', async original => ({ ...await original<object>(), followedByFriends: async () => [] }));

import { Community } from '../components/cloud/Community';
import { achievementOf } from '../components/cloud/PublicProfile';
import { ProfileHub, type ProfileTab } from '../components/locker/ProfileHub';

const modeIds = MODE_ACHIEVEMENTS.slice(0, 18).map(a => `mode-${a.id}`);
const them = () => ({
  developerTitle: null, following: false, followers: 3, clan: { name: 'Fast Break', tag: 'FB1', flag: null, open: true },
  profile: { id: 'them', username: 'Demo_Maya', title: 'Dynasty Builder', icon: 'ball', color: null, frame: null, avatar: null, level: 27, xp: 15240, stats: {
    titles: 7, seasons: 41, hallOfFame: 12, rebuildStars: 9, perfectTitles: 4, perfect98: 1, huntWins: 6, huntBest: 9, trophies: 88123, ranked: { [currentSeason()]: 5 },
    bestPlayer: { name: 'Tyrese Reed', legacy: 385 }, favoriteTeam: 'Boston', favoritePlayers: ['Larry Bird', 'Bill Russell'], era: null, bio: 'Defence first.',
    featured: { kind: 'title', name: 'Dynasty Builder' }, showcase: ['Dynasty Builder', '6 League Hunt wins'], playSeconds: 98_400, playAreas: { gm: 60_000, career: 38_400 },
    activity: [{ at: Date.now() - 3_600_000, kind: 'title', line: 'Won the title with Boston (2031)' }] } },
  achievements: [...modeIds, ACHIEVEMENTS[0].id], rebuild: [], pvp: { rating: 1043, wins: 8, losses: 3 },
});
const signedIn = (id = 'me', username = 'Demo_Rook') => ({ status: 'signedIn', userId: id, since: '2026-11-02T10:00:00Z', sync: { state: 'idle', at: Date.now(), size: null }, profile: { id, username, title: 'Rookie GM', level: 4, xp: 900, stats: { ranked: {} } } });
const guest = () => ({ status: 'signedOut', userId: null, profile: null, sync: { state: 'idle' } });
const settle = async () => { await act(async () => { await new Promise(r => setTimeout(r, 30)); }); };
const openProfile = async () => { render(<Community user="Demo_Maya" onUser={() => {}} onExit={() => {}} />); await settle(); };
const openMine = async (initialTab: ProfileTab = 'profile') => { render(<ProfileHub initialTab={initialTab} onExit={() => {}} onCloset={() => {}} />); await settle(); };
const headings = () => screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent!.replace(/\s+/g, ' ').trim());
const pageText = () => { const page = document.querySelector('.extras-room')!.cloneNode(true) as HTMLElement; page.querySelectorAll('.page-jumps, .gm-compare').forEach(el => el.remove()); return page.textContent!; }; // the comparison repeats their numbers on purpose
const count = (text: string | RegExp) => (pageText().match(typeof text === 'string' ? new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g') : text) ?? []).length;

beforeEach(() => {
  localStorage.clear(); location.hash = '';
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([], { status: 503 })));
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  Object.assign(mocks, { account: signedIn(), profile: them(), rarity: { [modeIds[4]]: .6, [modeIds[9]]: 2.5, [modeIds[0]]: 22 }, reported: [] });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('achievement names on a public profile', () => {
  it('has a real name for every achievement the game stores', () => {
    for (const a of MODE_ACHIEVEMENTS) expect(achievementOf(`mode-${a.id}`)).toMatchObject({ name: a.name, description: a.description });
    for (const a of ACHIEVEMENTS) expect(achievementOf(a.id).name).toBe(a.name);
    expect(achievementOf('mode-gone-now').name).toBe('Gone now'); // one from an older version
  });
});

describe('another GM’s profile', () => {
  it('reads in order: who they are, About, the record, playing them, the showcase, then the rest', async () => {
    await openProfile();
    expect(headings()).toEqual(['@Demo_MayaDynasty Builder', 'About', 'Record', 'Play and compare', 'Showcase', 'Recent activity', 'Time played 27h 20m', `Achievements ${modeIds.length + 1}`]);
    expect(screen.getByText('Best created players')).toBeTruthy();
  });
  it('shows each fact once', async () => {
    await openProfile();
    for (const once of ['@Demo_Maya', '1043', 'Tyrese Reed', '27h 20m', '88,123', '15,240', 'Hall of Famers', 'League Hunts won', 'Ranked this month', 'Defence first.', '6 League Hunt wins']) expect([once, count(once)]).toEqual([once, 1]);
    // The title they wear is also what they feature: once under the name, once in the showcase.
    expect(count('Dynasty Builder')).toBe(2);
    expect(count(/mode-/g)).toBe(0);
  });
  it('keeps following and the link under the name, with block and report folded away', async () => {
    await openProfile();
    const top = screen.getByRole('region', { name: '@Demo_Maya' });
    expect(within(top).getByRole('button', { name: /Follow @Demo_Maya/ })).toBeTruthy();
    expect(within(top).getByRole('button', { name: 'Copy profile link' })).toBeTruthy();
    const more = within(top).getByText('Block or report').closest('details')!;
    expect(more.open).toBe(false);
    fireEvent.click(within(more).getByRole('button', { name: 'Report name' })); await settle();
    expect(mocks.reported).toEqual(['them']);
    expect(within(top).getByRole('status').textContent).toContain('Reported');
    expect(within(top).queryByRole('button', { name: 'Edit your profile' })).toBeNull();
  });
  it('starts achievements with the rarest twelve and opens the rest on a press', async () => {
    await openProfile();
    const list = () => [...screen.getByRole('heading', { name: /^Achievements/ }).closest('section')!.querySelectorAll('li b')].map(b => b.textContent);
    expect(list()).toHaveLength(12);
    expect(list().slice(0, 3)).toEqual([4, 9, 0].map(i => MODE_ACHIEVEMENTS[i].name));
    fireEvent.click(screen.getByRole('button', { name: `Show all ${modeIds.length + 1}` }));
    expect(list()).toHaveLength(modeIds.length + 1);
    fireEvent.click(screen.getByRole('button', { name: 'Show the rarest' }));
    expect(list()).toHaveLength(12);
  });
  it('leaves out empty parts, and signed-out visitors get no follow or report', async () => {
    mocks.account = guest();
    const bare = them(); bare.profile.stats = {} as never; Object.assign(bare, { achievements: [], pvp: null, clan: null }); mocks.profile = bare;
    await openProfile();
    expect(headings()).toEqual(['@Demo_MayaDynasty Builder', 'Record', 'Recent activity', 'Achievements 0']);
    expect(screen.queryByRole('button', { name: /Follow|Report/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy profile link' })).toBeTruthy();
  });
  it('gives you Edit and your visitors on your own', async () => {
    mocks.account = signedIn('them', 'Demo_Maya');
    await openProfile();
    expect(headings()).not.toContain('Play and compare');
    expect(document.body.textContent).toContain('1 visitor today, 6 this week');
    fireEvent.click(screen.getByRole('button', { name: 'Edit your profile' }));
    expect(location.hash).toBe('#/profile');
  });
});

describe('your own profile', () => {
  const legacy: GmLegacy = { version: 1, leagues: { a: { saveId: 'a', name: 'Garden Party', teams: ['BOS'], seasons: 3, wins: 160, losses: 86, titles: 2, lastSeason: '2028-29', updatedAt: 5 } }, achievements: { [ACHIEVEMENTS[0].id]: { season: '2026-27', leagueName: 'Garden Party' } } } as never;
  beforeEach(() => { localStorage.setItem('courtvision:gmLegacy', JSON.stringify(legacy)); });

  it('opens on your card, About, your record and what you show off, with one way to the Closet', async () => {
    await openMine();
    expect(headings()).toEqual(['About', 'Your record', 'Trophy case', 'Relic museum']);
    expect(screen.getAllByRole('button', { name: /Closet/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Edit profile' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Share my profile card' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Your public profile' }));
    expect(location.hash).toBe('#/u/Demo_Rook');
    expect(document.querySelector('.profile-record')!.textContent).toContain('Record160-86');
  });
  it('keeps XP, the award race, time played and your account under Progress', async () => {
    localStorage.setItem('cv-play-time', JSON.stringify({ total: 7200, areas: { gm: 7200 } }));
    await openMine('progress');
    expect(headings()[0]).toBe('Level and XP');
    expect(document.body.textContent).toContain('GM awards');
    expect(screen.getByRole('region', { name: 'Your account' }).textContent).toContain('Registered since');
    const top = screen.getByRole('heading', { name: 'Level and XP' }).closest('section')!;
    expect(top.querySelector('tr')!.textContent).toMatch(/^GM leagues/); // the most XP first
    const rest = within(top).getByText(/more ways to earn XP/).closest('details')!;
    expect(rest.open).toBe(false);
    expect([...rest.querySelectorAll('td:last-child')].every(td => td.textContent === '0 XP')).toBe(true);
  });
  it('has every achievement on one tab, and the Trophy room no longer repeats them', async () => {
    await openMine('achievements');
    expect(headings()[0]).toMatch(/^GM Mode achievements/);
    expect(headings()[1]).toMatch(/^Mode achievements/);
    fireEvent.click(screen.getByRole('button', { name: 'Trophy room' })); await settle();
    expect(headings()).toEqual(['Career Mode', 'League Hunt', 'Rebuild Challenge', 'Front office']);
    expect(screen.queryByText(ACHIEVEMENTS[0].name)).toBeNull();
    const office = screen.getByRole('heading', { name: 'Front office' }).closest('section')!;
    expect(office.textContent).toContain('Garden Party');
    expect(office.textContent!.match(/160.86/g)).toHaveLength(1); // the totals show once, above the leagues
  });
  it('works for a guest: no sync, no public page, no account parts', async () => {
    mocks.account = guest();
    await openMine();
    expect(screen.queryByRole('button', { name: /Sync now|Your public profile/ })).toBeNull();
    expect(document.body.textContent).not.toContain('Ranked this month');
    fireEvent.click(screen.getByRole('button', { name: 'Progress' }));
    expect(screen.queryByRole('region', { name: 'Your account' })).toBeNull();
    cleanup(); localStorage.clear();
    await openMine('progress');
    expect(screen.getByText('Ways to earn XP').closest('details')!.open).toBe(true); // nothing earned yet
  });
});
