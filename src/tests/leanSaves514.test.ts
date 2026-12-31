import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { keepBestDuos, KEPT_DUOS, type DuoSeason50 } from '../simulation/leagueStories50';
import { createSave, savesDb, updateSave } from '../storage/saves';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { initializeCoaching } from '../simulation/staffManagement';

vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });

/* What a long save no longer carries: rows nobody can open. */

describe('lean saves', () => {
  it('keeps the practice reports of your own team only, and leaves the league you are playing alone', async () => {
    const { league, extras } = generateFullLeague(5, 4, 13, 20, '2026'), me = league.teams[1].teamId, report = { date: '2026-11-02', season: '2026', kind: 'weekly' as const, summary: 'A week of practice.', items: ['x'] };
    const ready = initializeCoaching(league, me), full = { ...ready, teams: ready.teams.map(t => ({ ...t, coachingControl: { ...t.coachingControl!, reports: [report, report] } })) };
    const id = await createSave('Lean', full, extras, me), kept = async () => (await savesDb.saves.get(id))!.snapshot.league.teams.map(t => t.coachingControl!.reports.length);
    expect(await kept()).toEqual([0, 2, 0, 0]);
    expect(full.teams.every(t => t.coachingControl.reports.length === 2)).toBe(true);
    await updateSave(id, full, extras, league.teams[2].teamId);
    expect(await kept()).toEqual([0, 0, 2, 0]);
  });
  it('keeps the most successful pairs of each team and season', () => {
    const row = (teamId: string, season: string, wins: number): DuoSeason50 => ({ a: `a${wins}`, b: 'b', season, teamId, games: 60, wins, playoffGames: 0, playoffWins: 0, assists: 1, points: wins * 10, bestPoints: 40, bestGame: 'g', champion: false });
    const rows = ['x', 'y'].flatMap(t => ['2025', '2026'].flatMap(s => Array.from({ length: 40 }, (_, i) => row(t, s, i)))), best = keepBestDuos(rows);
    expect(best).toHaveLength(4 * KEPT_DUOS);
    expect(Math.min(...best.map(d => d.wins))).toBe(40 - KEPT_DUOS);
    expect(keepBestDuos(best)).toEqual(best);
  });
});
