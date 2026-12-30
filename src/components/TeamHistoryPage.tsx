import { wornYears } from '../simulation/jerseys';
import { PageBanner } from './page/PageBanner';
import { Tip } from './page/Tip';
import { displayRating } from '../simulation/engine/overall';
import { PixelIcon } from './PixelIcon';
import { CupBanner, DynastyBanner, TitleBanner } from './Banners';
import { Fold, FoldList } from './page/Fold';
import { PixelJersey, RetireAJersey } from './jerseys/JerseyShelf';
import { isRetired, type woreTheJersey } from '../simulation/jerseys';
import { franchiseHall } from '../simulation/franchiseHall';
import { franchiseTimeline } from '../simulation/timeline';
import { EarnedTrophyRoom } from './presentation/EarnedTrophyRoom';
import { PlayerAvatar } from './PlayerAvatar';
import './franchiseHall.css';
import { TeamLink } from './TeamLink';
import { fx } from './statFormat';
import { dynasties, teamRivals } from '../simulation/rivalry';
import { Fragment, useMemo, useState } from 'react';
import type { League, LeagueTeam, PlayoffFinish, TeamSeasonRosterLine } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import type { PlayerSeason, SeasonStatTotals } from '../simulation/types';
import { resolveTeamIdentity } from '../simulation/teamIdentity';
import { useTeamIdentity } from '../visuals/TeamIdentityContext';
import { TeamLogo } from './TeamLogo';
import { formatSeason, formatSeasonYear } from '../simulation/calendar';
import { seasonAdvancedWithStints, regularSeasonContext } from '../simulation/advancedStats';
import { buildTeamSeasonSummaries } from '../simulation/seasonTransition';
import { primaryPosition } from '../simulation/teamStatus';

interface SeasonLine {
  season: string; wins: number | null; losses: number | null; ortg?: number; drtg?: number; finish: PlayoffFinish | 'In progress' | null;
  playoffRecord?: string; roster: TeamSeasonRosterLine[]; inProgress?: boolean; reconstructed?: boolean;
  /** Real NBA season imported with the league (team record only; rosters live in the NBA History archive). */
  imported?: boolean; teamName?: string;
}

function everyone(league: League, extras?: GMLeagueExtras): PlayerSeason[] {
  const seen = new Set<string>(), out: PlayerSeason[] = [];
  const push = (p?: PlayerSeason) => { if (p && !seen.has(p.playerId)) { seen.add(p.playerId); out.push(p); } };
  league.teams.forEach(t => t.seasons.forEach(push)); extras?.freeAgents.forEach(push); (league.retiredPlayers ?? []).forEach(r => push(r.finalSeasonData));
  return out;
}
function lineFromTotals(p: PlayerSeason, s: SeasonStatTotals, age: number, overall: number, ws = 0, per = 0): TeamSeasonRosterLine {
  const g = Math.max(1, s.gamesPlayed);
  return { playerId: p.playerId, jerseyNumber: p.jerseyNumber, position: primaryPosition(p), age, overall, gp: s.gamesPlayed, min: s.minutes / g, pts: s.points / g, reb: (s.oreb + s.dreb) / g, ast: s.ast / g, stl: s.stl / g, blk: s.blk / g, per, ws };
}

