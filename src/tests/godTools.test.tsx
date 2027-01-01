// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { computeStandings, simulateNextGame, type League } from '../simulation/league';
import { autoGeneratePlayoffBracket, simulateNextPlayoffGame } from '../simulation/playoffs';
import { ensureFrontOffice, isOfficialLeague } from '../simulation/frontOffice';
import { editBoxScore, editedResult, editsForScore, followedMove, followNow, godModeOn, healPlayers, injurePlayer, setFollow, setNextResult, takeTeam, teamOfPlayer } from '../simulation/godTools';
import { forcedWinner } from '../simulation/forcedGame';
import { readAwardWinners } from '../simulation/awardStudio';
import { GodPanel, GodPlayerActions, GodTeamActions, BoxScoreEditor } from '../components/GodTools';

afterEach(cleanup);
const made = generateFullLeague(91, 6, 13, 12, '2025', { priorSeasons: false });
const mine = made.league.teams[0].teamId, other = made.league.teams[1].teamId;
const plain = ensureFrontOffice(made.league, mine);
const god: League = { ...plain, settings: { ...plain.settings, sandboxMode: true } };
const sum = (box: { players: Record<string, { points: number }> }) => Object.values(box.players).reduce((n, l) => n + l.points, 0);
function playMine(league: League) {
  const game = league.schedule.find(g => !g.played && (g.homeTeamId === mine || g.awayTeamId === mine))!;
  let next = league;
  while (!next.schedule.find(g => g.id === game.id)!.played) next = simulateNextGame(next);
  return { league: next, game: next.schedule.find(g => g.id === game.id)! };
}

describe('god mode off', () => {
  it('leaves a league that counts exactly as it was', () => {
    expect(godModeOn(plain)).toBe(false);
    expect(takeTeam(plain, other)).toBe(plain);
    expect(setFollow(plain, plain.teams[1].seasons[0].playerId)).toBe(plain);
    expect(setNextResult(plain, mine, 'win')).toBe(plain);
    expect(injurePlayer(plain, plain.teams[0].seasons[0].playerId, 7)).toBe(plain);
    expect(healPlayers(plain, plain.teams[0].seasons.map(p => p.playerId))).toBe(plain);
    expect(() => editBoxScore(plain, made.extras, plain.schedule[0].id, {})).toThrow(/god mode/);
    expect(forcedWinner({ ...plain, god: { next: { [mine]: 'win' } } }, mine, other)).toBeNull();
    const online = { ...god, online: {} as never };
    expect(godModeOn(online)).toBe(false);
  });
});

describe('whose GM you are', () => {
  it('takes any team, marks the league for good, and keeps the league playable', () => {
    const taken = takeTeam(god, other);
    expect(taken.frontOffice!.teamId).toBe(other);
    expect(isOfficialLeague({ ...taken, settings: { ...taken.settings, sandboxMode: false } })).toBe(false);
    expect(playMine(taken).game.played).toBe(true);
  });
  it('follows a player: his new team is yours, and free agency keeps you where you are', () => {
    const star = god.teams[0].seasons[0], league = setFollow(god, star.playerId);
    expect(followedMove(league, mine)).toBeNull();
    const moved: League = { ...league, teams: league.teams.map(t => t.teamId === mine ? { ...t, seasons: t.seasons.filter(p => p !== star) } : t.teamId === other ? { ...t, seasons: [...t.seasons, { ...star, teamId: other }] } : t) };
    expect(followedMove(moved, mine)).toBe(other);
    const now = followNow(moved, mine);
    expect(now.teamId).toBe(other);
    expect(now.league.frontOffice!.teamId).toBe(other);
    expect(followedMove(now.league, now.teamId)).toBeNull();
    const free: League = { ...league, teams: league.teams.map(t => t.teamId === mine ? { ...t, seasons: t.seasons.filter(p => p !== star) } : t) };
    expect(followNow(free, mine).teamId).toBe(mine);
    expect(setFollow(league, null).god).toBeUndefined();
  });
});

