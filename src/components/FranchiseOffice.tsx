import type { ReactNode } from 'react';
import { useDeferredValue, useMemo, useState } from 'react';
import { computeStandings, type League, type LeagueTeam } from '../simulation/league';
import { capSpaceRemaining, loosenedProtection, teamPayroll, type GMLeagueExtras } from '../simulation/gm';
import { franchiseRoleOf } from '../simulation/coachOnly';
import type { Tab } from '../navigation/routes';
import { CoachOnlyCard } from './CoachOnlyCard';
import { calculateOverall } from '../simulation/engine/overall';
import { computeTeamFinances } from '../simulation/finances';
import { initialRotation50, lineupTestGame50, validateRotation50, type Rotation50 } from '../simulation/lineupTest50';
import { shortMoney } from '../lib/humanize';
import { DynastyDesk } from './DynastyDesk';
import { PixelIcon } from './PixelIcon';

export function FranchiseOffice({ league, extras, teamId, onChange, onExtras, onGo, onPlayer, onTeam, children }: {
  league: League; extras: GMLeagueExtras; teamId: string | null; onChange: (update: (value: League) => League) => void;
  onExtras: (extras: GMLeagueExtras) => void; onGo: (tab: Tab) => void; onPlayer: (id: string) => void; onTeam: (id: string) => void; children?: ReactNode;
}) {
  const [view, setView] = useState<'gm' | 'coach'>('gm');
  const role = franchiseRoleOf(league);
  const shown = role === 'combined' ? view : role;
  const team = league.teams.find(t => t.teamId === teamId);
  const links: { tab: Tab; label: string; icon: string }[] = shown === 'gm' ? [
    { tab: 'trade', label: 'Trades and offers', icon: 'trade' },
    { tab: 'draft', label: 'Draft and scouting', icon: 'cards' },
    { tab: 'freeAgency', label: 'Free agents', icon: 'user' },
    { tab: 'extensions', label: 'Extensions and options', icon: 'list' },
  ] : [
    { tab: 'yourTeam', label: 'Depth chart', icon: 'team' },
    { tab: 'coaching', label: 'Tactics and matchups', icon: 'court' },
    { tab: 'lineupLab', label: 'Compare lineups', icon: 'chart' },
    { tab: 'development', label: 'Player training', icon: 'up' },
  ];
  return <section className="dashboard-panel franchise-office">
    <h2 className="page-old-title">Franchise Front Office</h2>
    <UniverseSearch league={league} extras={extras} onPlayer={onPlayer} onTeam={onTeam} />
    {team && <>
      <CoachOnlyCard league={league} onChange={onChange} />
      {role === 'combined' && <div className="franchise-segments" role="group" aria-label="Office view">
        <button aria-pressed={view === 'gm'} onClick={() => setView('gm')}>GM</button>
        <button aria-pressed={view === 'coach'} onClick={() => setView('coach')}>Coach</button>
      </div>}
      <h3>{shown === 'gm' ? 'Roster and budget' : 'Rotation and game plan'}</h3>
      {shown === 'gm' && <p>{team.name} · Payroll ${(teamPayroll(extras.contracts, team) / 1_000_000).toFixed(1)}M · Cap room ${(capSpaceRemaining(extras.contracts, team, extras.capSettings) / 1_000_000).toFixed(1)}M</p>}
      <div className="arena-mode-grid">{links.map(link => <button className="arena-row" key={link.tab} onClick={() => onGo(link.tab)}>
        <PixelIcon name={link.icon} size={16} />{link.label}
      </button>)}</div>
    </>}
    {team && shown === 'gm' && <>
      <GmPlanning league={league} extras={extras} team={team} onChange={onExtras} />
      <DynastyDesk league={league} extras={extras} teamId={team.teamId} onExtras={onExtras} onGo={tab => onGo(tab as Tab)} />
    </>}
    {team && shown === 'coach' && <LineupPresets key={team.teamId} team={team} league={league} onChange={onChange} />}
    {shown === 'gm' && children}
  </section>;
}

