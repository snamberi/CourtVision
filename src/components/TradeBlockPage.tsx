import { isUntouchable, toggleUntouchable } from '../simulation/untouchables';
import { PlayerStatSummary } from './qol/PlayerStatSummary';
import { relicRunOpts } from '../relics/apply';
import { TeamLink } from './TeamLink';
import type { League } from '../simulation/league';
import type { GMLeagueExtras, FutureDraftPick } from '../simulation/gm';
import { canManageTeam, toggleTradeBlock, tradeableFuturePicks, futureAssetValue, togglePickOnBlock, isTradeDeadlinePassed, validateTrade } from '../simulation/gm';
import { seekTradeOffers, type SoughtOffer } from '../simulation/seekOffers';
import { displayOverall } from '../simulation/engine/overall';
import { useState } from 'react';
import { PlayerNameTag } from './PlayerAvatar';
import { completeTrade } from '../simulation/tradeDesk';
import { marketPrice } from '../simulation/pricing';
import { Fold } from './page/Fold';
import { BiddingPanel } from './trade/BiddingPanel';
import './seekTrade.css';

interface Props {
  league: League;
  extras: GMLeagueExtras;
  controlledTeamId: string | null;
  onChange: (league: League, extras: GMLeagueExtras) => void;
  onSelectPlayer: (id: string) => void;
  /** God mode lists players for any team. */
  manageAny?: boolean;
}

function pickLabel(pick: FutureDraftPick): string {
  return `${pick.year} Round ${pick.round}${pick.protection ? ` (${pick.protection.label})` : ''}`;
}

