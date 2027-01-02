// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import { FIRST_GAME_KEY } from '../tutorial/firstGame';
import { pregameHomeChance } from '../simulation/pregame';

/* The whole game with god mode on: every button works from the pages a player really uses. */

beforeEach(() => {
  // Works out the win chance like the real background worker; every other worker stays silent.
  vi.stubGlobal('Worker', class {
    heard = new Set<(e: unknown) => void>();
    postMessage(m: { id?: string; input?: Parameters<typeof pregameHomeChance>[0] }) { if (m?.input) { worked++; const home = pregameHomeChance(m.input, 12); setTimeout(() => this.heard.forEach(f => f({ data: { id: m.id, home } }))); } }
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
const wins = () => document.querySelector('.fc-team strong')!.textContent;
const strip = () => screen.getByRole('navigation', { name: 'Your last games and the next one' });
const played = () => within(strip()).queryAllByRole('button', { name: /You (won|lost)/ });
async function go(tab: string) {
  const at = location.hash.split('/');
  // Going to an address saves the league and opens it again from this device, so every step below also checks the save.
  await act(async () => { location.hash = `#/league/${at[2]}/${tab}`; await new Promise(r => setTimeout(r, 60)); });
  await waitFor(() => { if (!document.querySelector('.franchise-context')) throw new Error('still opening'); }, wait);
  await act(async () => { await new Promise(r => setTimeout(r, 150)); });
}
async function play() {
  const n = played().length;
  if (!screen.queryByRole('dialog', { name: 'Play' })) fireEvent.click(document.querySelector('.play-button-fixed')!);
  fireEvent.click(await screen.findByRole('button', { name: 'Next Game' }, wait));
  await waitFor(() => expect(played().length).toBeGreaterThan(n), wait);
}

describe('god mode in the real game', () => {
  it('shows the header, then takes a team, decides a game, follows a player, heals and edits a box score', { tags: 'long' }, async () => {
    localStorage.removeItem(FIRST_GAME_KEY);
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Franchise/ }, wait));
    fireEvent.click(await screen.findByRole('button', { name: /^Los Angeles/ }, wait));
    fireEvent.click(await screen.findByRole('button', { name: 'Go to your office' }, { timeout: 40_000 }));
    await waitFor(() => expect(header()).toContain('Los Angeles'), wait);
    fireEvent.click(await screen.findByRole('button', { name: /Skip/ }, wait).catch(() => document.body));
    for (let i = 0; i < 7; i++) await play();
    expect(header()).toMatch(/Los Angeles.*\d-\d.*20\d\d-\d\d season/);
    expect(played()).toHaveLength(8);
    await waitFor(() => expect(strip().textContent).toMatch(/\d+%/), wait);
    const chance = () => within(strip()).getByRole('button', { name: /Your win chance is/ }).getAttribute('aria-label'), first = chance(), asked = worked;
    await go('leagueSettings?sub=season');
    await go('leagueSettings?sub=cap');
    // Two pages and two trips through the save later, the same game still shows the same chance, without working it out again.
    await waitFor(() => expect(chance()).toBe(first), wait);
    expect(worked).toBe(asked);
    // A league that counts shows none of it.
    expect(document.querySelector('.god-bar, .god-panel')).toBeNull();

    await go('sandbox');
    fireEvent.click(await screen.findByRole('switch', { name: /God mode \(Sandbox\): Off/ }, wait));
    fireEvent.click(within(await screen.findByRole('dialog', {}, wait)).getAllByRole('button').at(-1)!);
    const panel = await screen.findByRole('region', { name: 'God mode tools' }, wait);
    const team = within(panel).getAllByRole('combobox')[0] as HTMLSelectElement;
    const heat = [...team.options].find(o => /Miami/.test(o.text)) ?? team.options[3];
    fireEvent.change(team, { target: { value: heat.value } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Take control' }));
    await waitFor(() => expect(header()).toContain(heat.text), wait);

    // Any other team's page has the button too.
    await go('teamProfile');
    const other = [...team.options].find(o => /Boston/.test(o.text))!;
    await go(`teamProfile?team=${encodeURIComponent(other.value)}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Take control of this team' }, wait));
    await waitFor(() => expect(header()).toContain(other.text), wait);
    fireEvent.click(screen.getByRole('radio', { name: 'Lose it' }));
    expect(strip().textContent).toContain('DECIDED');
    expect(within(strip()).getByRole('button', { name: /Your win chance is 0%/ })).toBeTruthy();
    const games = played().length; await play();
    expect(played()[games].getAttribute('aria-label')).toContain('You lost');
    expect(strip().textContent).not.toContain('DECIDED');

    // Follow a player on another team: his team is yours at once.
    const star = document.querySelector<HTMLOptionElement>('datalist option');
    await go('sandbox');
    const names = [...document.querySelectorAll<HTMLOptionElement>('datalist option')], him = names.find(o => !o.text.startsWith(other.text) && !o.text.startsWith('Free agent')) ?? star!;
    fireEvent.change(screen.getAllByPlaceholderText('Type a name')[0], { target: { value: him.value } });
    fireEvent.click(screen.getByRole('button', { name: 'Follow' }));
    await waitFor(() => expect(header()).toContain(him.text.split(' · ')[0]), wait);
    await go(`editor?player=${encodeURIComponent(him.value)}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Injure' }, wait));
    fireEvent.click(await screen.findByRole('button', { name: /^Heal \(/ }, wait));
    expect(await screen.findByRole('button', { name: 'Injure' }, wait)).toBeTruthy();

    // A box score, opened from the header.
    fireEvent.click(played().at(-1)!);
    fireEvent.click(await screen.findByRole('button', { name: /Edit box score/ }, wait));
    const box = screen.getByRole('region', { name: 'Edit box score' }), scores = within(box).getAllByRole('spinbutton');
    const mineWon = /You won/.test(played().at(-1)!.getAttribute('aria-label')!), record = wins();
    fireEvent.change(scores[0], { target: { value: '133' } }); fireEvent.change(scores[1], { target: { value: '101' } });
    fireEvent.click(within(box).getByRole('button', { name: 'Set this final score' }));
    fireEvent.click(within(box).getByRole('button', { name: 'Save this box score' }));
    await waitFor(() => expect(played().at(-1)!.getAttribute('aria-label')).toMatch(/133.*101/), wait);
    const nowWon = /You won/.test(played().at(-1)!.getAttribute('aria-label')!);
    expect(wins() === record).toBe(nowWon === mineWon);
  });
});
