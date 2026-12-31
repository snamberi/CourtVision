import { TIER_NAMES, tableFor, tierOf } from '../simulation/tiers';
import { useMemo } from 'react';
import { computeConferenceStandings, hasConferenceStructure, type League, type LeagueTeam } from '../simulation/league';
import { seasonMoment } from '../simulation/seasonMoment';
import { ordinal } from '../lib/humanize';
import { currentRun, heatOf } from '../simulation/gameNights';
import { PixelIcon } from './PixelIcon';
import { TeamLogo } from './TeamLogo';
import './nights/gameNights.css';

/** Your record this season and where it puts you, such as "7th in the West". */
export function useStanding(league: League, team: LeagueTeam | undefined) {
  return useMemo(() => {
    if (!team) return null;
    const conferences = hasConferenceStructure(league), split = conferences ? computeConferenceStandings(league) : null;
    const table = split ? split[team.conferenceId === 'west' ? 'west' : 'east'] : tableFor(league, team.teamId);
    const at = table.findIndex(r => r.teamId === team.teamId);
    if (at < 0) return null;
    const { wins, losses } = table[at];
    return { wins, losses, place: wins + losses ? `${ordinal(at + 1)}${split ? ` in the ${team.conferenceId === 'west' ? 'West' : 'East'}` : league.tiers ? ` in the ${TIER_NAMES[tierOf(team) - 1]}` : ''}` : '' };
  }, [league, team]);
}

/** In the header on every Franchise page: your team, its record this season and where it stands, then the season, the
 * stage of the year and the date. It is the one place that says what year it is. */
export function FranchiseContext({ league, team, saveName }: { league: League; team: LeagueTeam | undefined; saveName: string }) {
  const now = seasonMoment(league);
  const row = useStanding(league, team);
  const run = useMemo(() => team ? currentRun(league, team.teamId) : 0, [league, team]), heat = heatOf(run);
  return <div className="franchise-context">
    {team && <TeamLogo team={team} size={34} />}
    <div>
      <p className="fc-team"><b>{team?.name ?? saveName}</b>{row && <strong aria-label={`${row.wins} wins, ${row.losses} losses this season`}>{row.wins}-{row.losses}</strong>}{heat > 0 && <em className={`fc-heat h${heat}`} title={`${run} wins in a row`} aria-label={`${run} wins in a row`}><PixelIcon name="flame" size={14} />{run}</em>}{row?.place && <span>{row.place}</span>}</p>
      <p className="fc-when"><b>{now.season}</b><span>{now.stage}</span>{now.date && <time dateTime={league.calendarDate}>{now.date.replace(/, \d{4}$/, '')}<span className="fc-year">{now.date.match(/, \d{4}$/)?.[0]}</span></time>}</p>
    </div>
  </div>;
}