export function TradeBlockPage({ league, extras, controlledTeamId, onChange, onSelectPlayer, manageAny = false }: Props) {
  const manages = (teamId: string) => canManageTeam(controlledTeamId, teamId), clears = (teamId: string) => manageAny || manages(teamId);
  const blockedPlayers = league.teams.flatMap((t) => t.seasons.filter((s) => extras.tradeBlock.includes(s.playerId)).map((s) => ({ season: s, team: t })));
  const picksOnBlock = extras.picksOnBlock ?? [];
  const blockedPicks = (extras.futurePicks ?? [])
    .filter((p) => picksOnBlock.includes(p.id))
    .map((pick) => ({ pick, team: league.teams.find((t) => t.teamId === pick.currentOwnerTeamId) }));

  const deadlinePassed = isTradeDeadlinePassed(league);
  const showValues = extras.tradeSettings.showValues === true;
  const myTeam = league.teams.find(t => t.teamId === controlledTeamId);
  const myBlock = myTeam ? myTeam.seasons.filter(s => extras.tradeBlock.includes(s.playerId)).length + tradeableFuturePicks(extras, myTeam.teamId).filter(p => picksOnBlock.includes(p.id)).length : 0;
  const [offers, setOffers] = useState<SoughtOffer[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const seek = (refresh = false) => {
    if (!myTeam) return;
    const season = league.season ?? '';
    if (refresh) {
      if (!relicRunOpts().secrets.includes('rebuilder') || extras.relicTradeRefresh?.[season] || deadlinePassed) return;
      onChange(league, { ...extras, relicTradeRefresh: { ...extras.relicTradeRefresh, [season]: true } });
    }
    // The Phone Tree (a secret relic): four more teams pick up.
    const found = seekTradeOffers(league, extras, myTeam.teamId, relicRunOpts().phoneTree ? 16 : 12, refresh || !!extras.relicTradeRefresh?.[league.season ?? '']);
    setOffers(found);
    setNote(found.length ? null : 'No team can make a fair offer for this package right now. Try a different mix of players or picks.');
  };
  const accept = (o: SoughtOffer) => {
    const check = validateTrade(league, extras, o.proposal, controlledTeamId);
    if (!check.valid) { setNote(check.reasons[0] ?? 'That deal is no longer possible.'); return; }
    const done = completeTrade(league, extras, o.proposal, controlledTeamId);
    onChange(done.league, done.extras);
    setOffers(null);
    setNote(`Deal done with ${league.teams.find(t => t.teamId === o.proposal.teamBId)?.name ?? o.proposal.teamBId}.`);
  };
  const playerLine = (teamId: string, ids: string[]) => ids.map(id => { const p = league.teams.find(t => t.teamId === teamId)?.seasons.find(s => s.playerId === id); return p ? `${id} (${displayOverall(p)})` : id; });
  const pickLine = (ids: string[] = []) => ids.map(id => { const pk = extras.futurePicks?.find(x => x.id === id); return pk ? pickLabel(pk) : id; });

  return (
    <div>
      {deadlinePassed && <p className="calendar-banner">Trade deadline has passed for this season - listed players and picks can't be traded away until next season.</p>}
      {myTeam && <BiddingPanel league={league} extras={extras} me={myTeam.teamId} onChange={onChange} onSelectPlayer={onSelectPlayer} />}
      {myTeam && <section className="seek-trade" aria-label="Seek trade offers">
        <div className="seek-trade-head">
          <div><b>Seek trade</b><small>Put everything you want to move on the block, then every team answers at once with offers you can accept on the spot.</small></div>
          <button className="primary" disabled={!myBlock || deadlinePassed} onClick={() => seek()}>Seek trade{myBlock ? ` (${myBlock} on the block)` : ''}</button>
        </div>
        {offers && relicRunOpts().secrets.includes('rebuilder') && <button disabled={deadlinePassed || !!extras.relicTradeRefresh?.[league.season ?? '']} onClick={() => seek(true)}>The Rebuilder · refresh proposals (once per season)</button>}
        {!myBlock && <p className="hint-text">Add your players or picks to the block below first.</p>}
        {note && <p className="hint-text" role="status">{note}</p>}
        {offers && offers.length > 0 && <ol className="seek-trade-offers">{offers.map((o, i) => {
          const them = league.teams.find(t => t.teamId === o.proposal.teamBId);
          const get = [...playerLine(o.proposal.teamBId, o.proposal.playersFromB), ...pickLine(o.proposal.picksFromB)];
          return <li key={`${o.proposal.teamBId}-${i}`}>
            <span className="seek-offer-team"><TeamLink name={them?.name ?? o.proposal.teamBId} /></span>
            <span className="seek-offer-get">You get: <b>{get.join(', ')}</b>{them?.seasons.filter(p => o.proposal.playersFromB.includes(p.playerId)).map(p => <PlayerStatSummary key={p.playerId} player={p} />)}</span>
            {showValues && <small>Value to you {Math.round(o.yourValue)}</small>}
            <button className="primary" onClick={() => accept(o)}>Accept</button>
          </li>;
        })}</ol>}
      </section>}

      {blockedPlayers.length === 0 && blockedPicks.length === 0 && <p className="empty-state">Nothing on the trade block yet.</p>}
      {blockedPlayers.length > 0 && (
        <table className="db-table">
          <thead><tr><th>Player</th><th>Team</th>{showValues && <th>Trade Value</th>}<th></th></tr></thead>
          <tbody>
            {blockedPlayers.map(({ season, team }) => (
              <tr key={season.playerId}>
                <td onClick={() => onSelectPlayer(season.playerId)} style={{ cursor: 'pointer' }}><PlayerNameTag season={season} playerId={season.playerId} teamId={season.teamId} jerseyNumber={season.jerseyNumber} size={22} /></td>
                <td><TeamLink name={team.name} /></td>
                {showValues && <td>{Math.round(marketPrice(season, league, extras))}</td>}
                <td>
                  {clears(team.teamId) && (
                    <button onClick={() => onChange(league, toggleTradeBlock(extras, season.playerId))}>Remove</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {blockedPicks.length > 0 && (
        <>
          <h5 className="stats-subheading">Draft Picks on the Block</h5>
          <table className="db-table">
            <thead><tr><th>Pick</th><th>Team</th>{showValues && <th>Value</th>}<th></th></tr></thead>
            <tbody>
              {blockedPicks.map(({ pick, team }) => (
                <tr key={pick.id}>
                  <td>{pickLabel(pick)}</td>
                  <td><TeamLink name={team?.name ?? pick.currentOwnerTeamId} /></td>
                  {showValues && <td>{Math.round(futureAssetValue(league, extras, pick.id, ''))}</td>}
                  <td>
                    {team && clears(team.teamId) && (
                      <button onClick={() => onChange(league, togglePickOnBlock(extras, pick.id))}>Remove</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <Fold title="Add your players" icon="jersey" open note="Tap a player to list them">
      {league.teams.filter((t) => manages(t.teamId)).map((t) => (
        <div key={t.teamId} className="badge-grid">
          {t.seasons.filter((s) => !extras.tradeBlock.includes(s.playerId)).map((s) => (
            <button key={s.playerId} className="fa-card" onClick={() => onChange(league, toggleTradeBlock(extras, s.playerId))}>
              Add <PlayerNameTag season={s} playerId={s.playerId} teamId={s.teamId} jerseyNumber={s.jerseyNumber} size={20} />
            </button>
          ))}
        </div>
      ))}

      </Fold>
      {myTeam && <Fold title="Your untouchables" icon="shield" note={(extras.untouchables ?? []).length ? (extras.untouchables ?? []).filter(id => myTeam.seasons.some(p => p.playerId === id)).join(', ') || 'None yet' : 'Players no team may ask for'}>
        <p className="hint-text">Offers, counters and suggested deals leave these players out. You can still trade one yourself.</p>
        <div className="badge-grid">{myTeam.seasons.map(s => { const on = isUntouchable(extras, s.playerId); return <button key={s.playerId} className="fa-card" aria-pressed={on} onClick={() => onChange(league, toggleUntouchable(extras, s.playerId))}>
          <PlayerNameTag season={s} playerId={s.playerId} teamId={s.teamId} jerseyNumber={s.jerseyNumber} size={20} />{on && <b className="untouchable-tag">Untouchable</b>}</button>; })}</div>
      </Fold>}
      <Fold title="Add your draft picks" icon="ticket" note="Tap a pick to list it">
      {league.teams.filter((t) => manages(t.teamId)).map((t) => {
        const available = tradeableFuturePicks(extras, t.teamId).filter((p) => !picksOnBlock.includes(p.id));
        return (
          <div key={t.teamId} className="badge-grid">
            {available.length === 0 && <p className="hint-text">No draft picks available to list.</p>}
            {available.map((pick) => (
              <button key={pick.id} className="fa-card" onClick={() => onChange(league, togglePickOnBlock(extras, pick.id))}>
                Add {pickLabel(pick)}
              </button>
            ))}
          </div>
        );
      })}
      </Fold>
    </div>
  );
}
