// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { COURT_DESIGNS, JERSEY_DESIGNS, jerseyPattern, jerseyPatternSmall } from '../simulation/teamDesigns';
import { resolveTeamIdentity } from '../simulation/teamIdentity';
import { TeamIdentityPanel } from '../components/TeamIdentityPanel';
import { loadRelics, saveRelics } from '../relics/relics';
import { buildPlayerSprite } from '../visuals/playerSprite';
import type { LeagueTeam } from '../simulation/league';

const team = { teamId: 'HAR', name: 'Harbor City Gulls', seasons: [], identity: undefined } as unknown as LeagueTeam;
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('team designs', () => {
  it('has 10 jerseys and 8 courts to buy, from 800 to 2,000 coins', () => {
    const jerseys = JERSEY_DESIGNS.filter(d => d.key);
    expect([jerseys.length, COURT_DESIGNS.length]).toEqual([10, 8]);
    for (const d of [...jerseys, ...COURT_DESIGNS]) expect(d.price >= 800 && d.price <= 2000, d.name).toBe(true);
    expect(new Set([...jerseys, ...COURT_DESIGNS].map(d => d.key)).size).toBe(18);
  });
  it('draws every bought pattern, on the big and the small figure, and leaves free ones as they were', () => {
    const cells = (style: (typeof JERSEY_DESIGNS)[number]['id']) => { let big = 0, small = 0; for (let y = 0; y < 20; y++) for (let x = 0; x < 24; x++) if (jerseyPattern(style, x, y) > 0) big++; for (let r = 1; r < 9; r++) for (let c = 0; c < 12; c++) if (jerseyPatternSmall(style, c, 12, r)) small++; return [big, small]; };
    for (const d of JERSEY_DESIGNS) { const [big, small] = cells(d.id); if (d.key) { expect(big, d.id).toBeGreaterThan(20); expect(big, d.id).toBeLessThan(400); expect(small, d.id).toBeGreaterThan(2); } else expect([big, small]).toEqual([0, 0]); }
    const art = (jerseyStyle: 'classic' | 'hoops') => JSON.stringify(buildPlayerSprite({ playerId: 'Jo', primary: '#1d5fbf', secondary: '#ffc72c', jerseyNumber: 7, jerseyStyle }));
    expect(art('hoops')).not.toBe(art('classic'));
  });
  it('keeps a design in the team, and drops one it does not know', () => {
    expect(resolveTeamIdentity({ ...team, identity: { jerseyStyle: 'sash', courtDesign: 'rays' } as never })).toMatchObject({ jerseyStyle: 'sash', courtDesign: 'rays' });
    const odd = resolveTeamIdentity({ ...team, identity: { jerseyStyle: 'x', courtDesign: 'y' } as never });
    expect([odd.jerseyStyle, 'courtDesign' in odd]).toEqual(['classic', false]);
  });
  it('lets you try a design, and saves it once it is bought', () => {
    saveRelics({ ...loadRelics(), coins: 1500 });
    const onChange = vi.fn();
    render(<TeamIdentityPanel team={team} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Team Identity' }));
    fireEvent.click(screen.getByRole('radio', { name: /^Sash/ }));
    const save = () => screen.getByRole('button', { name: 'Save Team Identity' }) as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Buy Sash/ }));
    act(() => { vi.advanceTimersByTime(8000); });
    expect([loadRelics().coins, loadRelics().cosmetics]).toEqual([500, ['team-jersey-sash']]);
    expect(save().disabled).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: /^Skyline/ }));
    expect(save().disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Buy Skyline/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /^Plain floor/ }));
    fireEvent.click(save());
    expect(onChange.mock.calls[0][0]).toMatchObject({ jerseyStyle: 'sash' });
    expect('courtDesign' in onChange.mock.calls[0][0]).toBe(false);
  });
});
