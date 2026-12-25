import { describe, expect, it } from 'vitest';
import { readFavorites, favoritePlayers, withPlayers, FAV_PLAYERS_MAX, FAVORITES_KEY } from '../profile/favorites';
import { readPublicProfile, bioProblem, PUBLIC_PROFILE_KEY, BIO_MAX } from '../profile/publicProfile';
import { nextNameChange, nameChangeLine, nameChangeError, NAME_CHANGE_DAYS } from '../profile/nameRule';

const reader = (key: string, value: unknown) => (k: string) => (k === key ? JSON.stringify(value) : null);
const DAY = 86_400_000;

describe('favourite players', () => {
  it('keeps up to five, no repeats, top pick first', () => {
    const players = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `Player ${i}` }));
    const f = readFavorites(reader(FAVORITES_KEY, { player: 'p0', playerName: 'Player 0', players: [players[0], players[0], ...players.slice(1)] }));
    expect(f.players?.map(p => p.id)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
    expect(f.players).toHaveLength(FAV_PLAYERS_MAX);
  });
  it('an older save with one favourite reads as a list of one', () => {
    const f = readFavorites(reader(FAVORITES_KEY, { player: 'jordami01', playerName: 'Michael Jordan', playerTeam: 'CHI' }));
    expect(favoritePlayers(f)).toEqual([{ id: 'jordami01', name: 'Michael Jordan', team: 'CHI' }]);
  });
  it('the first player in the list becomes the boosted favourite', () => {
    const f = withPlayers({ team: 'BOS' }, [{ id: 'birdla01', name: 'Larry Bird', team: 'BOS' }, { id: 'mchalke01', name: 'Kevin McHale' }]);
    expect(f).toMatchObject({ team: 'BOS', player: 'birdla01', playerName: 'Larry Bird', playerTeam: 'BOS' });
    expect(withPlayers(f, [])).toEqual({ team: 'BOS' });
  });
  it('the boosted favourite leads the list even when the list was saved in another order', () => {
    const f = readFavorites(reader(FAVORITES_KEY, { player: 'b', playerName: 'B', players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] }));
    expect(f.players?.map(p => p.id)).toEqual(['b', 'a']);
  });
});

describe('profile picks and bio', () => {
  it('keeps only known era, style and mode picks', () => {
    expect(readPublicProfile(reader(PUBLIC_PROFILE_KEY, { era: '90s', style: 'rebuilder', mode: 'career' }))).toMatchObject({ era: '90s', style: 'rebuilder', mode: 'career' });
    const bad = readPublicProfile(reader(PUBLIC_PROFILE_KEY, { era: '1890s', style: '<b>', mode: 'cheat' }));
    expect(bad.era).toBeUndefined(); expect(bad.style).toBeUndefined(); expect(bad.mode).toBeUndefined();
  });
  it('bio allows 160 characters and no links or blocked words', () => {
    expect(BIO_MAX).toBe(160);
    expect(bioProblem('x'.repeat(160))).toBeNull();
    expect(bioProblem('x'.repeat(161))).toMatch(/160/);
    expect(bioProblem('see www.example.com')).toMatch(/links/);
    expect(bioProblem('what the shit')).toBeTruthy();
  });
});

describe('GM name once every 30 days', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  it('opens 30 days after the last change', () => {
    expect(NAME_CHANGE_DAYS).toBe(30);
    expect(nextNameChange(null, now)).toBeNull();
    expect(nextNameChange(now - 10 * DAY, now)).toBe(now + 20 * DAY);
    expect(nextNameChange(now - 31 * DAY, now)).toBeNull();
  });
  it('explains the wait and the free first pick', () => {
    expect(nameChangeLine({ changedAt: null, nextAt: null, firstFree: true }, now)).toMatch(/first pick is free/);
    expect(nameChangeLine({ changedAt: now - DAY, nextAt: now + 29 * DAY, firstFree: false }, now)).toMatch(/Next change opens/);
    expect(nameChangeLine(null, now)).toMatch(/once every 30 days/);
  });
  it('turns the database refusals into plain lines', () => {
    expect(nameChangeError('name_change_wait:2027-01-17T18:02:51Z')).toMatch(/once every 30 days\. Next change opens/);
    expect(nameChangeError('name_blocked')).toBe('Pick a different name.');
    expect(nameChangeError('duplicate key')).toBeNull();
  });
});
