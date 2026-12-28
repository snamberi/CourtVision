// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { RELICS, RELICS_FOCUS_KEY, RELICS_KEY, RELIC_SETS, SECRET_RELICS, loadRelics, type RelicState } from '../relics/relics';
import { RelicVault } from '../components/relics/RelicVault';

const today = new Date().toISOString().slice(0, 10);
const base = { v: 1, spins: 0, coins: 0, gems: 0, owned: {}, secrets: [], granted: [], history: [], upgraded: [], equipped: [], slotsBought: 0, pity: { epic: 0, legendary: 0, mythic: 0, lucky: 0 }, opens: 0, ledger: [], rewards: [], salt: 7, achSeeded: true, dailyCoins: today };
const plain = RELICS.filter(r => !r.stack), commons = plain.filter(r => r.rarity === 'common');
const start = (s: Partial<RelicState> = {}, view: 'vault' | 'shop' = 'vault', onSwitch = vi.fn()) => { localStorage.setItem(RELICS_KEY, JSON.stringify({ ...base, ...s })); render(<RelicVault onExit={() => {}} view={view} onSwitch={onSwitch} />); return onSwitch; };
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const fold = (title: string) => fireEvent.click(screen.getByText(title));
const land = () => act(() => { vi.advanceTimersByTime(1200); });

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('opens on one button: spin, free Lucky Spin, or where to get more', () => {
  start({ spins: 2, luckySpins: 1 });
  press(/^Spin 2 left/); expect(loadRelics().spins).toBe(1); land();
  expect(Object.keys(loadRelics().owned)).toHaveLength(1);
  press(/Free Lucky Spin \(1\)/); expect(loadRelics().luckySpins).toBe(0); land();
  cleanup(); start({ luckySpins: 3 }); press(/^Free Lucky Spin 3 left/); expect(loadRelics().luckySpins).toBe(2); land();
  cleanup(); const shop = start(); press('Get more spins'); expect(shop).toHaveBeenCalled();
});

it('opens ten at once, and ten free Lucky Spins', () => {
  start({ spins: 12, luckySpins: 10 });
  press('Spin 10 at once'); land(); expect(loadRelics().spins).toBe(2);
  press(/10 Lucky Spins at once/); land(); expect(loadRelics().luckySpins).toBe(0);
});

it('puts a benched relic in a slot, takes one out and upgrades it', () => {
  const [a, b] = commons;
  start({ owned: { [a.id]: 1, [b.id]: 1 }, equipped: [a.id], coins: 1000 });
  press('My relics');
  press(new RegExp(`^${b.name}, Common`)); press('Put in a slot'); expect(loadRelics().equipped).toEqual([a.id, b.id]);
  press(/^Upgrade to/); expect(loadRelics().upgraded).toContain(b.id); expect(loadRelics().coins).toBe(850);
  press('Take out of its slot'); expect(loadRelics().equipped).toEqual([a.id]);
});

it('keeps sets, fusing, secrets, mastery, loadouts and the unfound relics one press away', () => {
  start({ owned: { [commons[0].id]: 6 }, equipped: [commons[0].id], secrets: ['ironWill'] });
  press('My relics');
  fold('Still to find'); expect(screen.getAllByText('???').length).toBeGreaterThanOrEqual(RELICS.length - 1);
  fold('Sets'); for (const s of RELIC_SETS) expect(screen.getByText(s.name)).toBeTruthy();
  fold('Secrets'); for (const s of SECRET_RELICS) expect(screen.getByText(s.name)).toBeTruthy();
  fold('Relic mastery'); expect(screen.getByText(/^Runs 0\//)).toBeTruthy();
  fold('Fuse spares'); fireEvent.click(screen.getAllByRole('button', { name: 'Fuse' })[0]);
  expect(Object.keys(loadRelics().owned)).toHaveLength(2);
  fold('Saved loadouts'); fireEvent.change(screen.getByLabelText('Loadout name'), { target: { value: 'Mine' } }); press('Save slots');
  press('Use'); press('Delete Mine'); expect(JSON.parse(localStorage.getItem('cv-relic-loadouts')!)).toEqual([]);
});

it('shows no stray 0 beside an unfound relic', () => {
  start(); press('My relics'); fold('Still to find');
  expect(document.body.textContent).not.toContain('???0');
});

it('sells the same things at the same prices', () => {
  start({ coins: 20000, gems: 300 }, 'shop');
  press('Buy a Relic Spin for 200 coins'); expect(loadRelics()).toMatchObject({ coins: 19800, spins: 1 });
  press('Open a Lucky Spin for 1000 coins'); land(); expect(loadRelics().coins).toBeGreaterThanOrEqual(18800);
  const big = screen.queryByRole('button', { name: 'Nice!' }); if (big) fireEvent.click(big);
  press('Open an Ultra Lucky Spin for 20 gems'); land(); expect(loadRelics().gems).toBe(280);
  const again = screen.queryByRole('button', { name: 'Nice!' }); if (again) fireEvent.click(again);
  press(/^Buy relic slot 11/); expect(loadRelics().slotsBought).toBe(1);
  fold('Gem name colours'); press('Buy Prism for 80 gems'); act(() => { vi.advanceTimersByTime(8100); }); expect(loadRelics().cosmetics).toContain('gem-prism');
  fold('All shop cosmetics'); fireEvent.click(screen.getAllByRole('button', { name: /^Star / })[0]); expect(loadRelics().wishlist).toHaveLength(1);
  fold('Coin history'); expect(screen.getByText('Relic Spin', { selector: 'li span' })).toBeTruthy();
});

it('goes from the shop to My relics in one press', () => {
  const toVault = start({}, 'shop');
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Relic sections' })).getByRole('button', { name: 'My relics' }));
  expect(toVault).toHaveBeenCalled(); expect(sessionStorage.getItem(RELICS_FOCUS_KEY)).toBe('mine');
  cleanup(); start(); expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('My relics');
});
