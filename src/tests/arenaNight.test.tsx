// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ArenaNightPanel, useArenaNight } from '../components/ArenaNight';
import { Mascot } from '../components/WatchSideline';
import { NIGHT_COSTUMES, buyNightSeason, nightKeys, nightPaid, readNight, seasonPaid } from '../arena/arenaNight';
import { loadRelics, mergeRelics, saveRelics } from '../relics/relics';
import { WatchCourt } from '../components/WatchCourt';
import { resolveTeamIdentity } from '../simulation/teamIdentity';
import type { CourtFrame } from '../simulation/courtMotion';

const keys = nightKeys(7, 'HAR', '2026-27', 12), next = nightKeys(7, 'HAR', '2026-27', 14), later = nightKeys(7, 'HAR', '2027-28', 12);
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const Look = () => <output>{JSON.stringify(useArenaNight(keys))}</output>;

describe('arena nights', () => {
  it('dresses up one game for 100 coins, and lets you change the look for free', () => {
    saveRelics({ ...loadRelics(), coins: 250 });
    render(<><ArenaNightPanel keys={keys} team="Harbor City Gulls" /><Look /></>);
    expect(screen.getByText('null')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /This game/ }));
    act(() => { vi.advanceTimersByTime(8000); });
    expect(loadRelics().coins).toBe(150);
    expect([nightPaid(loadRelics(), keys), nightPaid(loadRelics(), next)]).toEqual([true, false]);
    fireEvent.change(screen.getByLabelText('Mascot costume'), { target: { value: 'wizard' } });
    fireEvent.click(screen.getByLabelText('Light show'));
    expect(readNight().look).toEqual({ lights: false, crowd: true, costume: 'wizard' });
    expect(screen.getByText('{"lights":false,"crowd":true,"costume":"wizard"}')).toBeTruthy();
    expect(loadRelics().coins).toBe(150);
  });
  it('covers every home game of one season for 800, on every device', () => {
    const s = buyNightSeason({ ...loadRelics(), coins: 1000 }, keys, 'Gulls')!;
    expect(s.coins).toBe(200);
    expect([seasonPaid(s, next), seasonPaid(s, later)]).toEqual([true, false]);
    expect(buyNightSeason({ ...s, coins: 5000 }, next, 'Gulls')).toBeNull();
    const met = mergeRelics({ ...loadRelics(), coins: 1000 }, s);
    expect([met.coins, met.nights]).toEqual([200, [keys.season]]);
    let many = { ...loadRelics(), coins: 100_000 };
    for (let y = 0; y < 20; y++) many = buyNightSeason(many, nightKeys(7, 'HAR', `${2030 + y}`, 1), 'Gulls')!;
    expect(many.nights).toHaveLength(12);
  });
  it('changes only the picture of the court', () => {
    const frame: CourtFrame = { players: [], ball: { x: 512, y: 307, z: 20, spin: 0 }, phase: 'Tip', hoop: { x: 900, y: 310 }, attackRight: true, net: 0, offenseTeamId: 'HAR' };
    const props = { frame, home: { teamId: 'HAR', name: 'Harbor City Gulls' }, away: { teamId: 'DES', name: 'Desert Foxes' }, rosters: [] };
    const { container, rerender } = render(<WatchCourt {...props} />);
    expect(container.querySelector('[data-testid="arena-light-show"], [data-testid="arena-mascot"]')).toBeNull();
    rerender(<WatchCourt {...props} night={{ lights: true, crowd: true, costume: 'hero' }} />);
    expect(container.querySelector('[data-testid="arena-light-show"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="mascot-hero"]')).toBeTruthy();
  });
  it('has a drawing for every costume', () => {
    const identity = resolveTeamIdentity({ teamId: 'HAR', name: 'Harbor City Gulls' });
    for (const c of NIGHT_COSTUMES.filter(x => x.id !== 'none')) { const { container, unmount } = render(<svg><Mascot level={1} identity={identity} hype={0} costume={c.id} /></svg>); expect(container.querySelector(`[data-testid="mascot-${c.id}"]`), c.id).toBeTruthy(); unmount(); }
  });
});
