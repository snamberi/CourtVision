// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TitleParade } from '../components/parade/TitleParade';
import { ParadeScene } from '../components/parade/ParadeScene';
import { StatueGarden, StatuePanel } from '../components/statues/StatuePanel';
import { loadRelics, saveRelics } from '../relics/relics';
import { PARADE_PRICE, paidParades, paradeId, rememberParade } from '../relics/parades';
import { readAvatar } from '../profile/avatar';
import type { CareerMeta } from '../career/career';

const title = { id: paradeId(7, 'gulls', '2026-27'), team: 'Harbor City Gulls', year: '2027', primary: '#1d5fbf', secondary: '#ffc72c' };
const career = { id: 'c1', playerId: 'Tyrese Reed', mode: 'standard', status: 'retired', years: [], identity: { name: 'Tyrese Reed', jersey: 7 }, retired: { age: 38, season: '2040-41', legacy: 50, rank: null, hallOfFame: 'no' } } as unknown as CareerMeta;
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('charges for a parade once, after the time to undo, and then plays it again for free', () => {
  saveRelics({ ...loadRelics(), coins: 500 });
  render(<TitleParade title={title} />);
  fireEvent.click(screen.getByRole('button', { name: /hold a parade/i }));
  expect(loadRelics().coins).toBe(500);
  act(() => { vi.advanceTimersByTime(8000); });
  expect(loadRelics().coins).toBe(500 - PARADE_PRICE);
  expect(paidParades()).toEqual([title.id]);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: 'Watch the parade' }));
  expect(screen.getByRole('img', { name: /title parade for the 2027 champions/i })).toBeTruthy();
  expect(loadRelics().coins).toBe(100);
});
it("won't sell a parade without the coins, and remembers the last 20", () => {
  saveRelics({ ...loadRelics(), coins: 399 });
  render(<TitleParade title={title} />);
  expect((screen.getByRole('button', { name: /hold a parade/i }) as HTMLButtonElement).disabled).toBe(true);
  for (let i = 0; i < 30; i++) rememberParade(`p${i}`);
  expect([paidParades().length, paidParades()[0]]).toEqual([20, 'p29']);
});
it('draws a parade that needs nothing from outside, so it can be saved as a picture', () => {
  const { container } = render(<ParadeScene {...title} id="x" gm="saba" look={readAvatar()} />);
  expect(container.innerHTML).not.toMatch(/https?:\/\/(?!www\.w3\.org)|url\(|var\(--/);
  for (const use of container.querySelectorAll('use')) expect(container.querySelector(use.getAttribute('href')!)).toBeTruthy();
});
it('puts up a statue from the career page and shows it in the garden', () => {
  saveRelics({ ...loadRelics(), coins: 1000 });
  const page = render(<StatuePanel meta={career} />);
  expect((screen.getByRole('button', { name: /put up in gold/i }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('radio', { name: /silver/i }));
  fireEvent.click(screen.getByRole('radio', { name: 'Arms up' }));
  fireEvent.click(screen.getByRole('button', { name: /put up in silver/i }));
  act(() => { vi.advanceTimersByTime(8000); });
  expect([loadRelics().coins, loadRelics().statues]).toEqual([100, { c1: 's2' }]);
  fireEvent.click(screen.getByRole('radio', { name: 'Layup' }));
  expect([loadRelics().coins, loadRelics().statues]).toEqual([100, { c1: 's0' }]);
  page.unmount();
  render(<StatueGarden careers={[career]} />);
  expect(screen.getByRole('img', { name: /silver statue of tyrese reed/i })).toBeTruthy();
});
