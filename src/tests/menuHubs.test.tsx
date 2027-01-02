// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MinigamesHub } from '../components/menu/MinigamesHub';
import { PlayHub } from '../components/menu/PlayHub';
import { OthersHub } from '../components/menu/OthersHub';
import { menuHash, menuSectionOf, MENU_SECTIONS } from '../menu/sections';
import { modesIn } from '../menu/modeCatalog';
import { MENU_DESIGNS, readMenuDesign, saveMenuDesign } from '../menu/design';
import { loadRelics } from '../relics/relics';
import { parseRoute } from '../navigation/routes';
import { WeeklyHub } from '../components/menu/WeeklyHub';
import { loadBoard } from '../cloud/boards';
import { weekKey } from '../retention/week';

vi.mock('../cloud/account', async (original) => ({ ...await original<typeof import('../cloud/account')>(), cloudEnabled: true }));
vi.mock('../cloud/boards', async (original) => ({ ...await original<typeof import('../cloud/boards')>(), loadBoard: vi.fn() }));

afterEach(() => { cleanup(); localStorage.clear(); });

describe('CourtVision menu', () => {
  it('falls back to Fieldhouse for old or invalid preferences and remembers a valid choice', () => {
    localStorage.setItem('cv-menu-design', 'retired');
    expect(readMenuDesign()).toBe('fieldhouse');
    saveMenuDesign('pocket');
    expect(readMenuDesign()).toBe('pocket');
  });

  it('updates the franchise artwork in place', () => {
    const props = { onOpen: vi.fn(), onContinue: vi.fn(), onResume: vi.fn(), saves: [], busy: null };
    const { rerender } = render(<PlayHub {...props} />);
    const franchise = screen.getByRole('button', { name: /^Franchise ?(Run|Start)/ });
    const sources = new Set<string>();
    for (const { id } of MENU_DESIGNS) {
      rerender(<PlayHub {...props} design={id} />);
      const card = screen.getByRole('button', { name: /^Franchise ?(Run|Start)/ });
      expect(card).toBe(franchise);
      const src = card.querySelector('img')?.getAttribute('src');
      expect(src).toBeTruthy();
      sources.add(src!);
    }
    expect(sources.size).toBe(MENU_DESIGNS.length);
  });

  it('round-trips each hub through its own hash', () => {
    for (const section of MENU_SECTIONS) expect(menuSectionOf(menuHash(section.id))).toBe(section.id);
    expect(menuSectionOf('#/menu/unknown')).toBeUndefined();
  });

  it('keeps all seven modes, saved leagues and franchise variants reachable', () => {
    const open = vi.fn(), list = vi.fn();
    render(<PlayHub onOpen={open} onContinue={list} onResume={vi.fn()} saves={[]} busy={null} />);
    for (const [name, mode] of [[/^Franchise ?Run/, 'Franchise'], [/^Career ?Be/, 'Career Mode'], ...['League Hunt', 'Survival', 'Story Mode', 'Your Career'].map(m => [m, m])] as [string | RegExp, string][]) {
      fireEvent.click(screen.getByRole('button', { name }));
      expect(open.mock.lastCall?.[0].title).toBe(mode);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Saved leagues' }));
    expect(list).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Franchise challenges' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Time Machine/ }));
    expect(open.mock.lastCall?.[0].action).toEqual({ kind: 'create', challenge: 'timeMachine' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '82-0 Challenge' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Category Draft/ }));
    expect(open.mock.lastCall?.[0].action).toEqual({ kind: 'start', mode: 'category' });
  });

  it('resumes the most recently played league without opening the save list', () => {
    const resume = vi.fn(), list = vi.fn();
    const saves = [
      { id: 'old', name: 'Old league', createdAt: 1, updatedAt: 2, teamCount: 30 },
      { id: 'latest', name: 'Active league', createdAt: 1, updatedAt: 3, teamCount: 30 },
    ];
    render(<PlayHub onOpen={vi.fn()} onContinue={list} onResume={resume} saves={saves} busy={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(resume).toHaveBeenCalledWith('latest');
    expect(list).not.toHaveBeenCalled();
  });

  it('filters and launches every catalogued minigame and shows stored records', () => {
    localStorage.setItem('cv-arcade', JSON.stringify({ hilo: { best: 24, runs: 3, weeks: {} } }));
    localStorage.setItem('cv-street-best', '11');
    const open = vi.fn();
    render(<MinigamesHub onOpen={open} busy={null} />);
    const games = modesIn('quick', 'compete').filter(e => e.action.kind === 'arcade');
    for (const game of games) {
      fireEvent.click(screen.getByRole('button', { name: game.title }));
      expect(open.mock.lastCall?.[0].action).toEqual(game.action);
    }
    expect(screen.getByRole('button', { name: 'Higher or Lower' }).textContent).toContain('24');
    expect(screen.getByRole('button', { name: '3v3 Street' }).textContent).toContain('11');
    fireEvent.click(screen.getByRole('button', { name: 'Arcade' }));
    expect(screen.queryByRole('button', { name: 'Daily Grid' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Legends Tournament' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1v1' })).toBeTruthy();
  });

  it('shows the current weekly board and opens rankings outside the clipped dashboard card', async () => {
    const rewards = vi.fn();
    vi.mocked(loadBoard).mockResolvedValue({ total: 1, you: null, rows: [
      { rank: 1, userId: 'gm-1', username: 'TopGM', score: 816, detail: '', you: false },
    ] });
    render(<WeeklyHub xp={0} busy={null} onRewards={rewards} onOpen={vi.fn()} onBoards={vi.fn()} onRebuild={vi.fn()} />);
    expect(await screen.findByText('TopGM')).toBeTruthy();
    expect(screen.getByText('816 pts')).toBeTruthy();
    expect(loadBoard).toHaveBeenCalledWith({ kind: 'week', week: weekKey() }, 5);
    fireEvent.click(screen.getByRole('button', { name: /View rewards/ }));
    expect(rewards).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Full standings/ }));
    expect(screen.getByRole('dialog', { name: 'Weekly leaderboard' }).closest('.arena-panel')).toBeNull();
  });

  it('opens the almanac for the league the player chooses', () => {
    const go = vi.fn();
    render(<OthersHub saves={[{ id: 'save/42', name: 'Golden State', createdAt: 1, updatedAt: 2, teamCount: 30 }]} wallet={loadRelics()}
      onOpen={go} onProfile={go} onBoards={go} onRelics={go} onShop={go} onCloset={go} onLocker={go} onFriendList={go}
      onRoad={go} onAchievements={go} onSettings={go} onPhone={go} />);
    fireEvent.click(screen.getByRole('button', { name: /Almanac/ }));
    const link = within(screen.getByRole('dialog')).getByRole('link', { name: /Golden State/ });
    expect(parseRoute(link.getAttribute('href')!)).toEqual({ saveId: 'save/42', tab: 'almanac' });
  });
});