function UniverseSearch({ league, extras, onPlayer, onTeam }: { league: League; extras: GMLeagueExtras; onPlayer: (id: string) => void; onTeam: (id: string) => void }) {
  const [input, setInput] = useState('');
  const query = useDeferredValue(input.trim().toLowerCase());
  const names = useMemo(() => new Map(league.teams.map(team => [team.teamId, team.name])), [league.teams]);
  const results = useMemo(() => {
    if (query.length < 2) return [];
    const items: { key: string; text: string; teamId?: string; playerId?: string }[] = [
      ...league.teams.flatMap(team => [{ key: `team:${team.teamId}`, text: team.name, teamId: team.teamId },
        ...team.seasons.map(player => ({ key: `player:${player.playerId}`, text: `${player.playerId} · ${team.name}`, playerId: player.playerId }))]),
      ...(league.retiredPlayers ?? []).map(player => ({ key: `retired:${player.playerId}`, text: `${player.playerId} · Retired · ${player.finalTeamName}`, playerId: player.playerId })),
      ...(extras.futurePicks ?? []).map(pick => ({ key: `pick:${pick.id}`, text: `${pick.year} Round ${pick.round} · ${names.get(pick.originalTeamId)} → ${names.get(pick.currentOwnerTeamId)}${pick.protection ? ` · ${pick.protection.label}` : ''}` })),
    ];
    return items.filter(item => item.text.toLowerCase().includes(query)).slice(0, 25);
  }, [query, league.teams, league.retiredPlayers, extras.futurePicks, names]);
  return <section aria-label="Universe search">
    <label>Search this league <input type="search" value={input} onChange={e => setInput(e.target.value)} placeholder="Player, team, or draft pick" /></label>
    {query.length >= 2 && (results.length ? <ul>{results.map(item => <li key={item.key}>{item.playerId
      ? <button className="link-button" onClick={() => onPlayer(item.playerId!)}>{item.text}</button>
      : item.teamId ? <button className="link-button" onClick={() => onTeam(item.teamId!)}>{item.text}</button> : item.text}</li>)}</ul> : <p>No matches.</p>)}
  </section>;
}

function GmPlanning({ league, extras, team, onChange }: { league: League; extras: GMLeagueExtras; team: LeagueTeam; onChange: (extras: GMLeagueExtras) => void }) {
  const [kind, setKind] = useState<'draft' | 'free'>('draft');
  const [selected, setSelected] = useState<string[]>([]);
  const record = computeStandings(league).find(row => row.teamId === team.teamId);
  const budget = computeTeamFinances(team, extras.contracts, extras.capSettings, league.rulesSettings, record?.winPct, league.owner?.fans);
  const owner = league.owner?.teamId === team.teamId ? league.owner : undefined;
  const picks = (extras.futurePicks ?? []).filter(pick => (pick.currentOwnerTeamId !== pick.originalTeamId || pick.swapTo)
    && [pick.currentOwnerTeamId, pick.originalTeamId, pick.swapTo].includes(team.teamId));
  const targets = kind === 'draft' ? extras.draftClass.map(p => p.trueSeason) : extras.freeAgents;
  const shortlist = new Set(extras.watchList ?? []);
  const rows = [...targets].sort((a, b) => Number(shortlist.has(b.playerId)) - Number(shortlist.has(a.playerId)) || calculateOverall(b) - calculateOverall(a)).slice(0, 40);
  const save = (remove: boolean) => {
    const current = new Set(extras.watchList ?? []);
    selected.forEach(id => { if (remove) current.delete(id); else current.add(id); });
    onChange({ ...extras, watchList: [...current] });
    setSelected([]);
  };
  return <>
    <details className="franchise-disclosure"><summary>Owner budget and cap</summary>
      <p>{budget.financialHealth} · {Math.round(budget.spendingWillingness)}% spending willingness{owner && ` · ${owner.budget} budget · ${shortMoney(owner.cash)} cash`}</p>
      <p>Payroll {shortMoney(budget.payroll)} · Salary cap {shortMoney(extras.capSettings.salaryCap)} · Tax line {shortMoney(extras.capSettings.luxuryTaxLine)}</p>
      <p>Annual operations {shortMoney(budget.expenseSpend)} · Projected operating income {shortMoney(budget.operatingIncome)}</p>
    </details>
    <details className="franchise-disclosure"><summary>Pick obligations ({picks.length})</summary>
      {picks.length ? <ul>{picks.map(pick => <li key={pick.id}>
        {pick.year} Round {pick.round} · {league.teams.find(t => t.teamId === pick.originalTeamId)?.name ?? pick.originalTeamId} {pick.swapTo ? 'may be swapped by' : '→'} {league.teams.find(t => t.teamId === (pick.swapTo ?? pick.currentOwnerTeamId))?.name ?? pick.currentOwnerTeamId}
        {pick.rolledFrom && ` · Rolled from ${pick.rolledFrom}`}{pick.protection && ` · ${pick.protection.label}. If protected, rolls to ${pick.year + 1} (${loosenedProtection(pick.protection)?.label ?? 'unprotected'}).`}
      </li>)}</ul> : <p>No outstanding picks owed by or to this team.</p>}
    </details>
    <details className="franchise-disclosure"><summary>Prospect and free-agent shortlist</summary>
      <label>Pool <select value={kind} onChange={e => { setKind(e.target.value as typeof kind); setSelected([]); }}><option value="draft">Draft prospects</option><option value="free">Free agents</option></select></label>
      <button type="button" disabled={!selected.length} onClick={() => save(false)}>Add selected</button>
      <button type="button" disabled={!selected.length} onClick={() => save(true)}>Remove selected</button>
      <ul>{rows.map(p => <li key={p.playerId}><label><input type="checkbox" checked={selected.includes(p.playerId)}
        onChange={e => setSelected(e.target.checked ? [...selected, p.playerId] : selected.filter(id => id !== p.playerId))} />{p.playerId}{shortlist.has(p.playerId) ? ' · Shortlisted' : ''}</label></li>)}</ul>
      {!rows.length && <p>No players in this pool yet.</p>}
    </details>
  </>;
}

