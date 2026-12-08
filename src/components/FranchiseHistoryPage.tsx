import { LeagueStories50 } from './LeagueStories50';
import type { GMLeagueExtras } from '../simulation/gm';
import { TeamLink } from './TeamLink';
import type { League } from '../simulation/league';
import { formatSeasonYear } from '../simulation/calendar';
import { GmCareerTable } from './FrontOfficePanels';
import { FilmRoom } from './FilmRoom';
import { UniverseLeague } from './career/UniverseLeague';

interface Props {
  extras?: GMLeagueExtras; controlledTeamId?: string | null; onChange?: (l: League) => void;
  league: League;
  onWatchFilm?: (gameId: string, possession: number) => void;
  onSelectPlayer: (playerId: string) => void;
}

export function FranchiseHistoryPage({ league, extras, controlledTeamId, onChange, onSelectPlayer, onWatchFilm }: Props) {
  const history = [...(league.franchiseHistory ?? [])].reverse();
  const gm = league.frontOffice?.reviews.length ? league.frontOffice.reviews : null;

  return (
    <div className="franchise-history-page">
      <h2>Franchise History</h2>
      {league.universe?.lastSeason && <details>
        <summary>{league.universe.playerId}’s final playing season</summary>
        <UniverseLeague league={league} lastUniverseSeason={league.universe.lastSeason} earlierSeasons={league.universe.earlierSeasons} playerId={league.universe.playerId} />
      </details>}
      {extras && onChange && <LeagueStories50 league={league} extras={extras} controlledTeamId={controlledTeamId ?? null} onChange={onChange} onSelectPlayer={onSelectPlayer} />}
      <p className="hint-text">One entry is archived every time you advance past a season's playoffs into the draft.</p>
      {history.length === 0 ? (
        <p className="empty-state">No completed seasons yet — play through your first playoffs to start the record book.</p>
      ) : (
        <table className="db-table">
          <thead>
            <tr><th>Season</th><th>Champion</th><th>Finals MVP</th><th>MVP</th><th>DPOY</th><th>ROY</th>{gm && <th>Your front office</th>}</tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.season}>
                <td>{formatSeasonYear(h.season)}</td>
                <td><TeamLink name={h.championTeamName ?? '—'} /></td>
                <td>{h.fmvpPlayerId ? <span className="award-team-player" onClick={() => onSelectPlayer(h.fmvpPlayerId!)}>{h.fmvpPlayerId}</span> : '—'}</td>
                <td>{h.mvpPlayerId ? <span className="award-team-player" onClick={() => onSelectPlayer(h.mvpPlayerId!)}>{h.mvpPlayerId}</span> : '—'}</td>
                <td>{h.dpoyPlayerId ? <span className="award-team-player" onClick={() => onSelectPlayer(h.dpoyPlayerId!)}>{h.dpoyPlayerId}</span> : '—'}</td>
                <td>{h.royPlayerId ? <span className="award-team-player" onClick={() => onSelectPlayer(h.royPlayerId!)}>{h.royPlayerId}</span> : '—'}</td>
                {gm && <td>{(() => { const r = gm.find(x => x.season === h.season); return r ? `${r.teamName} · ${r.wins}–${r.losses} · ${r.finish}` : '—'; })()}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {onWatchFilm && onChange && <FilmRoom league={league} onWatch={onWatchFilm}
        onRemove={id => onChange({ ...league, filmRoom: league.filmRoom?.filter(film => film.id !== id) })} />}
      {league.frontOffice && <section className="franchise-gm-career">
        <h3>Your GM career</h3>
        <GmCareerTable league={league} />
      </section>}
    </div>
  );
}
