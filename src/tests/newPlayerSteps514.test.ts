// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEW_PLAYER_STEPS, newPlayerStep } from '../analytics/newPlayer';
import { analyticsPath } from '../navigation/routes';

/* The count of how far new players get: anonymous, once each, and only for people who are new. */

const sent: unknown[][] = [];
beforeEach(() => { localStorage.clear(); sent.length = 0; (window as unknown as { umami: unknown }).umami = { track: (...args: unknown[]) => sent.push(args) }; });
afterEach(() => { vi.unstubAllGlobals(); delete (window as unknown as { umami?: unknown }).umami; });

describe('how far new players get', () => {
  it('sends each step once, by its fixed name and nothing else', () => {
    newPlayerStep('opened'); newPlayerStep('franchise'); newPlayerStep('team'); newPlayerStep('team'); newPlayerStep('opened'); newPlayerStep('played');
    expect(sent).toEqual([['new-1-first-screen', {}], ['new-2-franchise-picked', {}], ['new-3-team-picked', {}], ['new-4-first-game-or-season', {}]]);
  });
  it('never counts someone who already knew the game', () => {
    newPlayerStep('career'); newPlayerStep('played'); newPlayerStep('account');
    expect(sent).toEqual([]);
    expect(localStorage.length).toBe(0);
  });
  it('sends and remembers nothing when the browser asks not to be tracked', () => {
    vi.stubGlobal('navigator', { ...navigator, doNotTrack: '1' });
    newPlayerStep('opened');
    vi.stubGlobal('navigator', { ...navigator, doNotTrack: null, globalPrivacyControl: true });
    newPlayerStep('opened');
    expect(sent).toEqual([]);
    expect(localStorage.length).toBe(0);
  });
  it('has short names in order, and the privacy policy says it', () => {
    for (const name of Object.values(NEW_PLAYER_STEPS)) expect(name).toMatch(/^new-[1-7]-[a-z-]{3,30}$/);
    expect(readFileSync('public/privacy.html', 'utf8')).toContain('how far a new player gets');
  });
  it('gives New franchise, Career and 82-0 page names of their own', () => {
    expect(['#/new-league', '#/career', '#/82-0', '#/college', '#/menu/play', '#/whatever'].map(analyticsPath)).toEqual(['/new-franchise', '/career', '/82-0', '/college-coach', '/menu', '/menu']);
  });
});
