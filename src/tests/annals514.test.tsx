// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateRemainingSeason, type League } from '../simulation/league';
import { generatePlayoffBracket, simulateFullPlayoffs } from '../simulation/playoffs';
import { beginNewSeasonRoster, finalizeNewSeasonSchedule } from '../simulation/seasonTransition';
import { generateNewsFeed } from '../simulation/news';
import type { GMLeagueExtras } from '../simulation/gm';
import { emptySeasonStatTotals } from '../simulation/types';
import { numberLineage } from '../simulation/jerseys';
import { allDecadeTeams } from '../simulation/decades';
import { isNewScore, scorigami } from '../simulation/scorigami';
import { stretchTotals } from '../simulation/stretch';
import { whyItHappened } from '../simulation/whyResult';
import { farewellOf, summerFarewells } from '../simulation/farewell';
import { agedLook, lookNow, throughTheYears } from '../visuals/agedLook';
import { DecadesPage, JerseyNumbersPage, ScorigamiPage } from '../components/annals/AnnalsPages';
import { WhyResult } from '../components/nights/WhyResult';
import { FarewellNight, Farewells } from '../components/farewell/Farewells';
import { PlayerStatsPage } from '../components/PlayerStatsPage';

afterEach(cleanup);
vi.setConfig({ testTimeout: 120_000, hookTimeout: 240_000 });

let played: League, mid: League, league: League, extras: GMLeagueExtras;
beforeAll(() => {
  ({ league, extras } = generateFullLeague(5, 8, 13, 28, '2026'));
  for (let y = 0; y < 4; y++) {
    const season = simulateRemainingSeason(league, 11 + y), done = simulateFullPlayoffs(generatePlayoffBracket(season, 4), season, 3 + y);
    played = { ...done.league, playoffBracket: done.bracket, seasonPhase: 'playoffs' as League['seasonPhase'] };
    const next = beginNewSeasonRoster(played, extras, y + 1, { minGames: 1 }, { teamId: done.bracket.championTeamId!, teamName: 'Champs', fmvp: null });
    mid = next.league; extras = next.extras;
    league = finalizeNewSeasonSchedule(next.league);
  }
});

describe('the league remembers', () => {
  it('every final score, folded small when a season ends and counted once', () => {
    const now = scorigami(played), after = scorigami(mid), later = scorigami(league);
    expect(now.games).toBeGreaterThan(250);
    expect(after.games).toBe(now.games);
    expect(later.scores.length).toBe(now.scores.length);
    expect(league.scorigami!.s.length).toBe(now.scores.length * 5);
    expect(league.scorigami!.from).toBe('2026');
    expect(now.scores.every(s => s.win > s.lose)).toBe(true);
    expect(now.fresh.length).toBeGreaterThan(5);
    expect(isNewScore(played, now.fresh[0].result)).toBe(true);
    const seen = played.schedule.find(g => g.result && !now.fresh.some(f => f.result === g.result))!;
    expect(isNewScore(played, seen.result!)).toBe(false);
    render(<ScorigamiPage league={played} />);
    expect(document.querySelectorAll('.score-dot')).toHaveLength(now.scores.length);
    fireEvent.click(document.querySelector('.score-dot')!);
    expect(document.querySelector('.score-key')!.textContent).toMatch(/\d+-\d+: seen/);
  });
  it('who wore a number, from their seasons in your league, best first', () => {
    const rows = Array.from({ length: 100 }, (_, n) => numberLineage(league, extras.freeAgents, n));
    const retired = rows.flat().filter(r => r.status === 'retired');
    expect(retired.length).toBeGreaterThan(3);
    for (const r of rows) expect(r.map(x => x.points)).toEqual([...r.map(x => x.points)].sort((a, b) => b - a));
    const busy = rows.reduce((best, r, n) => r.length > rows[best].length ? n : best, 0), pick = vi.fn();
    render(<JerseyNumbersPage league={league} extras={extras} controlledTeamId={league.teams[0].teamId} onSelectPlayer={pick} />);
    fireEvent.click(within(screen.getByRole('group', { name: 'Pick a number' })).getByRole('button', { name: String(busy) }));
    expect(screen.getByRole('heading', { name: `Number ${busy}` })).toBeTruthy();
    fireEvent.click(document.querySelector('.number-line button')!);
    expect(pick).toHaveBeenCalledWith(rows[busy][0].player.playerId);
  });
  it('the best of a decade: five to a team, two guards, two forwards and a center, nobody twice', () => {
    const [d] = allDecadeTeams(league, extras.freeAgents);
    // 2026 to 2029: four seasons of the 2020s, and the last one closes the decade.
    expect([d.start, d.played, d.done]).toEqual([2020, 4, true]);
    const all = d.teams.flat();
    expect(new Set(all.map(s => s.player.playerId)).size).toBe(all.length);
    for (const t of d.teams) expect(t.map(s => s.spot)).toEqual(['G', 'G', 'F', 'F', 'C']);
    expect(d.best!.score).toBe(Math.max(...all.map(s => s.score)));
    expect(d.teams[0].reduce((n, s) => n + s.score, 0)).toBeGreaterThan(d.teams[1].reduce((n, s) => n + s.score, 0));
    render(<DecadesPage league={league} extras={extras} onSelectPlayer={() => {}} />);
    expect(screen.getByRole('region', { name: 'First team' }).querySelectorAll('li')).toHaveLength(5);
    expect(JSON.stringify(generateNewsFeed(mid, extras))).toContain('is the Player of the 2020s');
  });
});

