import { useMemo } from 'react';
import type { League } from '../simulation/league';
import type { PlayerSeason } from '../simulation/types';
import { formatSeasonYear } from '../simulation/calendar';
import { CURRENT_HISTORICAL_ATTRIBUTES, recordsTendencies, ratingSourceLabel, ratingSourceTag } from '../history/datasetInfo';
import { realDevelopmentStatus } from '../history/realDevelopment';
import { calibrateOverall, displayRating } from '../simulation/engine/overall';
import { awardIdFromLabel } from '../simulation/awardStudio';

/** Provenance of a real player's rating and attributes, plus his Real Player Development status. */
export function RealPlayerFacts({ player, league }: { player: PlayerSeason; league?: League }) {
  const real = player.real;
  if (!real) return null;
  const r = real.rating;
  const source = r.kind === 'interpolated' ? 'interpolated' : r.source;
  return (
    <div className="real-player-facts">
      <table className="db-table">
        <tbody>
          <tr>
            <td>Rating source</td>
            <td>
              {formatSeasonYear(r.startYear)} reference Overall {displayRating(calibrateOverall(r.ovr))} · {ratingSourceLabel(source)}
              <span className="origin-tag est">{ratingSourceTag(source)}</span>
            </td>
          </tr>
          <tr>
            <td>Attributes</td>
            <td>{real.attributeSeason != null
              ? `Base skills use ${real.attributeSeason} stats. Small samples and skills the archive didn’t track use estimates.`
              : source === 'draft-slot' ? 'CourtVision estimates skills and potential from draft position and listed measurements.'
              : real.attributeModel ? 'CourtVision uses position-based estimates when season stats are unavailable.'
              : 'CourtVision estimates skills from shooting, playmaking, rebounding and defensive statistics.'} <span className="origin-tag est">Estimated</span></td>
          </tr>
          {real.attributeModel === CURRENT_HISTORICAL_ATTRIBUTES && <tr>
            <td>Athleticism and defense</td>
            <td>Speed, jumping and strength are estimated from size, age and the plays that need them. Defense follows that season’s defensive stats and All-Defense votes.</td>
          </tr>}
          {recordsTendencies(real.attributeModel) && <tr>
            <td>Tendencies</td>
            <td>Shot mix and usage draw on available season totals. Shot locations, drives and play types are estimated.</td>
          </tr>}
          <tr><td>Real player id</td><td>{real.id} · {real.dataset}</td></tr>
        </tbody>
      </table>
      {league && <p className="hint-text">{realDevelopmentStatus(player, league)}</p>}
    </div>
  );
}

/** Awards split by origin: real NBA honours from before the league's start, and awards won in this simulation. */
export function AwardsByOrigin({ player, league, awardsHistory }: { player: PlayerSeason; league?: League; awardsHistory: { season: string; label: string; key?: string }[] }) {
  const start = league?.historical?.startYear;
  const imported = useMemo(() => new Set((league?.franchiseHistory ?? []).filter(rec => rec.imported).map(rec => rec.season)), [league?.franchiseHistory]);
  const edited = (season: string, id?: string) => !!id && Object.hasOwn(league?.awardStudio?.history[season] ?? {}, id);
  const real = group((player.historicalAwards ?? []).filter(a => !edited(a.season, awardIdFromLabel(a.label))).map(a => ({ season: a.season, label: league?.awardStudio?.definitions.find(d => d.id === awardIdFromLabel(a.label))?.name ?? a.label, detail: a.detail })));
  const simulated = group(awardsHistory.filter(a => !imported.has(a.season) || edited(a.season, a.key)));
  return (
    <div className="awards-by-origin">
      <h5>Real NBA{start != null ? ` · before ${formatSeasonYear(start)}` : ''} <span className="origin-tag real">Imported</span></h5>
      {real.length ? (
        <div className="badge-grid">
          {real.map(g => <span key={g.label} className="badge-chip" tabIndex={0} title={g.items.map(i => `${formatSeasonYear(i.season)}${i.detail ? ` (${i.detail})` : ''}`).join(', ')}>{g.label}{g.items.length > 1 ? ` ×${g.items.length}` : ''}</span>)}
        </div>
      ) : <p className="hint-text">No real NBA honours before this league's start.</p>}
      <h5>In this league <span className="origin-tag sim">League history</span></h5>
      {simulated.length ? (
        <div className="badge-grid">
          {simulated.map(g => <span key={g.label} className="badge-chip" tabIndex={0} title={g.items.map(i => formatSeasonYear(i.season)).join(', ')}>{g.label}{g.items.length > 1 ? ` ×${g.items.length}` : ''}</span>)}
        </div>
      ) : <p className="hint-text">None yet. Awards won in this league are archived after each season's playoffs.</p>}
      {real.some(g => g.label === 'NBA Champion') && <p className="hint-text">Real titles are credited to players whose last regular-season team won the championship (player playoff rosters are not in the data).</p>}
    </div>
  );
}

function group(items: { season: string; label: string; detail?: string }[]) {
  const map = new Map<string, { season: string; detail?: string }[]>();
  for (const i of items) { const list = map.get(i.label) ?? []; list.push({ season: i.season, detail: i.detail }); map.set(i.label, list); }
  return [...map.entries()].map(([label, list]) => ({ label, items: list.sort((a, b) => a.season.localeCompare(b.season)) }));
}