describe('the next game', () => {
  it('ends the way you say, home or away, then plays fair again', () => {
    let league = god;
    for (const want of ['loss', 'win', 'loss', 'win'] as const) {
      const { league: after, game } = playMine(setNextResult(league, mine, want));
      const home = game.homeTeamId === mine, r = game.result!;
      expect((home ? r.homeScore > r.awayScore : r.awayScore > r.homeScore) ? 'win' : 'loss').toBe(want);
      expect(r.homeScore).toBe(r.homeBox.points);
      expect(after.god).toBeUndefined();
      league = after;
    }
  });
  it('works for the weakest team against the strongest, and in the playoffs', () => {
    const weak: League = { ...god, teams: god.teams.map(t => t.teamId !== mine ? t : { ...t, seasons: t.seasons.map(p => ({ ...p, attributes: { ...p.attributes, offense: Object.fromEntries(Object.entries(p.attributes.offense).map(([k, v]) => [k, Math.max(25, v - 30)])) as unknown as typeof p.attributes.offense } })) }) };
    const r = playMine(setNextResult(weak, mine, 'win')).game;
    expect((r.homeTeamId === mine) === (r.result!.homeScore > r.result!.awayScore)).toBe(true);
    const done: League = { ...god, schedule: god.schedule.map((g, i) => ({ ...g, played: true, result: { homeTeamId: g.homeTeamId, awayTeamId: g.awayTeamId, homeScore: 100 + i % 7, awayScore: 99, homeBox: { teamId: g.homeTeamId, players: {}, points: 0 }, awayBox: { teamId: g.awayTeamId, players: {}, points: 0 }, possessionLog: [] } as never })) };
    const bracket = autoGeneratePlayoffBracket(done, 3);
    const last = (b: typeof bracket) => b.rounds[0].flatMap(x => x.games).at(0)!;
    const fair = last(simulateNextPlayoffGame(bracket, done).bracket), loser = fair.homeScore > fair.awayScore ? fair.awayTeamId : fair.homeTeamId;
    const out = simulateNextPlayoffGame(bracket, setNextResult(done, loser, 'win')), again = last(out.bracket);
    expect(again.homeScore > again.awayScore ? again.homeTeamId : again.awayTeamId).toBe(loser);
    expect(out.league.god).toBeUndefined();
  }, 20000);
});

describe('injuries', () => {
  it('hurts for exactly the games asked, sits the player, and heals back to full minutes', () => {
    const star = god.teams[0].seasons[0], hurt = injurePlayer(god, star.playerId, 2);
    expect(hurt.injuries![star.playerId]).toMatchObject({ gamesRemaining: 2, totalGames: 2, teamId: mine });
    const first = playMine(hurt);
    const box = first.game.homeTeamId === mine ? first.game.result!.homeBox : first.game.result!.awayBox;
    expect(box.players[star.playerId]?.minutes ?? 0).toBe(0);
    const healed = healPlayers(first.league, [star.playerId]);
    expect(healed.injuries![star.playerId]).toBeUndefined();
    const next = playMine(healed), again = next.game.homeTeamId === mine ? next.game.result!.homeBox : next.game.result!.awayBox;
    expect(again.players[star.playerId].minutes).toBeGreaterThan(10);
  });
});

describe('box scores', () => {
  const { league, game } = playMine(god);
  const r = game.result!, top = Object.values(r.homeBox.players).sort((a, b) => b.points - a.points)[0];
  it('keeps shots, points and the score adding up for any number typed', () => {
    for (const points of [0, 1, 2, 3, 7, 40, 81, 100]) {
      const after = editedResult(r, { [top.playerId]: { points } }), line = after.homeBox.players[top.playerId];
      expect(line.points).toBe(points);
      expect(2 * (line.fgm - line.tpm) + 3 * line.tpm + line.ftm).toBe(points);
      expect(line.fga).toBeGreaterThanOrEqual(line.fgm); expect(line.tpa).toBeGreaterThanOrEqual(line.tpm); expect(line.fta).toBeGreaterThanOrEqual(line.ftm);
      expect(line.rimMakes + line.midrangeMakes + line.tpm).toBe(line.fgm);
      expect(after.homeScore).toBe(sum(after.homeBox));
    }
    const shots = editedResult(r, { [top.playerId]: { fgm: 5, fga: 3, tpm: 9 } }).homeBox.players[top.playerId];
    expect(shots.fga).toBeGreaterThanOrEqual(shots.fgm); expect(shots.tpm).toBeLessThanOrEqual(shots.fgm);
  });
  it('sets any final score, and refuses a level one', () => {
    for (const [home, away] of [[150, 80], [61, 60], [99, 131]]) {
      const after = editedResult(r, editsForScore(r, home, away));
      expect([after.homeScore, after.awayScore]).toEqual([home, away]);
    }
    expect(() => editBoxScore(league, made.extras, game.id, editsForScore(r, 100, 100))).toThrow(/level/);
  });
  it('moves the season stats, the standings, highs, coaches and the record book with it', () => {
    const homeWon = r.homeScore > r.awayScore, before = computeStandings(league);
    const flip = homeWon ? editsForScore(r, 90, 120) : editsForScore(r, 120, 90);
    const done = editBoxScore(league, made.extras, game.id, { ...flip, [top.playerId]: { ...flip[top.playerId], ast: 25, minutes: 40 } }).league;
    const row = (l: League, id: string) => (homeWon ? 1 : -1) * computeStandings(l).find(t => t.teamId === id)!.wins;
    expect(row(done, r.homeTeamId)).toBe((homeWon ? 1 : -1) * before.find(t => t.teamId === r.homeTeamId)!.wins - 1);
    const p = teamOfPlayer(done, top.playerId)!.seasons.find(s => s.playerId === top.playerId)!, line = done.schedule.find(g => g.id === game.id)!.result!.homeBox.players[top.playerId];
    expect(p.seasonStats!.ast).toBe(25);
    expect(p.seasonStats!.points).toBe(line.points);
    expect(p.seasonMilestones!.gameHighAssists).toBe(25);
    const huge = editBoxScore(league, made.extras, game.id, { [top.playerId]: { points: 103 } }).league;
    expect(Object.values(huge.recordBook!.game).flat().some(e => e.playerId === top.playerId && e.value === 103)).toBe(true);
    const back = editBoxScore(huge, made.extras, game.id, { [top.playerId]: { points: top.points } }).league;
    expect(Object.values(back.recordBook!.game).flat().some(e => e.value === 103)).toBe(false);
  });
  it('keeps next to nothing in the save, and nothing once it is used up', () => {
    const marked = setNextResult(setFollow(league, top.playerId), mine, 'win');
    expect(JSON.stringify(marked).length - JSON.stringify(league).length).toBeLessThan(160);
    expect(setNextResult(setFollow(marked, null), mine, null).god).toBeUndefined();
  });
});

