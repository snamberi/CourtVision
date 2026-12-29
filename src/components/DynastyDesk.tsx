import { Tip } from './page/Tip';
import { formatSeasonYear } from '../simulation/calendar';
import type { League } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import { displayOverall } from '../simulation/engine/overall';
import { CapPlanner, CapRoomChart } from './CapPlanner';
import { Fold } from './page/Fold';
import { shortMoney } from '../lib/humanize';
import { playerAfterDraft, stories50, tradeTree50 } from '../simulation/leagueStories50';
import { gradeTrade, TRADE_GRADE_LABEL, tradeRecord } from '../simulation/tradeGrade';

const NEEDS = { rim: 'Rim protection', shooting: 'Shooting', passing: 'Playmaking', rebounding: 'Rebounding' } as const;

export function DynastyDesk({ league, extras, teamId, onExtras, onGo }: {
  league: League; extras: GMLeagueExtras; teamId: string; onExtras: (next: GMLeagueExtras) => void; onGo: (tab: string) => void;
}) {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team) return null;
  const contracts = Object.values(extras.contracts).filter(deal => deal.teamId === teamId);
  const expiring = contracts.filter(deal => deal.yearsRemaining <= 1 || deal.yearsRemaining === 2 && (deal.teamOption || deal.playerOption));
  const targets = [...extras.freeAgents].sort((a, b) => displayOverall(b) - displayOverall(a)).slice(0, 4);
  const need = extras.draftScoutNeeds?.[teamId];
  const budget = extras.draftMoveBudget?.[teamId] ?? 0;
  return <Fold title="Dynasty Desk" icon="calendar" note={`Offseason planner · ${expiring.length} contract${expiring.length === 1 ? '' : 's'} up soon`}>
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
    {targets.length ? <ul>{targets.map(p => <li key={p.playerId}>{p.playerId} · {Math.round(displayOverall(p))} OVR</li>)}</ul> : <p>Free-agent pool is empty.</p>}
    <button onClick={() => onGo('freeAgency')}>Open Free Agency</button>
    <CapPlanner contracts={contracts} cap={extras.capSettings} />
    <CapRoomChart contracts={contracts} cap={extras.capSettings} />
  </Fold>;
}

export function TradeOutcomeReview({ league, extras, teamId }: { league: League; extras: GMLeagueExtras; teamId: string }) {
  const all = stories50(league).trades.filter(t => t.teamA === teamId || t.teamB === teamId);
  const trades = all.slice(-8).reverse();
  const record = all.length ? tradeRecord(league, extras, all, teamId) : null;
  return <section aria-label="Trade outcomes">
    <h3>Trade outcomes</h3>
    {record && <p className="trade-record" aria-label="Trade record"><strong>Your trade record</strong> · {record.won} won · {record.lost} lost · {record.even} even
      {record.early ? ` · ${record.early} too early to call` : ''}{all.length > trades.length ? ` · ${all.length} trades, latest 8 below` : ''}</p>}
    <Tip>Each grade compares what both teams got: the players' Overall now plus awards won since the trade. Picks count once they become players.</Tip>
    {trades.length ? <ul>{trades.map(trade => {
      const other = trade.teamA === teamId ? trade.teamB : trade.teamA;
      const grade = gradeTrade(league, extras, trade, teamId);
      return <li key={trade.id}><strong>{formatSeasonYear(trade.season)}</strong> · {league.teams.find(t => t.teamId === other)?.name ?? other}
        {' · '}<span className={`trade-grade trade-grade-${grade.grade}`} title="Players' Overall now plus awards since the trade, following picks to the players drafted">
          {TRADE_GRADE_LABEL[grade.grade]} · {grade.yours}–{grade.theirs}{grade.pendingPicks ? ` · ${grade.pendingPicks} pick${grade.pendingPicks === 1 ? '' : 's'} still to use` : ''}</span>
        {[teamId, other].map(owner => <section key={owner}><h4>{league.teams.find(t => t.teamId === owner)?.name ?? owner}</h4>
          <ul>{tradeTree50(league, trade, owner).map(node => {
          const id = node.drafted?.playerId ?? node.asset.id;
          const player = league.teams.find(team => team.teamId === owner)?.seasons.find(p => p.playerId === id);
          const contract = extras.contracts[id];
          const path = node.drafted && playerAfterDraft(league, node.drafted, extras);
          return <li key={node.asset.id}>{node.asset.label}{node.drafted && ` became ${node.drafted.playerId}`}{player && ` · Rotation ${player.seasonStats?.gamesPlayed ? (player.seasonStats.minutes / player.seasonStats.gamesPlayed).toFixed(1) : '0'} MPG`}
            {contract?.teamId === owner && ` · ${shortMoney(contract.annualSalary)} this season`}{path && path.awards.length > 0 && ` · ${path.awards.length} awards since the draft`}</li>;
          })}</ul>
          <ul>{(league.franchiseHistory ?? []).filter(row => !row.imported && (row.season ?? '') >= trade.season).slice(-4).flatMap(row => row.teamSeasons?.filter(team => team.teamId === owner).map(team =>
            <li key={row.season}>{formatSeasonYear(row.season)} · {team.wins}–{team.losses} · {team.playoffFinish}</li>) ?? [])}</ul>
        </section>)}
      </li>;
    })}</ul> : <p>No trade receipts for this team.</p>}
  </section>;
}
