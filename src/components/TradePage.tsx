import { CashPick } from './trade/CashPick';
import { usePhone } from '../phone/screen';
import { PhoneTrade } from '../phone/PhoneTrade';
import { cashOf, isCash } from '../simulation/tradeMoney';
import { Tip } from './page/Tip';
import { TeamLink, TeamText } from './TeamLink';
import { shortMoney } from '../lib/humanize';
import { useScreenRecall } from '../navigation/screenRecall';
import { useState } from 'react';
import type { League, LeagueTeam } from '../simulation/league';
import type { GMLeagueExtras, FutureDraftPick, TradeProposal } from '../simulation/gm';
import {
  validateTrade, validateTradeAssets, evaluateTradeSides, tradeTolerance, canManageTeam, isTradeDeadlinePassed,
  tradeableFuturePicks, futureAssetValue, canProtectPick, futureAssetLabel, setPickProtection, swappablePicks, SWAP, teamPayroll, PICK_PROTECTION_OPTIONS,
} from '../simulation/gm';
import { computeTeamOverallAverage, primaryPosition } from '../simulation/teamStatus';
import { displayOverall, displayRating } from '../simulation/engine/overall';
import type { PlayerSeason } from '../simulation/types';
import { tradeVerdict, TradePlayerCompareTable, ImprovementMeter } from './gmShared';
import { PlayerNameTag } from './PlayerAvatar';
import { TradeScale } from './trade/TradeScale';
import { counterOffer, aiAccepts, talksClosed, talkState, patienceOf, type Counter } from '../simulation/tradeTalks';
import { askForMore, completeTrade, declineTalks, rejectedProposal } from '../simulation/tradeDesk';
import { marketPrice } from '../simulation/pricing';
import { PriceWhy } from './trade/PriceWhy';
import { toleranceFor } from '../simulation/gmTalks';
import { GmCard } from './trade/GmCard';
import { CapPlanner } from './CapPlanner';
import { rivalOf, rivalRefuses } from '../simulation/gmRivals';

interface Props {
  sandboxMode?: boolean;
  recallKey?: string;
  onSelectPlayer?: (id: string) => void;
  league: League;
  extras: GMLeagueExtras;
  controlledTeamId: string | null;
  onChange: (league: League, extras: GMLeagueExtras) => void;
  onToast?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  /** Online leagues: an offer to a team a friend runs goes to that friend instead of the AI. */
  onOnlineOffer?: (proposal: TradeProposal) => Promise<string>;
  /** A deal to start from (Find me a trade), or just whom to call (a rumor). */
  start?: TradeProposal;
  partner?: string;
  /** On a phone, the way to a trade between three or four teams. */
  onMoreTeams?: () => void;
}

function pickLabel(pick: FutureDraftPick): string {
  return `${pick.year} Round ${pick.round}${pick.protection ? ` (${pick.protection.label})` : ''}${pick.rolledFrom ? ` · rolled over from ${pick.rolledFrom}` : ''}`;
}

