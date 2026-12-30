import { Tip } from './page/Tip';
import { PlayerNameTag } from './PlayerAvatar';
import { useState } from 'react';
import type { League } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import { tradeableFuturePicks } from '../simulation/gm';
import { displayOverall } from '../simulation/engine/overall';
import { threeTeamAssetProblems, validateThreeTeam, threeTeamSides, threeTeamCounter, type AssetMove, type ThreeTeamTrade } from '../simulation/threeTeamTrade';
import { completeThreeTeam } from '../simulation/tradeDesk';
import { isCash } from '../simulation/tradeMoney';
import { CashPick } from './trade/CashPick';
import { TeamLogo } from './TeamLogo';

interface Props {
  league: League;
  extras: GMLeagueExtras;
  controlledTeamId: string | null;
  sandboxMode?: boolean;
  onChange: (league: League, extras: GMLeagueExtras) => void;
}

/** Build a deal between your team and two or three others: send each player, pick or cash to any partner. */
export function ThreeTeamTradePage({ league, extras, controlledTeamId, sandboxMode = false, onChange }: Props) {
  const others = league.teams.filter(t => t.teamId !== controlledTeamId);
  const [b, setB] = useState(others[0]?.teamId ?? '');
  const [c, setC] = useState(others[1]?.teamId ?? '');
  const [d, setD] = useState<string | null>(null);
  const [moves, setMoves] = useState<AssetMove[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [counter, setCounter] = useState<{ trade: ThreeTeamTrade; text: string } | null>(null);
  if (!controlledTeamId) return <p className="empty-state">Three-team trades start from the team you run.</p>;
  const ids = [controlledTeamId, b, c, ...(d ? [d] : [])], fits = new Set(ids).size === ids.length, deal = d ? 'Four-team' : 'Three-team';
  const trade: ThreeTeamTrade = { teams: ids, moves };
  const name = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id;
  const sides = fits ? threeTeamSides(league, extras, trade) : [];
  const setDest = (kind: AssetMove['kind'], id: string, from: string, to: string) => {
    setCounter(null); setMessage(null);
    setMoves(ms => [...ms.filter(m => !(m.kind === kind && m.id === id)), ...(to ? [{ kind, id, from, to }] : [])]);
  };
  const dest = (kind: AssetMove['kind'], id: string) => moves.find(m => m.kind === kind && m.id === id)?.to ?? '';
  const reset = () => { setMoves([]); setCounter(null); };

  const propose = () => {
    const reasons = validateThreeTeam(league, extras, trade, controlledTeamId);
    if (!reasons.length) { const r = completeThreeTeam(league, extras, trade, controlledTeamId); onChange(r.league, r.extras); reset(); setMessage(`${deal} deal done.`); return; }
    const answer = threeTeamCounter(league, extras, trade, controlledTeamId);
    setCounter(answer);
    setMessage(answer ? null : reasons.join(' '));
  };
  const acceptCounter = () => {
    if (!counter) return;
    if (validateThreeTeam(league, extras, counter.trade, controlledTeamId).length) { setCounter(null); setMessage('That counter is no longer on the table.'); return; }
    const r = completeThreeTeam(league, extras, counter.trade, controlledTeamId); onChange(r.league, r.extras); reset(); setMessage(`${deal} deal done on their terms.`);
  };

  const force = () => {
    const problems = threeTeamAssetProblems(league, extras, trade);
    if (problems.length) { setMessage(problems.join(' ')); return; }
    const r = completeThreeTeam(league, extras, trade, controlledTeamId, { forced: true }); onChange(r.league, r.extras); reset(); setMessage('Trade forced. Nobody had a say in it.');
  };

  const cash = (teamId: string, targets: string[]) => {
    const now = moves.find(m => isCash(m.id) && m.from === teamId), to = now?.to ?? targets[0];
    const put = (id: string | null, dest: string) => { setCounter(null); setMessage(null); setMoves(ms => [...ms.filter(m => !(isCash(m.id) && m.from === teamId)), ...(id ? [{ kind: 'pick' as const, id, from: teamId, to: dest }] : [])]); };
    return <><CashPick league={league} from={teamId} name={name(teamId)} picked={now?.id} onPick={id => put(id, to)} />
      {now && <label className="trade-cash">to<select aria-label={`Cash from ${name(teamId)} goes to`} value={to} onChange={e => put(now.id, e.target.value)}>{targets.map(t => <option key={t} value={t}>{name(t)}</option>)}</select></label>}</>;
  };

  const column = (teamId: string, pickTeam?: (v: string) => void) => {
    const team = league.teams.find(t => t.teamId === teamId);
    if (!team) return null;
    const targets = ids.filter(x => x !== teamId);
    const select = (kind: AssetMove['kind'], id: string) => <select aria-label={`Send ${id}`} value={dest(kind, id)} onChange={e => setDest(kind, id, teamId, e.target.value)}>
      <option value="">Keeps</option>{targets.map(t => <option key={t} value={t}>→ {name(t)}</option>)}</select>;
    const side = sides.find(s => s.teamId === teamId);
    return <section className="three-team-col">
      <header><TeamLogo team={team} size={28} />
        {pickTeam ? <select aria-label="Partner team" value={teamId} onChange={e => { pickTeam(e.target.value); reset(); }}>{others.map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}</select> : <b>{team.name}</b>}</header>
      {side && <p className={`three-team-verdict ${side.ok || teamId === controlledTeamId ? 'ok' : 'no'}`}>Gives {side.give.toFixed(0)} · gets {side.receive.toFixed(0)}{teamId === controlledTeamId ? '' : side.ok ? ' · on board' : ' · wants more'}</p>}
      <ul>{[...team.seasons].sort((x, y) => displayOverall(y) - displayOverall(x)).map(p => <li key={p.playerId}><span><PlayerNameTag season={p} playerId={p.playerId} teamId={p.teamId} /> <small>{displayOverall(p)} OVR</small></span>{select('player', p.playerId)}</li>)}
        {tradeableFuturePicks(extras, teamId).map(pk => <li key={pk.id}><span>{pk.year} R{pk.round} pick{pk.originalTeamId !== teamId ? <small> via {name(pk.originalTeamId)}</small> : null}</span>{select('pick', pk.id)}</li>)}</ul>
      {fits && cash(teamId, targets)}
    </section>;
  };

  return <div className="three-team-page">
    <header><span className="pixel-eyebrow">FRONT OFFICE</span><h2 className="page-old-title">{deal} trade</h2>
      <Tip>Send each player, pick or cash to any partner. Every front office judges its own side of the deal; if one wants more, it will say what it needs from you.</Tip></header>
    <div className={`three-team-grid${d ? ' four' : ''}`}>{column(controlledTeamId)}{column(b, v => setB(v))}{column(c, v => setC(v))}{d && column(d, v => setD(v))}</div>
    <button type="button" className="three-team-more" onClick={() => { setD(d ? null : others.find(t => !ids.includes(t.teamId))?.teamId ?? null); reset(); }}>{d ? 'Back to three teams' : 'Add a fourth team'}</button>
    {!fits && <p className="hint-text" role="alert">Pick different partners.</p>}
    <div className="trade-counter-actions"><button className="primary" disabled={!moves.length || !fits} onClick={propose}>Propose deal</button>{sandboxMode && <button type="button" className="trade-force" disabled={!moves.length || !fits} title="God mode: make this trade as built, whatever the cap, the deadline or the other teams say" onClick={force}>Force trade</button>}<button onClick={reset}>Clear</button></div>
    {counter && <div className="trade-counter" role="group" aria-label="Counter-offer"><span className="pixel-eyebrow">COUNTER-OFFER</span><p>{counter.text}</p>
      <div className="trade-counter-actions"><button className="primary" onClick={acceptCounter}>Accept counter</button><button onClick={() => { setMoves(counter.trade.moves); setCounter(null); }}>Put it in the builder</button><button onClick={() => setCounter(null)}>Decline</button></div></div>}
    {message && <p className="hint-text" role="status">{message}</p>}
  </div>;
}