/** Every season this franchise has played: archived summaries, older seasons rebuilt from player careers, and the season in progress. */
function franchiseSeasons(league: League, team: LeagueTeam, extras?: GMLeagueExtras): SeasonLine[] {
  const out: SeasonLine[] = [];
  const players = everyone(league, extras);
  for (const h of league.franchiseHistory ?? []) {
    const s = h.teamSeasons?.find(t => t.teamId === team.teamId);
    if (s) { out.push({ season: h.season, wins: s.wins, losses: s.losses, ortg: s.ortg, drtg: s.drtg, finish: s.playoffFinish, playoffRecord: s.playoffWins + s.playoffLosses ? `${s.playoffWins}–${s.playoffLosses}` : undefined, roster: s.roster, ...(h.imported ? { imported: true, teamName: s.teamName } : {}) }); continue; }
    if (h.imported) continue; // the franchise did not exist yet in that real season
    // Seasons archived before team summaries existed: rebuild the roster from each player's career log.
    // A career line split across teams contributes only the stint played here.
    const roster = players.flatMap(p => (p.careerHistory ?? []).filter(c => c.season === h.season).flatMap(c => c.stints?.length
      ? c.stints.filter(st => st.teamId === team.teamId && st.stats.gamesPlayed > 0).map(st => lineFromTotals(p, st.stats, c.age, c.overall, st.advanced?.ws ?? 0, st.advanced?.per ?? 0))
      : c.teamId === team.teamId && c.stats.gamesPlayed > 0 ? [lineFromTotals(p, c.stats, c.age, c.overall, c.advanced?.ws ?? 0, c.advanced?.per ?? 0)] : [])).sort((a, b) => b.ws - a.ws || b.pts - a.pts);
    out.push({ season: h.season, wins: null, losses: null, finish: h.championTeamId === team.teamId ? 'Champion' : null, roster, reconstructed: true });
  }
  const archived = new Set(out.map(s => s.season));
  if (!archived.has(league.season ?? '')) {
    // Same builder the rollover archives with: everyone who played for this team this season, traded and waived players included.
    const ctx = regularSeasonContext(league), t = ctx.teams.get(team.teamId);
    const { combined, stints } = seasonAdvancedWithStints(league, ctx, extras?.freeAgents ?? []);
    const roster = buildTeamSeasonSummaries(league, ctx, combined, null, extras?.freeAgents ?? [], stints).find(s => s.teamId === team.teamId)?.roster ?? [];
    if (t || roster.length) out.push({ season: league.season ?? '', wins: t?.wins ?? 0, losses: t?.losses ?? 0, ortg: t?.ortg, drtg: t?.drtg, finish: 'In progress', roster, inProgress: true });
  }
  return out;
}

