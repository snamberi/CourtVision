// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';

/* The end of a new player's first game, in the whole game: its result, and one button that goes on. */

/** What the background worker was asked to do (it never answers here). */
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

describe('the end of the first game', () => {
  it('shows the result when the first game ends, with one button that plays five more and opens trades', { tags: 'long' }, async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Franchise/ }, { timeout: 20_000 }));
    fireEvent.click(await screen.findByRole('button', { name: /^Los Angeles/ }, { timeout: 20_000 }));
    await screen.findByRole('region', { name: 'Watch Game' }, { timeout: 40_000 });
    // Leaving during the game would be a stop before the first game is done.
    expect(steps()).toEqual(['opened', 'franchise', 'team']);
    const seek = screen.getByRole('slider', { name: 'Seek replay' }) as HTMLInputElement;
    fireEvent.change(seek, { target: { value: seek.max } });
    const night = await screen.findByRole('dialog', { name: /^(Win|Loss): / }, { timeout: 10_000 });
    expect(steps()).toEqual(['opened', 'franchise', 'team', 'played']);
    expect(screen.getByText("It's in the books.")).toBeTruthy();
    fireEvent.click(within(night).getByRole('button', { name: 'Play the next 5 games and open trades' }));
    await waitFor(() => expect(asked.length).toBeGreaterThan(0), { timeout: 20_000 });
    // The tour doesn't get in the way of it.
    expect(screen.queryByText('Welcome, GM')).toBeNull();
  });
});