export function TradePage({ league, extras, controlledTeamId, onChange, onToast, onOnlineOffer, recallKey, onSelectPlayer, sandboxMode = false, start, partner, onMoreTeams }: Props) {
  const phone = usePhone();
  const deadlinePassed = isTradeDeadlinePassed(league);
  const showValues = extras.tradeSettings.showValues === true, price = showValues ? (p: PlayerSeason) => marketPrice(p, league, extras) : undefined;
  const tradingBlocked = deadlinePassed;
  const recall = useScreenRecall<{ teamAId: string; teamBId: string; fromA: string[]; fromB: string[]; picksFromA: string[]; picksFromB: string[] }>(recallKey);
  const [selectedAId, setTeamAId] = useState(start?.teamAId ?? recall.previous?.teamAId ?? controlledTeamId ?? league.teams[0].teamId);
  const teamAId = sandboxMode ? selectedAId : controlledTeamId ?? ''; 
  const [teamBId, setTeamBId] = useState(start?.teamBId ?? partner ?? recall.previous?.teamBId ?? league.teams.find((t) => t.teamId !== teamAId)?.teamId ?? league.teams[0].teamId);
  const [fromA, setFromA] = useState(start?.playersFromA ?? recall.previous?.fromA ?? []);
  const [fromB, setFromB] = useState(start?.playersFromB ?? recall.previous?.fromB ?? []);
  const [picksFromA, setPicksFromA] = useState(start?.picksFromA ?? recall.previous?.picksFromA ?? []);
  const [picksFromB, setPicksFromB] = useState(start?.picksFromB ?? recall.previous?.picksFromB ?? []);
  const [message, setMessage] = useState<string | null>(null);
  const [counter, setCounter] = useState<Counter | null>(null);
  const [pinned, setPinned] = useState<{ names: string[]; rows: ReturnType<typeof packageRows> } | null>(null);
  const [review, setReview] = useState(false);
  const [suggestion, setSuggestion] = useState<{ forPackage: string; label: string; reasons: string[] } | null>(null);

  const teamA = league.teams.find((t) => t.teamId === teamAId)!;
  const teamB = league.teams.find((t) => t.teamId === teamBId)!;
  if (!teamA || !teamB) return <p className="empty-state">Control a team to propose trades, or enable Sandbox Mode to manage any team.</p>;
  const canManageA = sandboxMode || canManageTeam(controlledTeamId, teamAId);
  const teamAPicks = tradeableFuturePicks(extras, teamAId);
  const teamBPicks = tradeableFuturePicks(extras, teamBId);

  const toggle = (list: string[], setList: (v: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  // Each front office values the deal from its own situation (contender / middle / rebuilding).
  const sides = evaluateTradeSides(league, extras, { teamAId, teamBId, playersFromA: fromA, playersFromB: fromB, picksFromA, picksFromB });
  const directionLabel = (d: string) => d === 'contender' ? 'Contender' : d === 'rebuilding' ? 'Rebuilding' : 'Middle';
  const salaryA = fromA.reduce((s, id) => s + (extras.contracts[id]?.annualSalary ?? 0), 0);
  const salaryB = fromB.reduce((s, id) => s + (extras.contracts[id]?.annualSalary ?? 0), 0);

  const projectedRoster = (team: LeagueTeam, outgoingIds: string[], incoming: typeof team.seasons): LeagueTeam => ({
    ...team,
    seasons: [...team.seasons.filter((s) => !outgoingIds.includes(s.playerId)), ...incoming],
  });
  const incomingForA = teamB.seasons.filter(s => fromB.includes(s.playerId));
  const incomingForB = teamA.seasons.filter(s => fromA.includes(s.playerId));
  const avgBeforeA = computeTeamOverallAverage(teamA);
  const avgAfterA = computeTeamOverallAverage(projectedRoster(teamA, fromA, incomingForA));
  const avgBeforeB = computeTeamOverallAverage(teamB);
  const avgAfterB = computeTeamOverallAverage(projectedRoster(teamB, fromB, incomingForB));

  function packageRows() {
    return [{ team: teamA, outgoing: fromA, incoming: incomingForA, picks: picksFromB, outSalary: salaryA, inSalary: salaryB },
      { team: teamB, outgoing: fromB, incoming: incomingForB, picks: picksFromA, outSalary: salaryB, inSalary: salaryA }].map(row => {
        const payroll = teamPayroll(extras.contracts, row.team);
        const next = projectedRoster(row.team, row.outgoing, row.incoming);
        const depth = ['PG', 'SG', 'SF', 'PF', 'C'].map(position => `${position} ${next.seasons.filter(p => primaryPosition(p) === position).length}`).join(' · ');
        const protections = row.picks.map(id => futureAssetLabel(extras, id)).join(', ');
        return { name: row.team.name, delta: row.inSalary - row.outSalary, room: extras.capSettings.salaryCap - payroll - row.inSalary + row.outSalary, depth, picks: protections || 'No incoming picks' };
      });
  }
  const resetSelection = () => { setFromA([]); setFromB([]); setPicksFromA([]); setPicksFromB([]); };

  // When the other side is an AI-controlled team, the rejection reads as their front office's response
  // rather than a generic validation error — same underlying reasons (see validateTrade), different voice.
  const respondingTeam = controlledTeamId && teamAId === controlledTeamId ? teamB : controlledTeamId && teamBId === controlledTeamId ? teamA : null;
  const packageDraft = { teamAId, teamBId, playersFromA: fromA, playersFromB: fromB, picksFromA, picksFromB };
  const friendTrade = !!(respondingTeam && league.online?.humans.includes(respondingTeam.teamId));
  // Your own side of the bargain is your business; both sides count when god mode trades between two other teams.
  const check = (p: TradeProposal) => friendTrade ? validateTradeAssets(league, extras, p) : validateTrade(league, extras, p, respondingTeam ? controlledTeamId : null);
  const packageReview = review ? check(packageDraft) : null;
  const mySide = respondingTeam ? (teamAId === controlledTeamId ? sides.a : sides.b) : null;
  const overpaying = !!mySide && mySide.give > 0 && mySide.receive < mySide.give * 0.75;
  const reasons = packageReview?.reasons ?? [];
  // While you build: what holds them back, and why the player you're after costs what he costs.
  const priceNo = respondingTeam && !friendTrade && (fromA.length + picksFromA.length) && (fromB.length + picksFromB.length)
    ? check(packageDraft).reasons.find(r => r.startsWith(`${respondingTeam.name} would lose too much value`))?.split('too much value. ')[1] : undefined;
  const asked = respondingTeam && !friendTrade ? [...(respondingTeam === teamB ? incomingForA : incomingForB)].sort((a, b) => marketPrice(b, league, extras) - marketPrice(a, league, extras))[0] : undefined;
  const reasonGroup = (reason: string) => /salary|hard cap|cap space/i.test(reason) ? 'Salary matching'
    : /lose too much value|refus|veto/i.test(reason) ? 'Willingness to deal'
    : /pick|owns|asset|include something/i.test(reason) ? 'Players and draft picks' : 'League rules';
  const packageKey = JSON.stringify(packageDraft);
  const fix = suggestion?.forPackage === packageKey ? suggestion : null;

  const suggestChange = () => {
    const candidates = [];
    for (const [team, playerField, pickField, legalPicks] of [
      [teamA, 'playersFromA', 'picksFromA', teamAPicks], [teamB, 'playersFromB', 'picksFromB', teamBPicks],
    ] as const) {
      for (const player of team.seasons) {
        const ids = packageDraft[playerField], included = ids.includes(player.playerId);
        candidates.push({ label: `${team.name}: ${included ? 'remove' : 'add'} ${player.playerId}`,
          proposal: { ...packageDraft, [playerField]: included ? ids.filter(id => id !== player.playerId) : [...ids, player.playerId] } });
      }
      for (const pick of legalPicks) {
        const ids = packageDraft[pickField], included = ids.includes(pick.id);
        candidates.push({ label: `${team.name}: ${included ? 'remove' : 'add'} ${pickLabel(pick)}`,
          proposal: { ...packageDraft, [pickField]: included ? ids.filter(id => id !== pick.id) : [...ids, pick.id] } });
      }
    }
    let best: typeof suggestion = null;
    for (const candidate of candidates) {
      const result = check(candidate.proposal);
      if (result.reasons.length >= (best?.reasons.length ?? reasons.length)) continue;
      best = { forPackage: packageKey, label: candidate.label, reasons: result.reasons };
      if (result.valid) break;
    }
    setSuggestion(best ?? { forPackage: packageKey, label: 'A single player or pick change did not resolve any of these objections.', reasons });
  };

  const propose = () => {
    if (!canManageA) { setMessage('You can only propose trades involving your own team.'); return; }
    const proposal = { teamAId, teamBId, playersFromA: fromA, playersFromB: fromB, picksFromA, picksFromB };
    // A friend's team (online league): the offer waits for them to accept it.
    if (respondingTeam && onOnlineOffer && league.online?.humans.includes(respondingTeam.teamId)) {
      const assets = validateTradeAssets(league, extras, proposal);
      if (!assets.valid) { setMessage(`That trade can't be made: ${assets.reasons.join(' ')}`); return; }
      void onOnlineOffer(proposal).then(m => { setMessage(m); resetSelection(); }, (e: Error) => setMessage(e.message));
      return;
    }
    if (respondingTeam && talksClosed(league, extras, respondingTeam.teamId)) { const gm = rivalOf(league, respondingTeam.teamId); setMessage(gm && rivalRefuses(league, respondingTeam.teamId) ? `${gm.name}, GM of the ${respondingTeam.name}, won't take your calls after your last deal (see GM Rivals).` : `${respondingTeam.name} have broken off talks for now. Try again in a few game days.`); return; }
    const validation = check(proposal);
    if (!validation.valid) {
      // An AI front office answers a lowball with a counter rather than a flat no, when one exists.
      const talk = respondingTeam && controlledTeamId ? rejectedProposal(league, extras, proposal, controlledTeamId) : null;
      if (talk && (talk.extras !== extras || talk.league !== league)) onChange(talk.league, talk.extras);
      const answer = talk && !talk.closed && controlledTeamId ? counterOffer(talk.league, talk.extras, proposal, controlledTeamId) : null;
      setCounter(answer);
      setMessage(answer ? talk?.line ?? null : talk?.closed && talk.line ? talk.line : respondingTeam
        ? `${talk?.line ? `${talk.line} ` : ''}${respondingTeam.name} won't make this deal: ${validation.reasons.join(' ')}`
        : `Trade blocked: ${validation.reasons.join(' ')}`);
      if (!answer) onToast?.('Trade rejected — see the details on the Trade page.', 'error');
      return;
    }
    setCounter(null);
    const { league: newLeague, extras: newExtras } = completeTrade(league, extras, proposal, controlledTeamId);
    onChange(newLeague, newExtras);
    resetSelection();
    setMessage(respondingTeam ? `${respondingTeam.name} accepted the trade.` : 'Trade executed.');
    onToast?.(`Trade executed between ${teamA.name} and ${teamB.name}.`, 'success');
  };

  const acceptCounter = () => {
    if (!counter) return;
    if (!controlledTeamId || !aiAccepts(league, extras, counter.proposal, controlledTeamId)) { setCounter(null); setMessage('That counter is no longer on the table.'); return; }
    const { league: newLeague, extras: newExtras } = completeTrade(league, extras, counter.proposal, controlledTeamId, { counter: true });
    onChange(newLeague, newExtras);
    resetSelection(); setCounter(null);
    setMessage('Deal done on their terms.');
    onToast?.(`Trade executed between ${teamA.name} and ${teamB.name}.`, 'success');
  };
  const declineCounter = () => {
    if (!counter || !respondingTeam) return;
    const r = declineTalks(league, extras, respondingTeam.teamId);
    onChange(r.league, r.extras);
    setCounter(null);
    setMessage(r.closed ? `${respondingTeam.name} have heard enough and hang up. Talks are off for a few game days.` : `You turned down their counter. ${respondingTeam.name} are still listening.`);
  };
  /** Haggle: ask the other GM to put in a little something on the deal in front of you both. */
  const sweeten = () => {
    if (!controlledTeamId || !respondingTeam) return;
    const r = askForMore(league, extras, counter?.proposal ?? packageDraft, controlledTeamId);
    onChange(r.league, r.extras);
    if (r.counter) setCounter(r.counter); else if (r.closed) setCounter(null);
    setMessage(r.line || null);
  };
  const editCounter = () => {
    if (!counter) return;
    const p = counter.proposal;
    setFromA(p.playersFromA); setFromB(p.playersFromB); setPicksFromA(p.picksFromA ?? []); setPicksFromB(p.picksFromB ?? []);
    setCounter(null);
  };

  const forceThrough = () => {
    if (!sandboxMode) return;
    if (!canManageA) { setMessage('You can only propose trades involving your own team.'); return; }
    const proposal = { teamAId, teamBId, playersFromA: fromA, playersFromB: fromB, picksFromA, picksFromB };
    const assets = validateTradeAssets(league, extras, proposal);
    const reasons = assets.reasons.filter(r => !r.includes('must include something'));
    // A gift is fine when it's forced: everything else still has to exist and belong to the team sending it.
    if (reasons.length) { setMessage(`That trade can't be made: ${reasons.join(' ')}`); return; }
    if (!assets.valid) { setMessage('Both teams have to send something, even if it is only a second-round pick.'); return; }
    const { league: newLeague, extras: newExtras } = completeTrade(league, extras, proposal, controlledTeamId, { forced: true });
    onChange(newLeague, newExtras);
    resetSelection(); setCounter(null);
    setMessage('Trade forced. Nobody had a say in it.');
    onToast?.(`Forced a trade between ${teamA.name} and ${teamB.name}.`, 'info');
  };

  const cycleProtection = (pick: FutureDraftPick) => {
    const idx = pick.protection ? PICK_PROTECTION_OPTIONS.findIndex((o) => o.topN === pick.protection!.topN) : -1;
    const next = idx + 1 >= PICK_PROTECTION_OPTIONS.length ? null : PICK_PROTECTION_OPTIONS[idx + 1];
    onChange(league, setPickProtection(extras, pick.id, next));
  };

  const renderPickList = (picks: FutureDraftPick[], selected: string[], setSelected: (v: string[]) => void, swaps: FutureDraftPick[]) => (
    picks.length === 0 && !swaps.length ? <p className="hint-text">No tradeable future picks.</p> : (
      <div className="badge-grid">
        {picks.slice().sort((a, b) => a.year - b.year || a.round - b.round).map((pick) => (
          <label key={pick.id} className="badge-chip">
            <input type="checkbox" checked={selected.includes(pick.id)} onChange={() => toggle(selected, setSelected, pick.id)} />
            {pickLabel(pick)} {showValues && <> (value {Math.round(futureAssetValue(league, extras, pick.id, ''))})</>}
            {canProtectPick(pick) && (
              <button
                type="button"
                className="pick-protection-toggle"
                title="Click to cycle protection level (none → top-4 → top-8 → top-10 → lottery → none)"
                onClick={(e) => { e.preventDefault(); cycleProtection(pick); }}
              >
                {pick.protection ? pick.protection.label : 'Protect…'}
              </button>
            )}
          </label>
        ))}
        {swaps.map(pick => <label key={SWAP + pick.id} className="badge-chip pick-swap" title="The other team may trade its own first for this one if this one lands higher">
          <input type="checkbox" checked={selected.includes(SWAP + pick.id)} onChange={() => toggle(selected, setSelected, SWAP + pick.id)} /> Swap {pick.year} firsts</label>)}
      </div>
    )
  );

  const renderCash = (team: LeagueTeam, selected: string[], setSelected: (v: string[]) => void) => !friendTrade && <CashPick league={league} from={team.teamId} name={team.name} picked={selected.find(isCash)}
    onPick={id => setSelected([...selected.filter(x => !isCash(x)), ...(id ? [id] : [])])} />;

  /** One aligned row per player, best first: pick box, player, position, overall, then salary (and value). */
  const renderRoster = (team: LeagueTeam, selected: string[], setSelected: (ids: string[]) => void) => (
    <div className="trade-roster" role="group" aria-label={`${team.name} players`}>
      <div className="trade-roster-head" aria-hidden="true"><span /><span>Player</span><span>Pos</span><span>OVR</span><span>Salary</span>{showValues && <span>Value</span>}</div>
      {[...team.seasons].sort((a, b) => displayOverall(b) - displayOverall(a)).map((s) => (
        <div key={s.playerId} className={`trade-roster-row ${selected.includes(s.playerId) ? 'on' : ''}`}>
          <input aria-label={`Include ${s.playerId} in trade`} type="checkbox" checked={selected.includes(s.playerId)} onChange={() => toggle(selected, setSelected, s.playerId)} />
          {onSelectPlayer ? <button type="button" className="link-button" onClick={() => {
            recall.remember({ teamAId, teamBId, fromA, fromB, picksFromA, picksFromB });
            onSelectPlayer(s.playerId);
          }}><PlayerNameTag season={s} playerId={s.playerId} teamId={s.teamId} jerseyNumber={s.jerseyNumber} size={22} /></button>
          : <PlayerNameTag season={s} playerId={s.playerId} teamId={s.teamId} jerseyNumber={s.jerseyNumber} size={22} />}
          <span className="trade-roster-pos">{primaryPosition(s)}</span>
          <b className="trade-roster-ovr">{displayOverall(s)}</b>
          <span className="trade-roster-money">{shortMoney(extras.contracts[s.playerId]?.annualSalary ?? 0)}</span>
          {showValues && <span className="trade-roster-money">{Math.round(marketPrice(s, league, extras))}</span>}
        </div>
      ))}
    </div>
  );

  const balance = (
      <TradeScale aName={teamA.name} bName={teamB.name} aiSide={teamAId === controlledTeamId ? 'b' : teamBId === controlledTeamId ? 'a' : 'b'} view={teamAId === controlledTeamId || teamBId !== controlledTeamId ? sides.b : sides.a}
        tolerance={respondingTeam && !friendTrade ? toleranceFor(league, extras, respondingTeam.teamId) : tradeTolerance(extras)} empty={!fromA.length && !fromB.length && !picksFromA.length && !picksFromB.length} />
  );
  const weighing = <>
      {balance}
      {priceNo && <p className="trade-say">{priceNo}</p>}
      {asked && <PriceWhy player={asked} league={league} extras={extras} />}
      {overpaying && <p className="trade-say">You'd give up clearly more than you get back. If that's the plan, go ahead.</p>}
  </>;
  const answers = <>
      {packageReview && <section className="trade-counter" aria-label="Trade checks">
        <p>{packageReview.valid ? friendTrade ? 'The package passes the asset checks. The other GM still has to accept it.' : 'This package passes the current trade checks.' : 'This package has issues to resolve.'}</p>
        {reasons.length > 0 && <ul>{reasons.map(reason => <li key={reason}><b>{reasonGroup(reason)}</b> · {reason}</li>)}</ul>}
        {!!reasons.some(reason => reasonGroup(reason) === 'Salary matching') && <p>Try sending out more salary from the team taking on money, or remove an incoming contract. Resolve any separate value or pick objections too.</p>}
        {!packageReview.valid && !tradingBlocked && <button type="button" onClick={suggestChange}>Check one change</button>}
        {fix && <div role="status"><strong>{fix.label}</strong>
          {fix.reasons.length ? <ul>{fix.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul> : <p>This version passes the same trade checks.</p>}
        </div>}
        <p>Roster counts · {teamA.name} {teamA.seasons.length} → {teamA.seasons.length - fromA.length + fromB.length} · {teamB.name} {teamB.seasons.length} → {teamB.seasons.length - fromB.length + fromA.length}.</p>
        <p className="hint-text">League roster range {extras.capSettings.minRosterSize}–{extras.capSettings.maxRosterSize}. Coaches adjust rosters after trades.</p>
      </section>}
      {message && <p className="hint-text"><TeamText text={message} /></p>}
      {counter && respondingTeam && <div className="trade-counter" role="group" aria-label="Counter-offer">
        <span className="pixel-eyebrow">COUNTER-OFFER · {(extras.teamPersonalities?.[respondingTeam.teamId] ?? 'balanced').toUpperCase()} FRONT OFFICE</span>
        <p><TeamText text={counter.text} /></p>
        <p className="hint-text">Their patience: {Math.max(0, patienceOf(league, extras, respondingTeam.teamId) - talkState(league, extras, respondingTeam.teamId).rounds)} more round(s) before they hang up.</p>
        <div className="trade-counter-actions"><button className="primary" onClick={acceptCounter}>Accept counter</button><button onClick={sweeten}>Ask for a little more</button><button onClick={editCounter}>Put it in the builder</button><button onClick={declineCounter}>Decline</button></div>
      </div>}
  </>;
  const breakdown = <>
        <label className="trade-value-toggle"><input type="checkbox" checked={showValues} onChange={e => onChange(league, { ...extras, tradeSettings: { ...extras.tradeSettings, showValues: e.target.checked } })} /> Show trade values across the league</label>
        <button disabled={!fromA.length && !fromB.length && !picksFromA.length && !picksFromB.length}
          type="button" onClick={() => setPinned({ names: [teamAId, teamBId], rows: packageRows() })}>Save this package for comparison</button>
        {pinned?.names.join('/') === [teamAId, teamBId].join('/') && <div className="finances-table-wrap">
          <table className="db-table"><thead><tr><th>Team</th><th>Saved proposal</th><th>Current proposal</th></tr></thead>
            <tbody>{packageRows().map((row, index) => <tr key={row.name}><th scope="row">{row.name}</th>
              {[pinned.rows[index], row].map((option, i) => <td key={i}>Room {shortMoney(option.room)} · Payroll change {shortMoney(option.delta)}<br />{option.depth}<br />{option.picks}</td>)}
            </tr>)}</tbody></table>
        </div>}
        <Tip>A pick in its protected draft range stays with the original team. You can protect your own unresolved picks.</Tip>
      <div className="trade-comparison">
        <div><strong><TeamLink name={teamA.name} /> sends:</strong> {shortMoney(salaryA)} <small className="hint-text">· {directionLabel(sides.a.direction)}{showValues && <> · their view: give {sides.a.give.toFixed(0)} / get {sides.a.receive.toFixed(0)}</>}</small></div>
        <div><strong><TeamLink name={teamB.name} /> sends:</strong> {shortMoney(salaryB)} <small className="hint-text">· {directionLabel(sides.b.direction)}{showValues && <> · their view: give {sides.b.give.toFixed(0)} / get {sides.b.receive.toFixed(0)}</>}</small></div>
        <div className={`trade-verdict ${tradeVerdict(sides.a.give, sides.a.receive).className}`}>{teamA.name}: {tradeVerdict(sides.a.give, sides.a.receive).label}</div>
        <div className={`trade-verdict ${tradeVerdict(sides.b.give, sides.b.receive).className}`}>{teamB.name}: {tradeVerdict(sides.b.give, sides.b.receive).label}</div>
      </div>

      <div className="trade-compare-columns">
        <TradePlayerCompareTable value={price} title={`${teamA.name} gives up`} players={incomingForB} />
        <TradePlayerCompareTable value={price} title={`${teamA.name} receives`} players={incomingForA} />
      </div>

      <div className="trade-comparison improvement-meters">
        <p>{teamA.name} roster {teamA.seasons.length} → {projectedRoster(teamA, fromA, incomingForA).seasons.length}</p>
        <p>{teamB.name} roster {teamB.seasons.length} → {projectedRoster(teamB, fromB, incomingForB).seasons.length}</p>
        <ImprovementMeter label={`${teamA.name} avg overall`} before={displayRating(avgBeforeA)} after={displayRating(avgAfterA)} />
        <ImprovementMeter label={`${teamB.name} avg overall`} before={displayRating(avgBeforeB)} after={displayRating(avgAfterB)} />
      </div>
      {[{ team: teamA, outgoing: fromA, incoming: fromB }, { team: teamB, outgoing: fromB, incoming: fromA }].map(({ team, outgoing, incoming }) => {
        const current = Object.values(extras.contracts).filter(contract => contract.teamId === team.teamId);
        const next = [...current.filter(contract => !outgoing.includes(contract.playerId)), ...incoming.flatMap(id => extras.contracts[id] ? [extras.contracts[id]] : [])];
        return <section key={team.teamId}><h4>{team.name}</h4><CapPlanner contracts={current} proposed={next} cap={extras.capSettings} /></section>;
      })}
  </>;

  if (phone) {
    const assets = (ids: string[]) => ids.map(id => ({ id, label: isCash(id) ? `$${cashOf(id)?.m ?? 0}M cash` : futureAssetLabel(extras, id) }));
    const empty = !fromA.length && !fromB.length && !picksFromA.length && !picksFromB.length;
    const others = league.teams.map(t => ({ id: t.teamId, name: t.name }));
    return <PhoneTrade salary={id => shortMoney(extras.contracts[id]?.annualSalary ?? 0)} value={price} scale={<>{balance}{priceNo && <p className="trade-say">{priceNo}</p>}</>}
      sides={[{ team: teamA, players: fromA, assets: assets(picksFromA), toggle: id => toggle(fromA, setFromA, id), dropAsset: id => setPicksFromA(list => list.filter(x => x !== id)),
        picks: <>{renderPickList(teamAPicks, picksFromA, setPicksFromA, swappablePicks(extras, teamAId, teamBId))}{renderCash(teamA, picksFromA, setPicksFromA)}</>,
        choose: sandboxMode ? { value: teamAId, label: 'First team', options: others, onChange: id => { setTeamAId(id); setFromA([]); setPicksFromA([]); } } : undefined },
      { team: teamB, players: fromB, assets: assets(picksFromB), toggle: id => toggle(fromB, setFromB, id), dropAsset: id => setPicksFromB(list => list.filter(x => x !== id)),
        picks: <>{renderPickList(teamBPicks, picksFromB, setPicksFromB, swappablePicks(extras, teamBId, teamAId))}{renderCash(teamB, picksFromB, setPicksFromB)}</>,
        choose: { value: teamBId, label: 'Trade partner', options: others.filter(t => t.id !== teamAId), onChange: id => { setTeamBId(id); setFromB([]); setPicksFromB([]); } } }]}
      notices={<>{deadlinePassed && <p className="calendar-banner">The trade deadline has passed for this season.</p>}{!canManageA && <p className="calendar-banner">You can only build trades starting from your own team.</p>}</>}
      answer={packageReview || message || counter ? <div className="ph-answer">{answers}</div> : null} answerKey={`${review}|${message ?? ''}|${counter ? JSON.stringify(counter.proposal) : ''}`}
      main={{ label: 'Propose trade', disabled: tradingBlocked || empty, onClick: propose }}
      tools={[{ label: review ? 'Hide the trade check' : 'Check this trade', disabled: empty, onClick: () => setReview(open => !open) },
        ...(respondingTeam && !friendTrade && !counter ? [{ label: 'Ask for a little more', disabled: tradingBlocked || !(fromB.length + picksFromB.length) || !(fromA.length + picksFromA.length) || talksClosed(league, extras, respondingTeam.teamId), onClick: sweeten }] : []),
        ...(sandboxMode ? [{ label: 'Force this trade', disabled: empty, onClick: forceThrough }] : []),
        ...(onMoreTeams ? [{ label: 'Trade with three or four teams', onClick: onMoreTeams }] : []),
        { label: 'Clear everything', disabled: empty, onClick: () => { resetSelection(); setCounter(null); setMessage(''); } }]}
      about={respondingTeam && respondingTeam === teamB && !friendTrade ? <GmCard league={league} extras={extras} teamId={teamBId} userTeamId={controlledTeamId!} /> : undefined}
      details={<>{asked && <PriceWhy player={asked} league={league} extras={extras} />}{breakdown}</>} onPlayer={onSelectPlayer && (id => { recall.remember({ teamAId, teamBId, fromA, fromB, picksFromA, picksFromB }); onSelectPlayer(id); })} />;
  }

  return (
    <div className="trade-view">
      {deadlinePassed && <p className="calendar-banner">The trade deadline has passed for this season.{sandboxMode ? ' God mode can still force a trade.' : ' Trades open again in the summer.'}</p>}
      {!canManageA && <p className="calendar-banner">You can only build trades starting from your own team.</p>}
      <div className="trade-columns" data-tour="trade">
        <div>
          <h4 className="package-label">{teamAId === controlledTeamId ? 'You send' : 'First team sends'}</h4>
          {sandboxMode ? <select aria-label="First team" value={teamAId} onChange={(e) => { setTeamAId(e.target.value); setFromA([]); setPicksFromA([]); }}>
            {league.teams.map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
          </select> : <h3><TeamLink name={teamA.name} /></h3>}
          {renderRoster(teamA, fromA, setFromA)}
          <details className="franchise-disclosure"><summary>Draft picks and cash{picksFromA.length > 0 && ` · ${picksFromA.length} selected`}</summary>
            {renderPickList(teamAPicks, picksFromA, setPicksFromA, swappablePicks(extras, teamAId, teamBId))}
            {renderCash(teamA, picksFromA, setPicksFromA)}
          </details>
        </div>
        <div>
          <h4 className="package-label">{respondingTeam === teamB ? 'They send' : 'Trade partner sends'}</h4>
          <select aria-label="Trade partner" value={teamBId} onChange={(e) => { setTeamBId(e.target.value); setFromB([]); setPicksFromB([]); }}>
            {league.teams.map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
          </select>
          {respondingTeam && respondingTeam === teamB && !friendTrade && <GmCard league={league} extras={extras} teamId={teamBId} userTeamId={controlledTeamId!} />}
          {renderRoster(teamB, fromB, setFromB)}
          <details className="franchise-disclosure"><summary>Draft picks and cash{picksFromB.length > 0 && ` · ${picksFromB.length} selected`}</summary>
            {renderPickList(teamBPicks, picksFromB, setPicksFromB, swappablePicks(extras, teamBId, teamAId))}
            {renderCash(teamB, picksFromB, setPicksFromB)}
          </details>
        </div>
      </div>
      {weighing}
      <div className="trade-actions">
        <button type="button" disabled={!fromA.length && !fromB.length && !picksFromA.length && !picksFromB.length} onClick={() => { resetSelection(); setCounter(null); setMessage(''); }}>Clear package</button>
        <button type="button" aria-expanded={review} onClick={() => setReview(open => !open)}>Check trade</button>
        <button
          className="primary"
          disabled={tradingBlocked || (fromA.length === 0 && fromB.length === 0 && picksFromA.length === 0 && picksFromB.length === 0)}
          title={tradingBlocked ? 'Trading is not allowed right now — see the banner above.' : undefined}
          onClick={propose}
        >
          Propose Trade
        </button>
        {respondingTeam && !friendTrade && !counter && fromB.length + picksFromB.length > 0 && fromA.length + picksFromA.length > 0 && <button type="button" disabled={tradingBlocked || talksClosed(league, extras, respondingTeam.teamId)} onClick={sweeten}>Ask for a little more</button>}
        {sandboxMode && <button type="button" className="trade-force"
          disabled={(fromA.length === 0 && fromB.length === 0 && picksFromA.length === 0 && picksFromB.length === 0)}
          title="God mode: make this trade as built, whatever the cap, the deadline or the other team says"
          onClick={forceThrough}
        >
          Force trade
        </button>}
      </div>
      {answers}
      <details className="franchise-disclosure">
        <summary>Trade breakdown</summary>
        {breakdown}
      </details>
    </div>
  );
}
