import { useMemo, useState } from 'react';
import type { League } from '../../simulation/league';
import { isTradeDeadlinePassed, type GMLeagueExtras, type TradeProposal } from '../../simulation/gm';
import { findTradesFor } from '../../simulation/findTrade';
import { gmProfile } from '../../simulation/gmTalks';
import { aiAccepts } from '../../simulation/tradeTalks';
import { completeTrade } from '../../simulation/tradeDesk';
import { displayOverall } from '../../simulation/engine/overall';
import { primaryPosition } from '../../simulation/teamStatus';
import { teamDirection } from '../../simulation/tradeValue';
import { shortMoney } from '../../lib/humanize';
import { PlayerNameTag } from '../PlayerAvatar';
import { TeamLink } from '../TeamLink';
import { DealLines } from './DealLines';
import { PriceWhy } from './PriceWhy';

const POSITIONS = ['All', 'PG', 'SG', 'SF', 'PF', 'C'] as const;
/** Pick a player you want; his team says what it would take. */
export function FindTrade({ league, extras, me, target, onTarget, onChange, onBuild, onSelectPlayer }: {
  league: League; extras: GMLeagueExtras; me: string; target: string | null; onTarget: (id: string | null) => void;
  onChange: (league: League, extras: GMLeagueExtras) => void; onBuild: (proposal: TradeProposal) => void; onSelectPlayer?: (id: string) => void;
}) {
  const [search, setSearch] = useState(''), [position, setPosition] = useState<(typeof POSITIONS)[number]>('All'), [show, setShow] = useState(12), [note, setNote] = useState<string | null>(null);
  const status = useMemo(() => {
    const map = new Map<string, 'off' | 'open'>();
    for (const t of league.teams) if (t.teamId !== me) {
      for (const id of gmProfile(league, extras, t.teamId).offLimits) map.set(id, 'off');
      for (const p of t.seasons) if (p.morale?.tradeRequest || extras.tradeBlock.includes(p.playerId) || (teamDirection(league, t.teamId) === 'rebuilding' && p.age >= 29)) map.set(p.playerId, 'open');
    }
    return map;
  }, [league, extras, me]);
  const players = useMemo(() => league.teams.filter(t => t.teamId !== me).flatMap(t => t.seasons.map(p => ({ p, team: t.name }))).sort((a, b) => displayOverall(b.p) - displayOverall(a.p)), [league, me]);
  const wanted = search.trim().toLowerCase();
  const list = players.filter(({ p, team }) => (position === 'All' || primaryPosition(p) === position) && (!wanted || p.playerId.toLowerCase().includes(wanted) || team.toLowerCase().includes(wanted)));
  const chosen = target ? players.find(x => x.p.playerId === target) : undefined;
  const result = useMemo(() => target ? findTradesFor(league, extras, me, target) : null, [league, extras, me, target]);
  const take = (proposal: TradeProposal) => {
    if (!aiAccepts(league, extras, proposal, me)) { setNote('That deal is no longer possible.'); return; }
    const done = completeTrade(league, extras, proposal, me);
    onChange(done.league, done.extras); setNote(`${proposal.playersFromB[0]} is yours.`); onTarget(null);
  };
  return <div className="find-trade">
    {note && <p className="trade-say" role="status">{note}</p>}
    {result && target && <section className="find-result" aria-label={`Trades for ${target}`}>
      <header>{chosen ? <><PlayerNameTag season={chosen.p} playerId={target} teamId={chosen.p.teamId} jerseyNumber={chosen.p.jerseyNumber} size={34} /><small>{primaryPosition(chosen.p)} · {displayOverall(chosen.p)} OVR · <TeamLink name={chosen.team} /></small></> : <b>{target}</b>}
        <button type="button" className="page-side" onClick={() => onTarget(null)}>Pick someone else</button></header>
      <p className="trade-say">{result.line}</p>
      {chosen && <PriceWhy player={chosen.p} league={league} extras={extras} />}
      {result.closest != null && <><span className="talk-trust" role="img" aria-label={`Your best package covers ${Math.round(result.closest * 100)}% of the price`}><i style={{ width: `${result.closest * 100}%` }} /></span><small className="hint-text">Your best package covers {Math.round(result.closest * 100)}% of the price.</small></>}
      <ol className="find-deals">{result.trades.map(t => <li key={JSON.stringify(t.proposal)}>
        <strong>{t.label}{t.cheapest && <em className="find-tag open">Costs you the least</em>}</strong><DealLines league={league} extras={extras} proposal={t.proposal} me={me} onSelectPlayer={onSelectPlayer} />
        <div className="find-actions"><button type="button" className="page-main" onClick={() => take(t.proposal)}>Make this trade</button><button type="button" className="page-side" onClick={() => onBuild(t.proposal)}>Haggle over it</button></div>
      </li>)}</ol>
    </section>}
    <div className="find-controls"><input type="search" aria-label="Search players or teams" placeholder="Search players or teams" value={search} onChange={e => setSearch(e.target.value)} />
      <div className="find-positions" role="group" aria-label="Position">{POSITIONS.map(p => <button key={p} type="button" aria-pressed={position === p} onClick={() => setPosition(p)}>{p}</button>)}</div></div>
    <ul className="find-list" aria-label="Players you could ask for">{list.slice(0, show).map(({ p, team }) => <li key={p.playerId}>
      <button type="button" disabled={isTradeDeadlinePassed(league)} aria-label={`What would ${p.playerId} cost?`} aria-current={target === p.playerId || undefined} onClick={() => { setNote(null); onTarget(p.playerId); }}>
        <span className="find-row"><PlayerNameTag season={p} playerId={p.playerId} teamId={p.teamId} jerseyNumber={p.jerseyNumber} size={26} />
          {status.get(p.playerId) && <em className={`find-tag ${status.get(p.playerId)}`}>{status.get(p.playerId) === 'off' ? 'Off limits' : 'Available'}</em>}
          {(league.injuries?.[p.playerId]?.gamesRemaining ?? 0) > 0 && <em className="find-tag off">Injured</em>}
          <b>{displayOverall(p)}</b></span>
        <small>{primaryPosition(p)} · {p.age} yrs · {shortMoney(extras.contracts[p.playerId]?.annualSalary ?? 0)} · {team}</small>
        </button></li>)}</ul>
    {!list.length && <p className="empty-state">Nobody by that name on another team.</p>}
    {list.length > show && <button type="button" className="page-side" onClick={() => setShow(n => n + 24)}>Show more</button>}
  </div>;
}
