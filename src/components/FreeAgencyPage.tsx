import { RosterHeading } from './RosterHeading';
import { signingDecision, signFreeAgentChecked, strengthRanking } from '../simulation/freeAgentDecision';
import { TeamLink, TeamText } from './TeamLink';
import { useMemo, useState } from 'react';
import type { League } from '../simulation/league';
import type { Contract, GMLeagueExtras } from '../simulation/gm';
import {
  capSpaceRemaining, signFreeAgent, canManageTeam, hasRosterRoom,
} from '../simulation/gm';
import { runFreeAgencyAI } from '../simulation/aiGM';
import { addDays, formatDisplayDate } from '../simulation/calendar';
import { FreeAgentTable } from './FreeAgentTable';
import { WaivePanel } from './WaivePanel';

interface Props {
  initialTeamId?: string | null;
  saveId?: string | null;
  sandboxMode?: boolean;
  league: League;
  extras: GMLeagueExtras;
  controlledTeamId: string | null;
  onChange: (league: League, extras: GMLeagueExtras) => void;
  onSelectPlayer: (id: string) => void;
}

export function FreeAgencyPage({ initialTeamId, league, extras, controlledTeamId, onChange, onSelectPlayer, sandboxMode = false, saveId }: Props) {
  const [selectedTeamId, setSignTeamId] = useState(initialTeamId ?? controlledTeamId ?? league.teams[0]?.teamId ?? '');
  const signTeamId = sandboxMode ? selectedTeamId : controlledTeamId ?? ''; 
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const manageableTeams = league.teams.filter((t) => canManageTeam(controlledTeamId, t.teamId));
  const signTeam = league.teams.find((t) => t.teamId === signTeamId);
  const ranking = useMemo(() => strengthRanking(league), [league]);
  const signTeamCapSpace = signTeam ? capSpaceRemaining(extras.contracts, signTeam, extras.capSettings) : 0;
  const signTeamOverCap = extras.capSettings.enforceCapOnTrades && signTeamCapSpace <= 0;
  const signTeamRosterFull = signTeam ? !hasRosterRoom(signTeam, extras.capSettings) : false;
  const inSeasonFlowWindow = extras.freeAgencyDaysRemaining > 0;

  const runAIPass = () => {
    const result = runFreeAgencyAI(league, extras, controlledTeamId, Date.now());
    onChange(result.league, result.extras);
    setAiMessage(result.signings.length > 0
      ? `AI teams signed: ${result.signings.map((s) => `${s.playerId} (${s.teamName})`).join(', ')}.`
      : 'No AI teams needed to sign anyone right now.');
  };

  const advanceOneDay = () => {
    const result = runFreeAgencyAI(league, extras, controlledTeamId, Date.now());
    onChange({ ...result.league, calendarDate: addDays(result.league.calendarDate ?? '', 1) }, { ...result.extras, freeAgencyDaysRemaining: Math.max(0, extras.freeAgencyDaysRemaining - 1) });
    setAiMessage(result.signings.length > 0
      ? `Day ${31 - extras.freeAgencyDaysRemaining}: AI teams signed ${result.signings.map((s) => `${s.playerId} (${s.teamName})`).join(', ')}.`
      : `Day ${31 - extras.freeAgencyDaysRemaining}: quiet day around the league.`);
  };

  const skipToEnd = () => {
    let current = { league, extras };
    let totalSignings = 0;
    for (let i = 0; i < extras.freeAgencyDaysRemaining; i++) {
      const result = runFreeAgencyAI(current.league, current.extras, controlledTeamId, Date.now() + i);
      totalSignings += result.signings.length;
      current = { league: result.league, extras: result.extras };
    }
    onChange({ ...current.league, calendarDate: addDays(current.league.calendarDate ?? '', extras.freeAgencyDaysRemaining) }, { ...current.extras, freeAgencyDaysRemaining: 0 });
    setAiMessage(`Skipped to the end of free agency - ${totalSignings} AI signings happened around the league.`);
  };

  const offerQueue = signTeam && extras.freeAgentOffers?.[signTeam.teamId]?.season === league.season ? extras.freeAgentOffers?.[signTeam.teamId]?.offers ?? [] : [];
  const storeQueue = (offers: typeof offerQueue, base = extras) => ({
    ...base, freeAgentOffers: { ...base.freeAgentOffers, [signTeamId]: { season: league.season ?? '', offers } },
  });
  const stageOffer = (playerId: string, terms: Omit<Contract, 'playerId' | 'teamId'>, base = extras) => {
    if (!signTeam || !extras.freeAgencyOpen) return;
    const player = base.freeAgents.find(candidate => candidate.playerId === playerId);
    if (!player) return;
    const decision = signingDecision(league, base, player, signTeamId, terms, { ranking });
    if (!decision.accepted) { setAiMessage(decision.reason); return; }
    onChange(league, storeQueue([...offerQueue.filter(offer => offer.playerId !== playerId), { playerId, terms }], base));
    setAiMessage(`Staged ${playerId}'s offer. Send it from Offer priority when ready.`);
  };
  const signPlayer = (playerId: string, contract: Omit<Contract, 'playerId' | 'teamId'>, base: GMLeagueExtras = extras) => {
    if (!signTeam || (!sandboxMode && signTeamId !== controlledTeamId)) return;
    // Players decide for themselves outside sandbox mode (the same rules AI teams, Auto Play and re-signing use).
    const result = sandboxMode ? { ...signFreeAgent(league, base, playerId, signTeamId, contract), decision: null }
      : signFreeAgentChecked(league, base, playerId, signTeamId, contract, { ranking });
    if (result.decision && !result.decision.accepted) { setAiMessage(result.decision.reason); return; }
    if (result.league === league && result.extras === base) {
      setAiMessage("That signing didn't go through — check that free agency is open, the roster has room, and the player is still a free agent.");
      return;
    }
    onChange(result.league, offerQueue.some(offer => offer.playerId === playerId) ? storeQueue(offerQueue.filter(offer => offer.playerId !== playerId), result.extras) : result.extras);
    setAiMessage(`Signed ${playerId} to ${signTeam?.name}.`);
  };
  return (
    <div>
      <RosterHeading title="Free agency" art="yourCareer" />
      {!extras.freeAgencyOpen && <p className="calendar-banner">Free agency isn't open right now.</p>}
      {inSeasonFlowWindow && (
        <p className="calendar-banner">
          Free Agency: {extras.freeAgencyDaysRemaining} day{extras.freeAgencyDaysRemaining === 1 ? '' : 's'} remaining
          {league.calendarDate && ` — ${formatDisplayDate(league.calendarDate)}`}
        </p>
      )}
      <div className="code-mode-actions">
        <button disabled={!extras.freeAgencyOpen} onClick={runAIPass} title="Let AI-controlled teams sign free agents to fill out thin rosters">
          Run AI Free Agency Pass
        </button>
        {inSeasonFlowWindow && (
          <>
            <button onClick={advanceOneDay}>Advance 1 Day</button>
            <button onClick={skipToEnd}>Skip to End of Free Agency</button>
          </>
        )}
      </div>
      {aiMessage && <p className="hint-text"><TeamText text={aiMessage} /></p>}
      {sandboxMode ? <label className="rating-row">
        <span className="rating-label">Sign to</span>
        <select aria-label="Signing team" value={signTeamId} onChange={(e) => setSignTeamId(e.target.value)}>
          {manageableTeams.map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
        </select>
      </label> : <p>Signing for: <TeamLink name={signTeam?.name ?? 'No team controlled — view only'} /></p>}
      {signTeamOverCap && (
        <p className="calendar-banner">
          <TeamLink name={signTeam?.name} /> is over the salary cap (${(signTeamCapSpace / 1_000_000).toFixed(1)}M space) and cannot sign free agents.
        </p>
      )}
      {signTeamRosterFull && !signTeamOverCap && (
        <p className="calendar-banner">
          <TeamLink name={signTeam?.name} /> has {signTeam?.seasons.length} players, at or past the usual {extras.capSettings.maxRosterSize}. You can still sign more; games play either way.
        </p>
      )}
      {signTeam && !sandboxMode && extras.freeAgencyOpen && <details className="franchise-disclosure">
        <summary>Offer priority ({offerQueue.length})</summary>
        <p>Stage offers from the free-agent table, then send them in priority order. A player can sign elsewhere before you send the offer.</p>
        <ol>{offerQueue.map((offer, index) => {
          const available = extras.freeAgents.some(player => player.playerId === offer.playerId);
          return <li key={offer.playerId}>{offer.playerId} · {offer.terms.yearsRemaining} years · ${(offer.terms.annualSalary / 1e6).toFixed(2)}M per year{!available && ' · Signed elsewhere'}
            {index > 0 && <button type="button" onClick={() => {
              const next = [...offerQueue]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; onChange(league, storeQueue(next));
            }}>Move up</button>}
            <button type="button" disabled={!available || index !== 0} onClick={() => signPlayer(offer.playerId, offer.terms)}>Send first offer</button>
            <button type="button" onClick={() => onChange(league, storeQueue(offerQueue.filter(item => item.playerId !== offer.playerId)))}>Withdraw</button>
          </li>;
        })}</ol>
      </details>}
      {extras.freeAgents.length === 0 ? (
        <p className="empty-state">No free agents currently available.</p>
      ) : (
        <FreeAgentTable
          viewKey={saveId ? `${saveId}:${signTeamId}` : undefined}
          title="Free Agents"
          players={extras.freeAgents}
          team={signTeam ?? null}
          contracts={extras.contracts}
          capSettings={extras.capSettings}
          canSign={!!signTeam && extras.freeAgencyOpen && !signTeamOverCap}
          disabledReason={
            !extras.freeAgencyOpen ? 'Free agency is not open yet.'
              : undefined
          }
          onSign={signPlayer}
          onStage={sandboxMode ? undefined : stageOffer}
          talks={signTeam && !sandboxMode ? { league, extras, teamId: signTeam.teamId, onUpdate: e => onChange(league, e), onAgree: signPlayer } : undefined}
          onSelectPlayer={onSelectPlayer}
          quote={sandboxMode || !signTeam ? undefined : (p) => signingDecision(league, extras, p, signTeamId, undefined, { ranking })}
        />
      )}
      {signTeam && <WaivePanel league={league} extras={extras} team={signTeam} controlledTeamId={controlledTeamId} onChange={onChange} onSelectPlayer={onSelectPlayer} />}
    </div>
  );
}