function LineupPresets({ team, league, onChange }: { team: LeagueTeam; league: League; onChange: (update: (value: League) => League) => void }) {
  const [name, setName] = useState('');
  const [result, setResult] = useState('');
  const presets = team.lineupPresets ?? [];
  const checkpoint = `${league.season}:${league.seasonPhase}:${league.calendarRound}:${league.calendarDate}:${team.seasons.reduce((total, player) => total + (player.seasonStats?.gamesPlayed ?? 0), 0)}`;
  const undo = team.rotationUndo?.at === checkpoint ? team.rotationUndo.rotation : undefined;
  const update = (patch: (value: LeagueTeam) => LeagueTeam) => onChange(current => ({
    ...current, teams: current.teams.map(value => value.teamId === team.teamId ? patch(value) : value),
  }));
  const apply = (rotation: Rotation50, undoing = false) => {
    try {
      validateRotation50(team, rotation);
      update(current => ({
        ...current, rotationUndo: undoing ? undefined : { at: checkpoint, rotation: initialRotation50(current) },
        rotationOrder: [...rotation.starters, ...current.seasons.map(p => p.playerId).filter(id => !rotation.starters.includes(id))],
        seasons: current.seasons.map(player => ({ ...player, rotationRole: rotation.starters.includes(player.playerId) ? 'starter' : 'bench',
          minutes: { ...player.minutes, mode: 'TARGET', target: rotation.minutes[player.playerId] ?? player.minutes.target } })),
      }));
      setResult(undoing ? 'Previous rotation restored.' : 'Rotation applied.');
    } catch (error) { setResult(error instanceof Error ? error.message : 'Could not apply rotation.'); }
  };
  const trial = (rotation: Rotation50) => {
    const opponent = league.teams.find(candidate => candidate.teamId !== team.teamId && candidate.seasons.length >= 5);
    if (!opponent) return;
    try {
      const comparison = { league, teamId: team.teamId, opponentId: opponent.teamId, a: initialRotation50(team), b: rotation, games: 1, seed: league.settings.seed ?? 1 };
      const current = lineupTestGame50(comparison, 'a', 0);
      const proposed = lineupTestGame50(comparison, 'b', 0);
      setResult(`Trial vs ${opponent.name} · Current ${current.points}–${current.allowed} · Preset ${proposed.points}–${proposed.allowed}. No standings or stats affected.`);
    } catch (error) { setResult(error instanceof Error ? error.message : 'Could not run preseason trial.'); }
  };
  return <details className="franchise-disclosure"><summary>Lineup presets and preseason trials</summary>
    <form onSubmit={event => { event.preventDefault(); const label = name.trim(); if (!label) return;
      const rotation = initialRotation50(team);
      try { validateRotation50(team, rotation); }
      catch (error) { setResult(error instanceof Error ? error.message : 'Rotation is incomplete.'); return; }
      update(value => ({ ...value, lineupPresets: [{ name: label, rotation }, ...(value.lineupPresets ?? []).filter(preset => preset.name !== label)].slice(0, 12) }));
      setName('');
    }}><label>Preset name <input value={name} maxLength={40} onChange={e => setName(e.target.value)} /></label><button disabled={!name.trim()}>Save current rotation</button></form>
    <ul>{presets.map(preset => <li key={preset.name}>{preset.name} <button onClick={() => apply(preset.rotation)}>Apply</button>
      <button onClick={() => trial(preset.rotation)}>Run trial</button>
      <button onClick={() => update(value => ({ ...value, lineupPresets: value.lineupPresets?.filter(row => row.name !== preset.name) }))}>Remove</button></li>)}</ul>
    {undo && <button onClick={() => apply(undo, true)}>Undo lineup change</button>}
    {result && <p role="status">{result}</p>}
  </details>;
}
