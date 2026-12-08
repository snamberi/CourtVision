import type { League } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import { calculateOverall } from '../simulation/engine/overall';
import { CapPlanner } from './CapPlanner';
import { shortMoney } from '../lib/humanize';
import { playerAfterDraft, stories50, tradeTree50 } from '../simulation/leagueStories50';

const NEEDS = { rim: 'Rim protection', shooting: 'Shooting', passing: 'Playmaking', rebounding: 'Rebounding' } as const;

export function DynastyDesk({ league, extras, teamId, onExtras, onGo }: {
  league: League; extras: GMLeagueExtras; teamId: string; onExtras: (next: GMLeagueExtras) => void; onGo: (tab: string) => void;
}) {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team) return null;
  const contracts = Object.values(extras.contracts).filter(deal => deal.teamId === teamId);
  const expiring = contracts.filter(deal => deal.yearsRemaining <= 1 || deal.yearsRemaining === 2 && (deal.teamOption || deal.playerOption));
  const targets = [...extras.freeAgents].sort((a, b) => calculateOverall(b) - calculateOverall(a)).slice(0, 4);
  const need = extras.draftScoutNeeds?.[teamId];
  const budget = extras.draftMoveBudget?.[teamId] ?? 0;
  return <details className="franchise-disclosure">
    <summary>Dynasty Desk · Offseason planner</summary>
    <p>Review the roster and assign scouting priorities before the draft.</p>
    <div className="coach-row">
      <label>Roster priority <select value={need?.need ?? ''} onChange={e => {
        const priority = e.target.value as keyof typeof NEEDS | '';
        const next = { ...extras.draftScoutNeeds };
        if (priority) next[teamId] = { need: priority, fromPick: need?.fromPick ?? 1 };
        else delete next[teamId];
        onExtras({ ...extras, draftScoutNeeds: next });
      }}>
        <option value="">Best available</option>{Object.entries(NEEDS).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select></label>
      <label>Max picks to trade up <select value={budget} onChange={e => onExtras({ ...extras, draftMoveBudget: { ...extras.draftMoveBudget, [teamId]: +e.target.value } })}>
        <option value={0}>Any validated offer</option>{[1, 2, 3].map(n => <option key={n}>{n}</option>)}
      </select></label>
    </div>
    <h4>Expirings and options</h4>
    {expiring.length ? <ul>{expiring.map(c => <li key={c.playerId}>{c.playerId} · {shortMoney(c.annualSalary)} · {c.teamOption ? 'Team option' : c.playerOption ? 'Player option' : 'Final year'}</li>)}</ul>
      : <p className="hint-text">No contracts expire before the next offseason.</p>}
    <button onClick={() => onGo('extensions')}>Review extensions</button>
    <button onClick={() => onGo('resignWaive')}>Review re-signings</button>
    <h4>Free-agent targets</h4>
    {targets.length ? <ul>{targets.map(p => <li key={p.playerId}>{p.playerId} · {Math.round(calculateOverall(p))} OVR</li>)}</ul> : <p>Free-agent pool is empty.</p>}
    <button onClick={() => onGo('freeAgency')}>Open Free Agency</button>
    <CapPlanner contracts={contracts} cap={extras.capSettings} />
  </details>;
}

export function TradeOutcomeReview({ league, extras, teamId }: { league: League; extras: GMLeagueExtras; teamId: string }) {
  const trades = stories50(league).trades.filter(t => t.teamA === teamId || t.teamB === teamId).slice(-8).reverse();
  const team = league.teams.find(t => t.teamId === teamId);
  return <section aria-label="Trade outcomes">
    <h3>Trade outcomes</h3>
    {trades.length ? <ul>{trades.map(trade => {
      const other = trade.teamA === teamId ? trade.teamB : trade.teamA;
      return <li key={trade.id}><strong>{trade.season}</strong> · {league.teams.find(t => t.teamId === other)?.name ?? other}
        <ul>{tradeTree50(league, trade, teamId).map(node => {
          const id = node.drafted?.playerId ?? node.asset.id;
          const player = team?.seasons.find(p => p.playerId === id);
          const contract = extras.contracts[id];
          const path = node.drafted && playerAfterDraft(league, node.drafted, extras);
          return <li key={node.asset.id}>{node.asset.label}{node.drafted && ` became ${node.drafted.playerId}`}{player && ` · Rotation ${player.seasonStats?.gamesPlayed ? (player.seasonStats.minutes / player.seasonStats.gamesPlayed).toFixed(1) : '0'} MPG`}
            {contract?.teamId === teamId && ` · ${shortMoney(contract.annualSalary)} this season`}{path && path.awards.length > 0 && ` · ${path.awards.length} awards since the draft`}</li>;
        })}
        {tradeTree50(league, trade, other).filter(node => node.drafted).map(node =>
          <li key={node.asset.id}>The other team used {node.asset.label} to draft {node.drafted!.playerId}.</li>)}</ul>
      </li>;
    })}</ul> : <p>No trade receipts for this team.</p>}
  </section>;
}
