import { useMemo, useState } from 'react';
import type { League } from '../../simulation/league';
import { isTradeDeadlinePassed, validateTrade, type GMLeagueExtras } from '../../simulation/gm';
import { BIDDING_DAYS, bidProposal, biddingStars, biddingWar, callOffBidding, openBidding } from '../../simulation/biddingWar';
import { completeTrade } from '../../simulation/tradeDesk';
import { displayOverall } from '../../simulation/engine/overall';
import { Fold } from '../page/Fold';
import { PlayerNameTag } from '../PlayerAvatar';
import { TeamLogo } from '../TeamLogo';
import { DealLines } from './DealLines';

/** Open the bidding on a star of yours, then watch the offers climb. */
export function BiddingPanel({ league, extras, me, onChange, onSelectPlayer }: { league: League; extras: GMLeagueExtras; me: string; onChange: (league: League, extras: GMLeagueExtras) => void; onSelectPlayer: (id: string) => void }) {
  const [note, setNote] = useState<string | null>(null), current = biddingWar(league, extras, me), stars = useMemo(() => biddingStars(league, me), [league, me]);
  const say = note && <p className="trade-say" role="status">{note}</p>;
  if (!current) {
    if (!stars.length && !note) return null;
    return <Fold title="Bidding war" icon="ticket" open={!!note} note="Open the bidding on a star and let teams raise for four game days">{say}
      <ul className="bid-stars">{stars.slice(0, 6).map(p => <li key={p.playerId}><PlayerNameTag season={p} playerId={p.playerId} teamId={p.teamId} jerseyNumber={p.jerseyNumber} size={24} /><small>{displayOverall(p)} OVR</small>
        <button type="button" className="page-side" disabled={isTradeDeadlinePassed(league)} aria-label={`Open the bidding for ${p.playerId}`} onClick={() => { const opened = openBidding(league, extras, me, p.playerId); setNote(opened.reason ?? null); if (!opened.reason) onChange(league, opened.extras); }}>Open the bidding</button></li>)}</ul></Fold>;
  }
  const { war, player, open, daysLeft } = current, top = Math.max(1, ...war.bids.map(b => b.value));
  return <section className="bid-war" aria-label={`Bidding for ${war.playerId}`}>
    <header><PlayerNameTag season={player} playerId={war.playerId} teamId={player.teamId} jerseyNumber={player.jerseyNumber} size={34} />
      <div><strong>{open ? `Bidding, day ${war.day + 1} of ${BIDDING_DAYS + 1}` : 'The bidding is over'}</strong><small>{open ? `${daysLeft} more game day${daysLeft === 1 ? '' : 's'} for teams to raise.` : `The offers stand for ${daysLeft} more game day${daysLeft === 1 ? '' : 's'}.`}</small></div>
      <button type="button" className="page-side" onClick={() => { onChange(league, callOffBidding(extras)); setNote(null); }}>Call it off</button></header>{say}
    <ol>{war.bids.map((b, i) => { const team = league.teams.find(t => t.teamId === b.teamId), proposal = bidProposal(me, war.playerId, b);
      return <li key={b.teamId} className={b.out ? 'out' : ''}><div className="bid-head">{team && <TeamLogo team={team} size={28} />}<b>{team?.name}</b>{i === 0 && <em className="find-tag open">Best offer</em>}{b.raised && <em className="find-tag raised">Raised</em>}{b.out && <em className="find-tag off">Out</em>}
        <span className="bid-bar" role="img" aria-label={`${Math.round(b.value / top * 100)}% of the best offer`}><i style={{ width: `${b.value / top * 100}%` }} /></span></div>
        <DealLines league={league} extras={extras} proposal={proposal} me={me} incoming onSelectPlayer={onSelectPlayer} />
        <button type="button" className={i === 0 ? 'page-main' : 'page-side'} onClick={() => { const check = validateTrade(league, extras, proposal, me); if (!check.valid) { setNote(check.reasons[0]); return; } const done = completeTrade(league, extras, proposal, me); onChange(done.league, done.extras); setNote(`Sold: ${war.playerId} goes to ${team?.name}.`); }}>Take this offer</button></li>; })}</ol>
  </section>;
}
