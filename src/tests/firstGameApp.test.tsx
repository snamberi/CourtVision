// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import { FIRST_GAME_KEY } from '../tutorial/firstGame';
import { WHATS_NEW_KEY, LATEST_RELEASE } from '../content/whatsNewLatest';

/* The whole game, on a device that has never seen it: one tap from the first screen to the first game. */

/** What the career's background worker was asked to do (it never answers here). */
const asked: string[] = [];
const steps = () => (localStorage.getItem('cv-new-steps') ?? '').split(',').filter(Boolean);

beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal('Worker', class { postMessage(m: { type?: string }) { if (m?.type) asked.push(m.type); } terminate() {} addEventListener() {} removeEventListener() {} });
  localStorage.clear();
  location.hash = '';
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('scrollTo', () => {});
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', async (url: string) => (String(url).includes('nba-history') ? new Response(readFileSync('public/data/nba-history.v2.bin')) : new Response('{}', { status: 404 })));
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('the first game', () => {
  it('goes from a tap on Career to building the player, then to his name', { tags: 'long' }, async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Career/ }, { timeout: 20_000 }));
    expect(await screen.findByRole('heading', { name: 'Build him yourself' }, { timeout: 20_000 })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(FIRST_GAME_KEY)).toBe('played');
    fireEvent.click(screen.getByRole('button', { name: 'Next: name your player' }));
    expect(screen.getByRole('textbox', { name: /name/i })).toBeTruthy();
    // The season before his draft is already being played while he is built.
    await waitFor(() => expect(asked).toContain('toDraft'), { timeout: 20_000 });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('button', { name: /Build your player/ })).toBeTruthy();
    // The first screen is a one-time choice: from here on it's the usual menu.
    fireEvent.click(await screen.findByRole('button', { name: 'Main Menu' }));
    expect(await screen.findByRole('heading', { name: 'Play' }, { timeout: 20_000 })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Choose how you play' })).toBeNull();
    // The way back is a step in the browser's history, which lands a moment later.
    await new Promise(done => setTimeout(done, 300));
  });
  it('goes from a tap on a team to that team’s opening game, then to the coach’s tour', { tags: 'long' }, async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Choose how you play' }, { timeout: 20_000 })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    // Release notes are for people who knew the version before.
    expect(localStorage.getItem(WHATS_NEW_KEY)).toBe(LATEST_RELEASE);
    fireEvent.click(screen.getByRole('button', { name: /Franchise/ }));
    // The best players' names arrive with the NBA data.
    expect(await screen.findByText(/Luka Dončić/, {}, { timeout: 20_000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Los Angeles/ }));
    const game = await screen.findByRole('region', { name: 'Watch Game' }, { timeout: 40_000 });
    expect(game.textContent).toContain('Los Angeles');
    expect(screen.getByRole('tab', { name: 'Take over (Coach)' })).toBeTruthy();
    expect(screen.getByText('Your first game')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: /look|Welcome to Court Vision/i })).toBeNull();
    expect(localStorage.getItem(FIRST_GAME_KEY)).toBe('played');
    expect(screen.queryByText('Welcome, GM')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Go to your office' }));
    await waitFor(() => expect(screen.getByText('Welcome, GM')).toBeTruthy(), { timeout: 20_000 });
    // Home has one big thing to press.
    expect((await screen.findByRole('region', { name: 'Next step' }, { timeout: 20_000 })).textContent).toContain('Play the next 5 games and open trades');
    // The tour of real NBA leagues waits until the trades are open.
    expect(screen.queryByText('Real players, real careers')).toBeNull();
    // Three stops, then the rest for anyone who asks.
    expect(screen.getByText('1 / 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next: Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next: Team' }));
    expect(screen.getByRole('button', { name: "Let's play" })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show me the rest' }));
    expect(await screen.findByText('4 / 7')).toBeTruthy();
    expect(steps()).toEqual(['opened', 'franchise', 'team', 'played']);
  });
});