describe('stats over any stretch', () => {
  it('a whole season adds up to the season line, and each filter keeps only its games', () => {
    const every = stretchTotals(played, {}), wins = stretchTotals(played, { result: 'won' }), losses = stretchTotals(played, { result: 'lost' }), last = stretchTotals(played, { last: 5 });
    for (const p of played.teams[0].seasons.filter(p => p.seasonStats?.gamesPlayed)) {
      const t = every.get(p.playerId)!;
      if (p.seasonStats!.gamesPlayed === t.gamesPlayed) expect(t.points).toBe(p.seasonStats!.points);
      expect((wins.get(p.playerId)?.points ?? 0) + (losses.get(p.playerId)?.points ?? 0)).toBe(t.points);
      expect(last.get(p.playerId)!.gamesPlayed).toBe(Math.min(5, t.gamesPlayed));
    }
    const foe = played.teams[1].teamId, vs = stretchTotals(played, { against: foe, from: 0, to: 30 });
    const max = played.schedule.filter(g => g.round <= 30 && (g.homeTeamId === foe || g.awayTeamId === foe)).length;
    for (const t of vs.values()) expect(t.gamesPlayed).toBeLessThanOrEqual(max);
    expect(stretchTotals(played, { playoffs: true }).size).toBeGreaterThan(20);
    expect(emptySeasonStatTotals().points).toBe(0);
  });
  it('is a fold on the stats page that changes the table and can be cleared', () => {
    render(<PlayerStatsPage teams={played.teams} league={played} onSelect={() => {}} />);
    const most = () => Math.max(...[...document.querySelectorAll('.stat-line-table tbody tr')].map(r => Number(r.children[2].textContent)));
    expect(most()).toBeGreaterThan(10);
    fireEvent.change(screen.getByLabelText('How many games'), { target: { value: '5' } });
    expect(most()).toBe(5);
    expect(screen.queryByRole('button', { name: 'Advanced' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Whole season' }));
    expect(most()).toBeGreaterThan(10);
  });
});

describe('why you won or lost', () => {
  it('reasons sit on the winning side, biggest first, for hundreds of games', () => {
    let without = 0, games = 0;
    for (const g of played.schedule) for (const id of [g.homeTeamId, g.awayTeamId]) {
      if (!g.result) continue;
      games++;
      const w = whyItHappened(g.result, played.teams.find(t => t.teamId === id)!);
      expect(w.won).toBe((g.result.homeScore > g.result.awayScore) === (id === g.homeTeamId));
      expect(w.reasons.every(r => (r.points > 0) === w.won)).toBe(true);
      if (!w.reasons.length) without++;
      expect(w.reasons.map(r => Math.abs(r.points))).toEqual([...w.reasons.map(r => Math.abs(r.points))].sort((a, b) => b - a));
      for (const r of [...w.reasons, ...(w.but ? [w.but] : [])]) expect(r.text).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(without / games).toBeLessThan(0.04);
  });
  it('a loss points to where you can fix it', () => {
    const g = played.schedule.find(x => x.result && Math.abs(x.result.homeScore - x.result.awayScore) > 15)!, loser = g.result!.homeScore < g.result!.awayScore ? g.homeTeamId : g.awayTeamId, fix = vi.fn();
    render(<WhyResult result={g.result!} team={played.teams.find(t => t.teamId === loser)!} onFix={fix} />);
    expect(screen.getByRole('heading', { name: 'Why you lost' })).toBeTruthy();
    const b = document.querySelector('.why-result button');
    if (b) { fireEvent.click(b); expect(fix).toHaveBeenCalled(); }
  });
});

describe('goodbyes', () => {
  it('legends and your own long-timers get a night, and one tap hangs the jersey', () => {
    const p = played.teams[0].seasons.find(x => (x.careerHistory?.length ?? 0) >= 1)!, c = p.careerHistory![0], team = played.teams[0];
    const player = { ...p, seasonStats: undefined, careerHistory: Array.from({ length: 14 }, (_, i) => ({ ...c, season: String(2010 + i), teamId: team.teamId, age: 21 + i, stats: { ...c.stats, gamesPlayed: 80, points: 2100, oreb: 90, dreb: 500, ast: 500 } })) };
    const record = { playerId: p.playerId, finalSeason: '2023', finalTeamName: team.name, finalSeasonData: player } as never;
    const f = farewellOf(played, record, team.teamId)!;
    expect(f).toMatchObject({ yours: true, seasons: 14, games: 1120, points: 29400 });
    expect(farewellOf(played, { ...(record as object), preStart: true } as never, team.teamId)).toBeNull();
    expect(farewellOf(played, { ...(record as object), finalSeasonData: p } as never, team.teamId)).toBeNull();
    expect(summerFarewells(played, null, [record])[0]?.yours ?? false).toBe(false);
    const retire = vi.fn(), next = vi.fn();
    render(<FarewellNight league={played} farewell={f} more={0} onRetire={retire} onSelectPlayer={() => {}} onNext={next} />);
    fireEvent.click(screen.getByRole('button', { name: `Retire number ${f.number}` }));
    expect(retire).toHaveBeenCalledWith(f);
    fireEvent.click(screen.getByRole('button', { name: 'Goodbye, and thank you' }));
    expect(next).toHaveBeenCalled();
    cleanup();
    // It shows when a summer's retirements arrive, not when a save is opened.
    const before = { ...played, retiredPlayers: [] } as League, after = { ...played, season: '2030', seasonPhase: 'draft', retiredPlayers: [record], franchiseHistory: [{ season: '2023' }] } as unknown as League, change = vi.fn();
    const view = render(<Farewells league={after} saveId="a" teamId={team.teamId} busy={false} onLeague={change} onSelectPlayer={() => {}} />);
    expect(document.querySelector('.farewell')).toBeNull();
    view.unmount();
    const live = render(<Farewells league={before} saveId="a" teamId={team.teamId} busy={false} onLeague={change} onSelectPlayer={() => {}} />);
    live.rerender(<Farewells league={after} saveId="a" teamId={team.teamId} busy={false} onLeague={change} onSelectPlayer={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /^Retire number/ }));
    expect((change.mock.calls[0][0] as (l: League) => League)(after).teams[0].retiredJerseys).toContainEqual(expect.objectContaining({ number: f.number, playerId: p.playerId }));
  });
});

describe('looks that change', () => {
  it('stay the same for the same age, change over a career, and leave a chosen look alone', () => {
    const ids = league.teams.flatMap(t => t.seasons.map(p => p.playerId));
    expect(ids.every(id => JSON.stringify(agedLook(id, 27, 5)) === JSON.stringify(agedLook(id, 27, 5)))).toBe(true);
    const changed = ids.filter(id => JSON.stringify(agedLook(id, 21, 0)) !== JSON.stringify(agedLook(id, 36, 15))).length;
    expect(changed / ids.length).toBeGreaterThan(0.8);
    const p = league.teams[0].seasons[0];
    expect(lookNow({ ...p, age: 36, appearance: { hairStyle: 'bald' } })?.hairStyle).toBe('bald');
    expect(lookNow({ ...p, careerPlayer: true, age: 36 } as never)).toBeUndefined();
    expect(throughTheYears({ ...p, careerPlayer: true } as never)).toEqual([]);
    const old = { ...p, age: 37, appearance: undefined, careerHistory: Array.from({ length: 16 }, (_, i) => ({ ...(p.careerHistory?.[0] ?? { stats: emptySeasonStatTotals() }), season: String(2014 + i), age: 21 + i })) };
    expect(throughTheYears(old as never).length).toBeGreaterThan(1);
  });
});
