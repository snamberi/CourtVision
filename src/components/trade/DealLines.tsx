import type { League } from '../../simulation/league';
import { futureAssetLabel, type GMLeagueExtras, type TradeProposal } from '../../simulation/gm';
import { displayOverall } from '../../simulation/engine/overall';
import { primaryPosition } from '../../simulation/teamStatus';
import { shortMoney } from '../../lib/humanize';
import { PlayerNameTag } from '../PlayerAvatar';

/** One side of a deal, one line per piece. */
function Side({ title, league, extras, teamId, players, picks, onSelectPlayer }: { title: string; league: League; extras: GMLeagueExtras; teamId: string; players: string[]; picks: string[]; onSelectPlayer?: (id: string) => void }) {
  const roster = league.teams.find(t => t.teamId === teamId)?.seasons ?? [];
  return <div className="deal-side"><b>{title}</b><ul>
    {players.map(id => { const p = roster.find(s => s.playerId === id); if (!p) return <li key={id}>{id}</li>;
      const tag = <PlayerNameTag season={p} playerId={id} teamId={p.teamId} jerseyNumber={p.jerseyNumber} size={22} />;
      return <li key={id}>{onSelectPlayer ? <button type="button" className="link-button" onClick={() => onSelectPlayer(id)}>{tag}</button> : tag}<small>{primaryPosition(p)} · {displayOverall(p)} · {p.age} yrs · {shortMoney(extras.contracts[id]?.annualSalary ?? 0)}</small></li>; })}
    {picks.map(id => <li key={id}><span className="deal-pick">{futureAssetLabel(extras, id)}</span></li>)}
    {!players.length && !picks.length && <li><small>Nothing</small></li>}
  </ul></div>;
}
/** A whole deal from your side: what comes in, what goes out. */
export function DealLines({ league, extras, proposal, me, onSelectPlayer, incoming = false }: { /** Only what comes in, when the other side is plain already. */ incoming?: boolean; league: League; extras: GMLeagueExtras; proposal: TradeProposal; me: string; onSelectPlayer?: (id: string) => void }) {
  const mineIsA = proposal.teamAId === me, them = mineIsA ? proposal.teamBId : proposal.teamAId, shared = { league, extras, onSelectPlayer };
  return <div className={`deal-lines${incoming ? ' one' : ''}`}>
    <Side title="You get" teamId={them} players={mineIsA ? proposal.playersFromB : proposal.playersFromA} picks={(mineIsA ? proposal.picksFromB : proposal.picksFromA) ?? []} {...shared} />
    {!incoming && <Side title="You send" teamId={me} players={mineIsA ? proposal.playersFromA : proposal.playersFromB} picks={(mineIsA ? proposal.picksFromA : proposal.picksFromB) ?? []} {...shared} />}
  </div>;
}
