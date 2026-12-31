import type { League } from '../../simulation/league';
import { canSendDown, G_GAMES, gLeagueOf, isSentDown, MAX_DOWN, perGame, prospectsOf, sendDown } from '../../simulation/gLeague';
import { setCalledUp, setTwoWay, twoWayBlocker, twoWayEligible, twoWayRoom, TWO_WAY_SLOTS } from '../../simulation/twoWay';
import { displayOverall } from '../../simulation/engine/overall';
import { resolveTeamIdentity } from '../../simulation/teamIdentity';
import { PlayerAvatar } from '../PlayerAvatar';
import { TeamLogo } from '../TeamLogo';
import { Fold, FoldList } from '../page/Fold';
import { Tip } from '../page/Tip';
import '../annals/annals.css';
import './gleague.css';

/** Your G League team: who of yours plays there, how they do, and the calls up and down. */
export function GLeaguePage({ league, teamId, onChange, onSelectPlayer }: { league: League; teamId: string; onChange: (l: League) => void; onSelectPlayer: (id: string) => void }) {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team) return null;
  const kit = resolveTeamIdentity(team), season = gLeagueOf(league, teamId), here = prospectsOf(league, team), games = season?.games ?? [], wins = games.filter(g => g[1] > g[2]).length;
  const lines = Object.entries(season?.lines ?? {}).filter(([id]) => !here.some(p => p.playerId === id)).sort((a, b) => b[1][2] - a[1][2]);
  const young = team.seasons.filter(p => canSendDown(p) && !isSentDown(league, teamId, p.playerId)).sort((a, b) => a.age - b.age || displayOverall(a) - displayOverall(b)).slice(0, 8);
  const eligible = team.seasons.filter(p => !p.twoWay && twoWayEligible(p) && !isSentDown(league, teamId, p.playerId)).slice(0, 6), slots = twoWayRoom(team), onTwoWay = team.seasons.filter(p => p.twoWay).length, full = team.seasons.filter(p => isSentDown(league, teamId, p.playerId)).length >= MAX_DOWN;
  const foe = (id: string) => { const t = league.teams.find(x => x.teamId === id); return t ? resolveTeamIdentity(t).abbreviation : id; };
  const cell = (label: string, value: string) => <span><b>{value}</b><small>{label}</small></span>;
  const stats = (line: number[]) => { const s = perGame(line); return <div className="gl-stats">{cell('games', String(s.gp))}{cell('min', s.min.toFixed(0))}{cell('points', s.pts.toFixed(1))}{cell('boards', s.reb.toFixed(1))}{cell('assists', s.ast.toFixed(1))}{cell('shooting', `${Math.round(s.fg * 100)}%`)}</div>; };
  const word = (line: number[]) => { const { form, gp } = perGame(line); return gp < 4 ? 'Settling in' : form >= 17 ? 'Too good for this level' : form >= 12 ? 'Playing very well' : form >= 8 ? 'Holding up' : 'Having a hard time'; };
  return <div className="annals-page gleague-page">
    <header className="gl-head" style={{ ['--gl-team' as string]: kit.primary }}><TeamLogo team={team} size={52} /><div><h3>{team.name} G League team</h3>
      <p>{games.length ? `${wins}-${games.length - wins}, ${season!.n} of ${G_GAMES} games gone` : 'Its games are played alongside yours, all season.'}</p></div></header>
    {games.length > 0 && <ol className="gl-results" aria-label="Last games">{games.slice(-10).map((g, i) => <li key={games.length - 10 + i} className={g[1] > g[2] ? 'won' : 'lost'}><b>{g[1] > g[2] ? 'W' : 'L'} {g[1]}-{g[2]}</b><small>{foe(g[0])}</small></li>)}</ol>}
    <section aria-label="Your players there"><h3>Your players there</h3>
      {here.length === 0 ? <p className="empty-state">Nobody yet. Sign a player to a two-way contract or send a young one down, and he plays real games there.</p>
        : <ol className="gl-men">{here.map(p => { const line = season?.lines[p.playerId], hurt = (league.injuries?.[p.playerId]?.gamesRemaining ?? 0) > 0; return <li key={p.playerId}>
          <button type="button" className="gl-man" onClick={() => onSelectPlayer(p.playerId)}><PlayerAvatar playerId={p.playerId} teamId={teamId} jerseyNumber={p.jerseyNumber} age={p.age} size={62} /><span><b>{p.playerId}</b><small>{displayOverall(p)} overall, {p.age} years old{p.twoWay ? ', two-way' : ''}</small><small>{hurt ? 'Injured' : line ? word(line) : 'Waiting for the next game'}</small></span></button>
          {line && stats(line)}
          <div className="gl-acts"><button type="button" className="page-main" onClick={() => onChange(p.twoWay ? setCalledUp(league, teamId, p.playerId, true) : sendDown(league, teamId, p.playerId, false))}>Call up</button>
            {p.twoWay && <button type="button" className="page-side" onClick={() => onChange(setTwoWay(league, teamId, p.playerId, false))}>Standard contract</button>}</div></li>; })}</ol>}
      {season?.high && <p>Best night: {season.high[0]} with {season.high[1]} points against {foe(season.games[season.high[2]]?.[0] ?? '')}.</p>}</section>
    <FoldList label="Moves">
      {young.length > 0 && <Fold title="Send a young player down" icon="development" note={full ? `${MAX_DOWN} are down already` : 'In their first three seasons, up to 24 years old'} open={here.length === 0}><div className="gl-picks">{young.map(p => <button key={p.playerId} type="button" disabled={full} onClick={() => onChange(sendDown(league, teamId, p.playerId, true))}>{p.playerId} <small>{displayOverall(p)}, age {p.age}</small></button>)}</div></Fold>}
      <Fold title="Two-way contracts" icon="team" note={slots > 0 ? `${slots} open slot${slots === 1 ? '' : 's'}` : onTwoWay > TWO_WAY_SLOTS ? `${onTwoWay} players for ${TWO_WAY_SLOTS} slots` : 'Both slots are used'}><p>Up to {TWO_WAY_SLOTS} players of 25 or younger, outside your 15. They can't play in the playoffs.{onTwoWay > TWO_WAY_SLOTS ? ` You have ${onTwoWay}: give ${onTwoWay - TWO_WAY_SLOTS} a standard contract.` : ''}</p>
        <div className="gl-picks">{team.seasons.filter(p => p.twoWay && p.calledUp).map(p => <button key={p.playerId} type="button" onClick={() => onChange(setCalledUp(league, teamId, p.playerId, false))}>Send {p.playerId} back down</button>)}
          {slots > 0 && eligible.map(p => <button key={p.playerId} type="button" disabled={!!twoWayBlocker(team, p)} onClick={() => onChange(setTwoWay(league, teamId, p.playerId, true))}>{p.playerId} <small>to two-way</small></button>)}</div></Fold>
      {lines.length > 0 && <Fold title="Played there earlier this season" icon="chart">{lines.map(([id, l]) => <div key={id} className="gl-past"><button type="button" className="link-button" onClick={() => onSelectPlayer(id)}>{id}</button>{stats(l)}</div>)}</Fold>}
    </FoldList>
    <Tip>They play for your G League team while they are down, not for you. More minutes and better games there mean more growth next summer, up to three rating points. Everyone comes back up when a new season starts.</Tip>
  </div>;
}
