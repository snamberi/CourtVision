// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import { FIRST_GAME_KEY } from '../tutorial/firstGame';
import { addUnpaid, paidXp, readXpPay, unpaidSeconds } from '../profile/xpPay';
import { pregameHomeChance } from '../simulation/pregame';

/* The whole game: time in your own league is paid as XP when a game of yours ends. */

beforeEach(() => {
  // Works out the win chance like the real background worker; every other worker stays silent.
  vi.stubGlobal('Worker', class {
    heard = new Set<(e: unknown) => void>();
    postMessage(m: { id?: string; input?: Parameters<typeof pregameHomeChance>[0] }) { if (m?.input) { worked++; const home = pregameHomeChance(m.input); setTimeout(() => this.heard.forEach(f => f({ data: { id: m.id, home } }))); } }
    terminate() {} addEventListener(_: string, f: (e: unknown) => void) { this.heard.add(f); } removeEventListener(_: string, f: (e: unknown) => void) { this.heard.delete(f); }
  });
  localStorage.clear(); localStorage.setItem(FIRST_GAME_KEY, 'played');
  location.hash = '';
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('scrollTo', () => {});
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', async (url: string) => (String(url).includes('nba-history') ? new Response(readFileSync('public/data/nba-history.v2.bin')) : new Response('{}', { status: 404 })));
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.scrollBy ??= () => {};
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

/** How often a win chance was worked out. */
let worked = 0;
const wait = { timeout: 20_000 };
const header = () => document.querySelector('.franchise-context')!.textContent!;
const strip = () => screen.getByRole('navigation', { name: 'Your last games and the next one' });
const played = () => within(strip()).queryAllByRole('button', { name: /You (won|lost)/ });
async function play() {
  const n = played().length;
  if (!screen.queryByRole('dialog', { name: 'Play' })) fireEvent.click(document.querySelector('.play-button-fixed')!);
  fireEvent.click(await screen.findByRole('button', { name: 'Next Game' }, wait));
  await waitFor(() => expect(played().length).toBeGreaterThan(n), wait);
}


describe('XP by the hour, in the real game', () => {
  it('a league pays for the time since your last game', { tags: 'long' }, async () => {
    localStorage.removeItem(FIRST_GAME_KEY);
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Franchise/ }, wait));
    fireEvent.click(await screen.findByRole('button', { name: /^Los Angeles/ }, wait));
    fireEvent.click(await screen.findByRole('button', { name: 'Go to your office' }, { timeout: 40_000 }));
    await waitFor(() => expect(header()).toContain('Los Angeles'), wait);
    fireEvent.click(await screen.findByRole('button', { name: /Skip/ }, wait).catch(() => document.body));
    await play();
    // Next to nothing yet: only the seconds the game itself took, which a busy machine makes more of.
    expect(paidXp(readXpPay(), 'gm')).toBeLessThan(100);
    addUnpaid('gm', 240);
    await play();
    // 240 seconds are worth 300 XP; a slow machine adds the seconds the game itself took.
    await waitFor(() => expect(paidXp(readXpPay(), 'gm')).toBeGreaterThanOrEqual(300), wait);
    expect(paidXp(readXpPay(), 'gm')).toBeLessThan(550);
    expect(unpaidSeconds('gm')).toBeLessThan(30);
  });
});