/** A pixel pennant in the team's colors. */
export function TeamHistoryPage({ league, extras, initialTeamId, onSelectPlayer, onOpenSeason, canRetire, onToggleJersey, jerseyPeople, onOpenArchive }: { league: League; extras?: GMLeagueExtras; initialTeamId?: string | null; onSelectPlayer: (id: string) => void;
  /** Opens a season on the timeline. */
  onOpenSeason?: (teamId: string, season: string) => void;
  canRetire?: (teamId: string) => boolean; onToggleJersey?: (teamId: string, number: number, playerId: string, raise: boolean) => void; jerseyPeople?: (teamId: string) => ReturnType<typeof woreTheJersey>;
  onOpenArchive?: () => void }) {
  const [teamId, setTeamId] = useState(initialTeamId && league.teams.some(t => t.teamId === initialTeamId) ? initialTeamId : league.teams[0]?.teamId ?? '');
  const [open, setOpen] = useState<string | null>(null);
  const team = league.teams.find(t => t.teamId === teamId);
  const contextIdentity = useTeamIdentity(teamId);
  const seasons = useMemo(() => team ? franchiseSeasons(league, team, extras) : [], [league, team, extras]);
  const leaders = useMemo(() => {
    if (!team) return [];
    const totals = new Map<string, { pts: number; reb: number; ast: number; gp: number; ws: number; seasons: number }>();
    for (const s of seasons) for (const r of s.roster) {
      const t = totals.get(r.playerId) ?? { pts: 0, reb: 0, ast: 0, gp: 0, ws: 0, seasons: 0 };
      t.pts += r.pts * r.gp; t.reb += r.reb * r.gp; t.ast += r.ast * r.gp; t.gp += r.gp; t.ws += r.ws; t.seasons++; totals.set(r.playerId, t);
    }
    const cats: [string, (t: { pts: number; reb: number; ast: number; gp: number; ws: number; seasons: number }) => number, (v: number) => string][] = [
      ['Points', t => t.pts, v => Math.round(v).toLocaleString()], ['Rebounds', t => t.reb, v => Math.round(v).toLocaleString()], ['Assists', t => t.ast, v => Math.round(v).toLocaleString()],
      ['Games', t => t.gp, v => String(v)], ['Win Shares', t => t.ws, v => v.toFixed(1)], ['Seasons', t => t.seasons, v => String(v)],
    ];
    return cats.map(([label, value, show]) => ({ label, top: [...totals].map(([id, t]) => ({ id, v: value(t) })).sort((a, b) => b.v - a.v).slice(0, 3).map(x => ({ ...x, text: show(x.v) })) }));
  }, [team, seasons]);
  const hall = useMemo(() => franchiseHall(league, extras, teamId, seasons), [league, extras, teamId, seasons]);
  const timeline = useMemo(() => extras ? franchiseTimeline(league, extras, teamId) : [], [league, extras, teamId]);
  if (!team) return <p className="empty-state">No teams yet.</p>;
  const identity = contextIdentity ?? resolveTeamIdentity(team);
  const titles = seasons.filter(s => s.finish === 'Champion');
  const known = seasons.filter(s => s.wins != null && !s.inProgress);
  const wins = known.reduce((n, s) => n + (s.wins ?? 0), 0), losses = known.reduce((n, s) => n + (s.losses ?? 0), 0);
  const playoffs = seasons.filter(s => s.finish && s.finish !== 'Missed Playoffs' && s.finish !== 'Play-In' && s.finish !== 'In progress').length;
  const best = [...known].sort((a, b) => (b.wins! / Math.max(1, b.wins! + b.losses!)) - (a.wins! / Math.max(1, a.wins! + a.losses!)))[0];
  const retired = [...(team.retiredJerseys ?? [])].sort((a, b) => a.number - b.number);
  const cups = (league.franchiseHistory ?? []).filter(r => r.cup?.championTeamId === team.teamId).map(r => r.season);
  const teamDynasties = dynasties(league.franchiseHistory ?? []).filter(d => d.teamId === team.teamId);
  const rivals = teamRivals(league, team.teamId, 6);
  const teamName = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id;
  const mine = !!canRetire?.(team.teamId) && !!onToggleJersey, top = hall.best[0], seasonName = (x: { season: string }) => formatSeason(x.season);
  return <div className="team-history-page hall-page" style={{ ['--hall-team' as string]: identity.primary, ['--hall-trim' as string]: identity.secondary }}>
    <PageBanner slim scene="hall" kicker="Franchise hall" title={team.name} figure={<TeamLogo team={team} size={56} />} note={<>{titles.length} title{titles.length === 1 ? '' : 's'} · {retired.length} retired jersey{retired.length === 1 ? '' : 's'}</>} />
    <label className="team-history-select">Team <select value={teamId} onChange={e => { setTeamId(e.target.value); setOpen(null); }}>{league.teams.map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}</select></label>
    <section className="hall-room" aria-label="The hall">
      <div className="hall-rafters" role="group" aria-label="Banners">
        {teamDynasties.map(d => <DynastyBanner key={d.from} identity={identity} from={formatSeasonYear(d.from)} to={formatSeasonYear(d.to)} titles={d.titles.length} />)}
        {titles.map(s => <button key={s.season} className="banner-button" disabled={!onOpenSeason || s.imported} onClick={() => onOpenSeason?.(team.teamId, s.season)}><TitleBanner identity={identity} year={formatSeasonYear(s.season)} /></button>)}
        {cups.map(season => <CupBanner key={`cup-${season}`} identity={identity} year={formatSeason(season)} />)}
        {titles.length === 0 && <span className="hall-ghost banner">{mine ? 'Your first title banner hangs here' : 'No titles yet'}</span>}
      </div>
      <ul className="hall-jerseys" aria-label="Retired jerseys">
        {retired.map(j => <li key={`${j.number}-${j.playerId}`}><button type="button" onClick={() => onSelectPlayer(j.playerId)} aria-label={`Retired number ${j.number}, ${j.playerId}`}><PixelJersey team={team} teamId={team.teamId} number={j.number} retired size={78} /><b>{j.playerId}</b><small>{wornYears(league, extras?.freeAgents ?? [], team.teamId, j.playerId, j.number)}</small></button></li>)}
        {retired.length === 0 && <li><span className="hall-ghost">No retired jerseys yet</span></li>}
      </ul>
      {top && top.stars.length > 0 && <div className="hall-floor">
        <div className="hall-team">{top.stars.map((p, i) => <button key={p.playerId} type="button" onClick={() => onSelectPlayer(p.playerId)} aria-label={p.playerId} style={{ order: [2, 1, 3, 0, 4][i] }}><PlayerAvatar playerId={p.playerId} primaryColor={identity.primary} secondaryColor={identity.secondary} jerseyNumber={p.number} mode="full" size={i ? 74 : 92} pose={i ? 'stand' : 'raise'} /></button>)}</div>
        <p className="hall-plaque"><b>{seasonName(top)}</b> {top.wins}-{top.losses}{top.finish ? `, ${top.finish === 'Champion' ? 'champions' : top.finish}` : ''}. The best team this franchise has had.</p>
      </div>}
    </section>
    {mine && jerseyPeople && <div className="hall-retire"><RetireAJersey key={team.teamId} people={() => jerseyPeople(team.teamId)} league={league} teamId={team.teamId} onToggle={onToggleJersey!} /></div>}
    {hall.greats.length > 0 && <section className="hall-greats" aria-label="Greatest players"><h3>Greatest players</h3>
      <ol>{hall.greats.map((g, i) => { const up = g.number != null && isRetired(team, g.number, g.player.playerId);
        return <li key={g.player.playerId}><button type="button" className="hall-great" onClick={() => onSelectPlayer(g.player.playerId)}>
          <em>{i + 1}</em>{g.number != null && <PixelJersey team={team} teamId={team.teamId} number={g.number} retired={up} size={54} />}
          <span><b>{g.player.playerId}</b><small>{g.from === g.to ? formatSeason(g.from) : `${formatSeason(g.from)} to ${formatSeason(g.to)}`}</small><small>{Math.round(g.points).toLocaleString('en-US')} points</small></span></button>
          {mine && g.number != null && <button type="button" className="page-side" aria-pressed={up} aria-label={`${up ? 'Take down' : 'Retire'} number ${g.number}, ${g.player.playerId}`} onClick={() => onToggleJersey!(team.teamId, g.number!, g.player.playerId, !up)}>{up ? 'Take down' : `Retire #${g.number}`}</button>}
        </li>; })}</ol>
    </section>}
    {hall.best.length > 0 && <section className="hall-best" aria-label="Best teams"><h3>Best teams</h3>
      <ol>{hall.best.map(t => <li key={t.season} className={t.finish === 'Champion' ? 'champs' : ''}><b>{seasonName(t)}</b><strong>{t.wins}-{t.losses}</strong><span>{t.finish === 'Champion' ? 'Champions' : t.finish ?? ''}</span>{t.stars.length > 0 && <small>{t.stars.slice(0, 3).map(x => x.playerId).join(', ')}</small>}</li>)}</ol>
    </section>}
    {timeline.length > 0 && <EarnedTrophyRoom rafters={false} seasons={timeline} teamId={teamId} identity={identity} onSeason={season => onOpenSeason?.(teamId, season)} />}
    <div className="history-summary">
      <div><small>SEASONS</small><b>{seasons.length}</b></div>
      <div><small>RECORD</small><b>{known.length ? `${wins}–${losses}` : '—'}</b></div>
      <div><small>PLAYOFFS</small><b>{playoffs}</b></div>
      <div><small>TITLES</small><b>{titles.length}</b></div>
      <div><small>BEST SEASON</small><b>{best ? `${best.wins}–${best.losses}` : '—'}</b>{best && <small>{formatSeason(best.season)}</small>}</div>
    </div>
    <FoldList label="More about this franchise">
    <Fold title="Rivalries" icon="versus" note={rivals.length ? `${teamName(rivals[0].a === team.teamId ? rivals[0].b : rivals[0].a)} first` : 'None yet'}><section className="history-rivals">
      {rivals.length === 0 ? <Tip>No rivalries yet. Playoff meetings, close games and trades between teams build them over time.</Tip>
        : <div className="stat-table-scroll"><table className="db-table history-rivals-table"><thead><tr><th className="col-name">Opponent</th><th>Level</th><th>Reg. season</th><th>Close games</th><th>Playoff series</th><th>Last playoff meeting</th><th>Heat</th></tr></thead>
          <tbody>{rivals.map(r => { const us = r.a === team.teamId, opp = us ? r.b : r.a, last = r.eliminations.at(-1);
            return <tr key={opp}><td className="col-name"><TeamLink teamId={opp} name={teamName(opp)} /></td>
              <td className={`rival-level rival-${(r.level ?? 'none').replace(/\s/g, '-').toLowerCase()}`}>{r.level ?? 'Building'}</td>
              <td>{us ? r.winsA : r.winsB}–{us ? r.winsB : r.winsA}</td><td>{r.closeGames}</td>
              <td>{r.series ? `${us ? r.seriesWinsA : r.seriesWinsB}–${us ? r.seriesWinsB : r.seriesWinsA}` : '—'}{r.gameSevens ? <small> · {r.gameSevens} Game 7{r.gameSevens > 1 ? 's' : ''}</small> : null}</td>
              <td>{last ? `${formatSeason(last.season)} · ${last.winner === team.teamId ? 'won' : 'lost'}` : '—'}</td>
              <td><span className="heat-bar" title={r.total.toFixed(1)}><span style={{ width: `${Math.min(100, r.total / 45 * 100)}%` }} /></span></td></tr>; })}</tbody></table></div>}
    </section></Fold>
    <Fold title="Season by season" icon="calendar" note={`${seasons.length} seasons`} open><section>
      {seasons.some(s => s.imported) && <p className="hint-text">Seasons before {formatSeason(String(league.historical?.startYear ?? ''))} are real NBA results (records, ratings, playoff qualification and titles; playoff rounds and rosters are in the NBA History archive). Franchise leaders below count seasons played in this league.</p>}
      {seasons.length === 0 ? <p className="empty-state">No seasons yet.</p> : <div className="stat-table-scroll"><table className="db-table stat-line-table history-table">
        <thead><tr><th>Season</th><th>W</th><th>L</th><th>Win%</th><th>ORtg</th><th>DRtg</th><th>Playoffs</th><th className="col-name">Best player</th><th /></tr></thead>
        <tbody>{[...seasons].reverse().map(s => { const top = s.roster[0]; const isOpen = open === s.season; return <Fragment key={s.season}>
          <tr className={`${s.inProgress ? 'current-season-row' : ''} finish-${(s.finish ?? 'unknown').toLowerCase().replace(/\s/g, '-')}`}>
            <td title={s.imported ? `Real NBA season ${formatSeason(s.season)} (imported)` : undefined}>{formatSeason(s.season)}{s.inProgress && ' *'}{s.imported && s.teamName && s.teamName !== team.name ? <small> {s.teamName}</small> : null}</td><td>{s.wins ?? '—'}</td><td>{s.losses ?? '—'}</td>
            <td>{s.wins != null && s.losses != null && s.wins + s.losses > 0 ? (s.wins / (s.wins + s.losses)).toFixed(3).replace(/^0/, '') : '—'}</td>
            <td>{fx(s.ortg)}</td><td>{fx(s.drtg)}</td>
            <td className="history-finish">{s.finish === 'Champion' ? <><PixelIcon name="trophy" size={12} /> Champion</> : s.finish ?? '—'}{s.playoffRecord && <small> ({s.playoffRecord})</small>}</td>
            <td className="col-name">{top ? <button className="link-button" onClick={() => onSelectPlayer(top.playerId)}>{top.playerId}</button> : '—'}{top && <small> {top.pts.toFixed(1)} PTS{top.ws ? ` · ${top.ws.toFixed(1)} WS` : ''}</small>}</td>
            <td>{s.imported ? (onOpenArchive ? <button onClick={onOpenArchive} title="Real rosters are in the NBA History archive">Archive</button> : null) : <button onClick={() => setOpen(isOpen ? null : s.season)} aria-expanded={isOpen}>{isOpen ? 'Hide roster' : 'Roster'}</button>}</td>
          </tr>
          {isOpen && <tr className="history-roster-row"><td colSpan={9}>
            {s.reconstructed && <p className="hint-text">Rebuilt from player career logs (team record and playoff results were not archived for this season).</p>}
            {s.roster.length === 0 ? <p className="hint-text">No player lines on record.</p> : <table className="db-table stat-line-table"><thead><tr><th>#</th><th className="col-name">Player</th><th>Pos</th><th>Age</th><th>OVR</th><th>GP</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>PER</th><th>WS</th></tr></thead>
              <tbody>{s.roster.map(r => <tr key={r.playerId}><td>{r.jerseyNumber ?? ''}</td><td className="col-name"><button className="link-button" onClick={() => onSelectPlayer(r.playerId)}>{r.playerId}</button></td><td>{r.position}</td><td>{r.age}</td><td>{displayRating(r.overall)}</td><td>{r.gp}</td>
                <td>{r.min.toFixed(1)}</td><td>{r.pts.toFixed(1)}</td><td>{r.reb.toFixed(1)}</td><td>{r.ast.toFixed(1)}</td><td>{r.stl.toFixed(1)}</td><td>{r.blk.toFixed(1)}</td><td>{r.per ? r.per.toFixed(1) : '—'}</td><td>{r.ws ? r.ws.toFixed(1) : '—'}</td></tr>)}</tbody></table>}
          </td></tr>}
        </Fragment>; })}</tbody>
      </table></div>}
    </section></Fold>
    <Fold title="Franchise leaders" icon="podium" note="Points, rebounds, assists and more"><section>
      <div className="franchise-leaders">{leaders.map(l => <div key={l.label} className="leader-card"><small>{l.label.toUpperCase()}</small>
        <ol>{l.top.map(x => <li key={x.id}><button className="link-button" onClick={() => onSelectPlayer(x.id)}>{x.id}</button><b>{x.text}</b></li>)}</ol></div>)}</div>
      <p className="hint-text">Regular-season totals with this franchise.</p>
    </section></Fold>
    </FoldList>
  </div>;
}