describe('the buttons', () => {
  const { league, game } = playMine(god);
  it('shows nothing in a league that counts', () => {
    const { container } = render(<><GodTeamActions league={plain} teamId={other} controlledTeamId={mine} onLeague={vi.fn()} onTakeTeam={vi.fn()} onToast={vi.fn()} />
      <GodPlayerActions league={plain} playerId={plain.teams[1].seasons[0].playerId} onLeague={vi.fn()} onToast={vi.fn()} /></>);
    expect(container.textContent).toBe('');
  });
  it('offers another team, decides its next game and heals it', () => {
    const take = vi.fn(), change = vi.fn(), hurt = injurePlayer(god, god.teams[1].seasons[0].playerId, 7);
    render(<GodTeamActions league={hurt} teamId={other} controlledTeamId={mine} onLeague={change} onTakeTeam={take} onToast={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Take control of this team' }));
    expect(take).toHaveBeenCalledWith(other);
    fireEvent.click(screen.getByRole('radio', { name: 'Lose it' }));
    expect(change.mock.lastCall![0].god.next[other]).toBe('loss');
    fireEvent.click(screen.getByRole('button', { name: /^Heal/ }));
    expect(change.mock.lastCall![0].injuries).toEqual({});
  });
  it('follows and injures from a player page', () => {
    const change = vi.fn(), id = god.teams[1].seasons[0].playerId;
    render(<GodPlayerActions league={god} playerId={id} onLeague={change} onToast={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /^Follow/ }));
    expect(change.mock.lastCall![0].god.follow).toBe(id);
    fireEvent.change(screen.getByLabelText(/Injured for/), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Injure' }));
    expect(change.mock.lastCall![0].injuries[id].gamesRemaining).toBe(20);
  });
  it('gives an award to another player from the god mode page', () => {
    const change = vi.fn(), toast = vi.fn(), id = god.teams[2].seasons[3].playerId;
    render(<GodPanel league={league} extras={made.extras} controlledTeamId={mine} onChange={change} onTakeTeam={vi.fn()} onOpenGame={vi.fn()} onOpenPlayer={vi.fn()} onToast={toast} />);
    expect([...document.querySelectorAll('.page-row-art')].every(i => i.getAttribute('src'))).toBe(true);
    const fold = screen.getByText('Change an award winner').closest('details') ?? document.body;
    const box = within(fold as HTMLElement);
    fireEvent.change(box.getByLabelText(/New winner/), { target: { value: id } });
    fireEvent.click(box.getByRole('button', { name: 'Give it' }));
    const next: League = change.mock.lastCall![0];
    expect(next.awardStudio!.history[league.season!].mvp.map(w => w.playerId)).toEqual([id]);
    expect(readAwardWinners('mvp', undefined, undefined)).toEqual([]);
  });
  it('edits a box score and saves it', () => {
    const save = vi.fn(), r = game.result!, line = Object.values(r.awayBox.players)[0];
    render(<BoxScoreEditor league={league} extras={made.extras} gameId={game.id} result={r} onSave={save} onToast={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Edit box score/ }));
    fireEvent.click(screen.getAllByRole('radio')[0]);
    fireEvent.change(screen.getByLabelText(`${line.playerId}, assists`), { target: { value: '19' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save this box score' }));
    expect(save.mock.lastCall![0].schedule.find((g: { id: string }) => g.id === game.id).result.awayBox.players[line.playerId].ast).toBe(19);
  });
});
