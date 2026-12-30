import type { League } from '../simulation/league';
import { divisionTables, headed, titleField, TIER_NAMES } from '../simulation/tiers';
import { formatSeason } from '../simulation/calendar';
import { TeamLink } from './TeamLink';
import { TeamLogo } from './TeamLogo';
import './divisionTables.css';

/** Standings with promotion and relegation: one table for each division, with who is going up and down. */
export function DivisionTables({ league }: { league: League }) {
  const tables = divisionTables(league), field = titleField(league).size, team = new Map(league.teams.map(t => [t.teamId, t])), last = league.tiers?.log.at(-1);
  const names = (ids: string[]) => ids.map(id => team.get(id)?.name ?? id).join(', ');
  return <div className="division-tables">
    {last && last.up.length > 0 && <p className="division-moves"><b>After {formatSeason(last.season)}</b> Up: {names(last.up)}. Down: {names(last.down)}.</p>}
    {tables.map((rows, i) => <section key={TIER_NAMES[i]}><h3>{TIER_NAMES[i]}</h3>
      <div className="finances-table-wrap"><table className="standings-table"><thead><tr><th>#</th><th>Team</th><th>W</th><th>L</th><th>PCT</th><th>DIFF</th><th>Now</th></tr></thead>
        <tbody>{rows.map((r, place) => { const go = headed(league, r.teamId), title = i === 0 && place < field;
          return <tr key={r.teamId} className={go ? `going-${go}` : title ? 'playoff-seed' : undefined}><td>{place + 1}</td>
            <td><span className="team-name-logo"><TeamLogo team={team.get(r.teamId)!} size={28} /><TeamLink name={team.get(r.teamId)?.name ?? r.teamId} /></span></td>
            <td>{r.wins}</td><td>{r.losses}</td><td>{r.winPct.toFixed(3).replace(/^0/, '')}</td><td>{r.pointDiff >= 0 ? '+' : ''}{r.pointDiff}</td>
            <td>{go === 'up' ? 'Going up' : go === 'down' ? 'Going down' : title ? 'Playoffs' : ''}</td></tr>; })}</tbody></table></div></section>)}
  </div>;
}
