import { useMemo } from 'react';
import type { League } from '../../simulation/league';
import { roundName } from '../../simulation/bigGames';
import type { PlayoffBracket, PlayoffSeries } from '../../simulation/playoffs';
import type { GameResult, PlayerStatLine } from '../../simulation/boxscore';
import { gameScore } from '../../simulation/playerOfGame';
import { resolveTeamIdentity } from '../../simulation/teamIdentity';
import { PlayerAvatar } from '../PlayerAvatar';
import { PixelTrophy } from '../PixelTrophy';
import { TeamLogo } from '../TeamLogo';
import { TeamLink } from '../TeamLink';
import './gameNights.css';
import './seriesStage.css';

const winnerOf = (g: GameResult) => g.homeScore > g.awayScore ? g.homeTeamId : g.awayTeamId;

/** A side's best player of the series so far, or his team's best scorer of the season before it starts. */
function starOf(league: League, series: PlayoffSeries, teamId: string): { id: string; number?: number; line: string } | null {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team) return null;
  const sums = new Map<string, { score: number; pts: number; reb: number; ast: number; games: number }>();
  for (const g of series.games) for (const l of Object.values((g.homeTeamId === teamId ? g.homeBox : g.awayBox).players) as PlayerStatLine[]) {
    if (l.minutes <= 0) continue;
    const s = sums.get(l.playerId) ?? { score: 0, pts: 0, reb: 0, ast: 0, games: 0 };
    s.score += gameScore(l); s.pts += l.points; s.reb += l.oreb + l.dreb; s.ast += l.ast; s.games++;
    sums.set(l.playerId, s);
  }
  const best = [...sums].sort((a, b) => b[1].score - a[1].score)[0];
  if (best) { const [id, s] = best; return { id, number: team.seasons.find(p => p.playerId === id)?.jerseyNumber, line: `${(s.pts / s.games).toFixed(1)} PTS · ${(s.reb / s.games).toFixed(1)} REB · ${(s.ast / s.games).toFixed(1)} AST` }; }
  const p = [...team.seasons].sort((a, b) => (b.seasonStats?.points ?? 0) - (a.seasonStats?.points ?? 0))[0], st = p?.seasonStats;
  return p ? { id: p.playerId, number: p.jerseyNumber, line: st?.gamesPlayed ? `${(st.points / st.gamesPlayed).toFixed(1)} PTS a game` : '' } : null;
}

interface Props {
  league: League; bracket: PlayoffBracket; series: PlayoffSeries; teamId: string;
  onPlay?: () => void; onWatchLive?: () => void; onOpenGame: (g: GameResult) => void; onSelectPlayer?: (id: string) => void;
}

/** Your series, filling in win by win. The last game of a tied one gets the whole building. */
export function SeriesStage({ league, bracket, series, teamId, onPlay, onWatchLive, onOpenGame }: Props) {
  const us = teamId, them = series.teamAId === teamId ? series.teamBId : series.teamAId;
  const mine = league.teams.find(t => t.teamId === us), other = league.teams.find(t => t.teamId === them);
  const ourWins = series.teamAId === us ? series.teamAWins : series.teamBWins, theirWins = series.teamAId === us ? series.teamBWins : series.teamAWins;
  const need = series.gamesToWin, total = need * 2 - 1, played = series.games.length;
  const finals = series.round === bracket.rounds.length - 1, decider = !series.winnerTeamId && need > 1 && ourWins === need - 1 && theirWins === need - 1;
  const stars = useMemo(() => [us, them].map(id => id ? starOf(league, series, id) : null), [league, series, us, them]);
  if (!mine || !other) return null;
  const a = resolveTeamIdentity(mine), b = resolveTeamIdentity(other), gameWord = decider && need === 4 ? 'Game 7' : `Game ${played + 1}`;
  const state = series.winnerTeamId === us ? finals ? `${mine.name} are the champions.` : `Series won, ${ourWins}-${theirWins}.` : series.winnerTeamId ? `Your season ends here, ${theirWins}-${ourWins}.`
    : decider ? 'Win or go home.' : played === 0 ? `First to ${need}.` : ourWins === theirWins ? `All square at ${ourWins}.`
      : ourWins === need - 1 ? `One win from ${finals ? 'the title' : 'the next round'}.` : theirWins === need - 1 ? 'Lose this one and the season is over.' : ourWins > theirWins ? `You lead ${ourWins}-${theirWins}.` : `They lead ${theirWins}-${ourWins}.`;
  return <section className={`series-stage${decider ? ' decider' : ''}${finals ? ' finals' : ''}${series.winnerTeamId && series.winnerTeamId !== us ? ' out' : ''}`} aria-label="Your series" style={{ ['--us' as string]: a.primary, ['--them' as string]: b.primary }}>
    <p className="ss-round">{finals && <PixelTrophy award="champion" size={22} />}{roundName(bracket, series.round)}</p>
    {decider && <h3 className="ss-seven">{gameWord}</h3>}
    <div className="ss-teams">
      {[{ t: mine, star: stars[0], wins: ourWins }, { t: other, star: stars[1], wins: theirWins }].map(({ t, star, wins }, i) => <div key={t.teamId} className={i ? 'ss-side them' : 'ss-side us'}>
        <TeamLogo team={t} size={52} />
        <div><b><TeamLink teamId={t.teamId} name={t.name} /></b><strong>{wins}</strong></div>
        {star && <div className="ss-star"><PlayerAvatar playerId={star.id} teamId={t.teamId} jerseyNumber={star.number} mode="full" size={decider ? 104 : 72} pose={decider ? 'raise' : 'stand'} /><span><b>{star.id}</b><small>{star.line}</small></span></div>}
      </div>)}
    </div>
    <ol className="ss-games">{Array.from({ length: total }, (_, i) => {
      const g = series.games[i], won = g && winnerOf(g) === us, w = g && (won ? mine : other);
      return <li key={i} className={`${g ? won ? 'won' : 'lost' : series.winnerTeamId ? 'unused' : i === played ? 'next' : ''}${i === total - 1 && total === 7 ? ' seven' : ''}`}>
        {g ? <button type="button" onClick={() => onOpenGame(g)} aria-label={`Game ${i + 1}: ${won ? 'won' : 'lost'} ${Math.max(g.homeScore, g.awayScore)}-${Math.min(g.homeScore, g.awayScore)}. Watch it.`}><small>Game {i + 1}</small><TeamLogo team={w!} size={26} /><b>{Math.max(g.homeScore, g.awayScore)}-{Math.min(g.homeScore, g.awayScore)}</b></button>
          : <span><small>Game {i + 1}</small></span>}
      </li>;
    })}</ol>
    <p className="ss-state">{state}</p>
    {!series.winnerTeamId && (onPlay || onWatchLive) && <div className="ss-actions">
      {onPlay && <button type="button" className="page-main" onClick={onPlay}>{decider ? `Tip off ${gameWord}` : `Play ${gameWord}`}</button>}
      {onWatchLive && <button type="button" className="page-side" onClick={onWatchLive}>Watch it live</button>}
    </div>}
  </section>;
}
