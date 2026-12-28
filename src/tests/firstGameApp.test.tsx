// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import { FIRST_GAME_KEY } from '../tutorial/firstGame';
import { WHATS_NEW_KEY, LATEST_RELEASE } from '../content/whatsNewLatest';

/* The whole game, on a device that has never seen it: one tap from the first screen to the first game. */

beforeEach(() => {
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
  it('goes from a tap on a team to that team’s opening game, then to the coach’s tour', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Pick your team' }, { timeout: 20_000 })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    // Release notes are for people who knew the version before.
    expect(localStorage.getItem(WHATS_NEW_KEY)).toBe(LATEST_RELEASE);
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
  }, 120_000);
});
