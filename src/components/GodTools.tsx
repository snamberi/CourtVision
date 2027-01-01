import { lazy, Suspense, useId, useMemo, useState, type ReactNode } from 'react';
import type { League } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import type { GameResult } from '../simulation/boxscore';
import { awardOptions, computeSeasonAwards } from '../simulation/awards';
import { awardDefinitions, editAwardHistory, readAwardWinners } from '../simulation/awardStudio';
import { formatSeason } from '../simulation/calendar';
import { calculateOverall, displayOverall } from '../simulation/engine/overall';
import { nextGameFor, seasonGames } from '../simulation/pregame';
import type { NextResult } from '../simulation/forcedGame';
import { INJURY_LENGTHS, editBoxScore, editedResult, editsForScore, godModeOn, healPlayers, injurePlayer, setFollow, setNextResult, teamOfPlayer, type EditableStat, type LineEdits } from '../simulation/godTools';
import { plural } from '../lib/humanize';
import { Fold, FoldList } from './page/Fold';
import { PixelIcon } from './PixelIcon';
import { formatDraftYear } from '../simulation/calendar';
import { draftOnNow, waitingFor } from '../simulation/godDraft';
import './godTools.css';

// The makers come with the god mode page only: this file's buttons are on every team's and player's page.
const MakePlayer = lazy(() => import('./god/MakePlayer').then(m => ({ default: m.MakePlayer })));
const ProspectTools = lazy(() => import('./god/DraftEditor').then(m => ({ default: m.ProspectTools })));
const DraftEditor = lazy(() => import('./god/DraftEditor').then(m => ({ default: m.DraftEditor })));

type Toast = (text: string, tone?: 'success' | 'error' | 'info') => void;
const say = (e: unknown) => e instanceof Error ? e.message : String(e);

/** Everyone in the league, best first, as suggestions for a name box. */
function PlayerNames({ id, league, extras }: { id: string; league: League; extras: GMLeagueExtras }) {
  const all = useMemo(() => [...league.teams.flatMap(t => t.seasons.map(p => ({ p, team: t.name }))), ...extras.freeAgents.map(p => ({ p, team: 'Free agent' }))].sort((a, b) => calculateOverall(b.p) - calculateOverall(a.p)), [league.teams, extras.freeAgents]);
  return <datalist id={id}>{all.map(({ p, team }) => <option key={p.playerId} value={p.playerId}>{team} · {displayOverall(p)} OVR</option>)}</datalist>;
}
function Row({ children }: { children: ReactNode }) { return <div className="god-row">{children}</div>; }

/* ------------------------------------------------------------ on a team's page */

interface TeamActions { onMakePlayer?: (teamId: string) => void; league: League; teamId: string; controlledTeamId: string | null; onLeague: (league: League) => void; onTakeTeam: (teamId: string) => void; onToast: Toast }

/** God mode's buttons on any team's page: run it, decide its next game, heal everyone. */
export function GodTeamActions({ league, teamId, controlledTeamId, onLeague, onTakeTeam, onToast, onMakePlayer }: TeamActions) {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!godModeOn(league) || !team) return null;
  const mine = teamId === controlledTeamId, hurt = team.seasons.filter(p => league.injuries?.[p.playerId]);
  return <section className="god-bar" aria-label="God mode for this team">
    <span className="god-tag">God mode</span>
    {mine ? <b>You run this team</b> : <button type="button" className="primary" onClick={() => onTakeTeam(teamId)}>Take control of this team</button>}
    <NextGameChoice league={league} teamId={teamId} onLeague={onLeague} />
    {onMakePlayer && <button type="button" onClick={() => onMakePlayer(teamId)}>Make a player for this team</button>}
    {hurt.length > 0 && <button type="button" onClick={() => { onLeague(healPlayers(league, hurt.map(p => p.playerId))); onToast(`${plural(hurt.length, 'player')} healed.`, 'success'); }}>Heal {hurt.length === 1 ? hurt[0].playerId : `all ${hurt.length} injured`}</button>}
  </section>;
}

/** Let the next game play out, or decide it now. */
function NextGameChoice({ league, teamId, onLeague }: { league: League; teamId: string; onLeague: (league: League) => void }) {
  const asked = league.god?.next?.[teamId] ?? null;
  const options: { id: NextResult | null; label: string }[] = [{ id: null, label: 'Play it fair' }, { id: 'win', label: 'Win it' }, { id: 'loss', label: 'Lose it' }];
  return <span className="god-next" role="radiogroup" aria-label="Next game"><em>Next game</em>{options.map(o => <button key={o.label} type="button" role="radio" aria-checked={asked === o.id} onClick={() => onLeague(setNextResult(league, teamId, o.id))}>{o.label}</button>)}</span>;
}

/* ------------------------------------------------------------ on a player's page */

interface PlayerActions { league: League; playerId: string; onLeague: (league: League) => void; onToast: Toast }

/** God mode's buttons on any player's page: follow, heal, injure. */
export function GodPlayerActions({ league, playerId, onLeague, onToast }: PlayerActions) {
  const [games, setGames] = useState(7);
  const team = teamOfPlayer(league, playerId);
  if (!godModeOn(league) || !team) return null;
  const following = league.god?.follow === playerId, injury = league.injuries?.[playerId];
  return <section className="god-bar" aria-label="God mode for this player">
    <span className="god-tag">God mode</span>
    <button type="button" className={following ? '' : 'primary'} aria-pressed={following} onClick={() => { onLeague(setFollow(league, following ? null : playerId)); onToast(following ? `You stopped following ${playerId}.` : `You follow ${playerId} now. You're the GM of whichever team ${playerId} plays for.`, 'success'); }}>{following ? 'Stop following' : 'Follow: be GM of every team this player joins'}</button>
    {injury ? <button type="button" onClick={() => { onLeague(healPlayers(league, [playerId])); onToast(`${playerId} is healthy.`, 'success'); }}>Heal ({plural(injury.gamesRemaining, 'game')} left)</button>
      : <Row><label>Injured for <select value={games} onChange={e => setGames(Number(e.target.value))}>{INJURY_LENGTHS.map(l => <option key={l.games} value={l.games}>{l.label}</option>)}</select></label>
        <button type="button" onClick={() => { onLeague(injurePlayer(league, playerId, games)); onToast(`${playerId} is out for ${plural(games, 'game')}.`, 'info'); }}>Injure</button></Row>}
  </section>;
}

/* ------------------------------------------------------------ the god mode page */

interface PanelProps {
  league: League; extras: GMLeagueExtras; controlledTeamId: string | null;
  onChange: (league: League, extras: GMLeagueExtras) => void; onTakeTeam: (teamId: string) => void; onOpenGame: (gameId: string) => void; onOpenPlayer: (playerId: string) => void; onToast: Toast;
  /** A tool to open on, when another page sent you here. */ focus?: GodFocus | null;
}
export interface GodFocus { tool: 'player' | 'prospect' | 'draft'; teamId?: string }

/** Every god mode tool in one place, on the God mode page. */
export function GodPanel({ league, extras, controlledTeamId, onChange, onTakeTeam, onOpenGame, onOpenPlayer, onToast, focus }: PanelProps) {
  const names = useId();
  const [target, setTarget] = useState(''), [follow, setFollowName] = useState(''), [hurt, setHurt] = useState(''), [games, setGames] = useState(7), [nextTeam, setNextTeam] = useState(controlledTeamId ?? league.teams[0]?.teamId ?? '');
  if (!godModeOn(league)) return league.online ? <p className="hint-text">Online leagues have other GMs in them, so god mode's tools stay off here.</p> : null;
  const set = (next: League) => onChange(next, extras), make = { league, extras, controlledTeamId, onChange, onOpenPlayer, onToast }, waiting = waitingFor(extras).length;
  const team = (id: string | null | undefined) => league.teams.find(t => t.teamId === id);
  const followed = league.god?.follow, his = teamOfPlayer(league, followed);
  const inLeague = (id: string) => !!teamOfPlayer(league, id);
  const injured = Object.values(league.injuries ?? {}).sort((a, b) => Number(b.teamId === controlledTeamId) - Number(a.teamId === controlledTeamId) || b.gamesRemaining - a.gamesRemaining);
  const mine = injured.filter(i => i.teamId === controlledTeamId);
  const heal = (ids: string[], line: string) => { set(healPlayers(league, ids)); onToast(line, 'success'); };
  const decided = Object.entries(league.god?.next ?? {});
  const next = nextGameFor(league, nextTeam, league.playoffBracket ?? null);
  const recent = seasonGames(league, nextTeam, null, 6).filter(g => g.gameId).reverse();
  return <section className="god-panel" aria-label="God mode tools">
    <PlayerNames id={names} league={league} extras={extras} />
    <FoldList label="God mode tools">
      <Fold title="Take control of a team" icon="owner" note={controlledTeamId ? `You run ${team(controlledTeamId)?.name}` : 'You run no team'} open>
        <p>You become its GM today. The team you leave goes back to the AI.</p>
        <Row><label>Team <select value={target} onChange={e => setTarget(e.target.value)}><option value="">Choose…</option>{league.teams.filter(t => t.teamId !== controlledTeamId).map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}</select></label>
          <button type="button" className="primary" disabled={!target} onClick={() => { onTakeTeam(target); setTarget(''); }}>Take control</button></Row>
      </Fold>
      <Fold title="Follow a player" icon="jersey" note={followed ? `${followed}, ${his?.name ?? 'a free agent for now'}` : 'Nobody'} open={!!followed}>
        <p>When the player is traded or signs somewhere else, you become that team's GM the same day. During free agency you stay where you are.</p>
        {followed && <Row><b>{followed}</b><button type="button" onClick={() => set(setFollow(league, null))}>Stop following</button></Row>}
        <Row><label>Player <input list={names} value={follow} placeholder="Type a name" onChange={e => setFollowName(e.target.value)} /></label>
          <button type="button" className="primary" disabled={!inLeague(follow) || follow === followed} onClick={() => { set(setFollow(league, follow)); onToast(`You follow ${follow} now.`, 'success'); setFollowName(''); }}>Follow</button></Row>
      </Fold>
      <Fold title="Make a player" icon="forge" note="For any team, or free agency" open={focus?.tool === 'player'}>
        <Suspense fallback={null}><MakePlayer kind="player" teamId={focus?.teamId} {...make} /></Suspense></Fold>
      <Fold title="Make a prospect" icon="college" note={waiting ? `${plural(waiting, 'prospect')} waiting for a later draft` : 'For this year’s draft, or a later one'} open={focus?.tool === 'prospect'}>
        <Suspense fallback={null}><ProspectTools {...make} /></Suspense></Fold>
      <Fold title="Edit the draft" icon="podium" note={`The ${formatDraftYear(draftOnNow(league, extras))} prospects and the pick order`} open={focus?.tool === 'draft'}>
        <Suspense fallback={null}><DraftEditor {...make} /></Suspense></Fold>
      <Fold title="Decide the next game" icon="whistle" note={decided.length ? decided.map(([id, r]) => `${team(id)?.name}: ${r === 'win' ? 'win' : 'loss'}`).join(', ') : 'Everything is played fair'}>
        <p>The game is still played, with a real box score. It just ends the way you say.</p>
        <Row><label>Team <select value={nextTeam} onChange={e => setNextTeam(e.target.value)}>{league.teams.map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}</select></label>
          <NextGameChoice league={league} teamId={nextTeam} onLeague={set} /></Row>
        <p className="hint-text">{next ? `${team(next.awayTeamId)?.name} at ${team(next.homeTeamId)?.name}` : 'No game is waiting right now. Your choice keeps for the next one.'}</p>
      </Fold>
      <Fold title="Heal and injure" icon="bag" note={injured.length ? `${injured.length} hurt in the league, ${mine.length} on your team` : 'Everyone is healthy'}>
        <Row>{mine.length > 0 && <button type="button" className="primary" onClick={() => heal(mine.map(i => i.playerId), 'Your whole team is healthy.')}>Heal my team</button>}
          {injured.length > 0 && <button type="button" onClick={() => heal(injured.map(i => i.playerId), 'The whole league is healthy.')}>Heal everyone in the league</button>}</Row>
        {injured.length > 0 && <ul className="god-list">{injured.slice(0, 12).map(i => <li key={i.playerId}><b>{i.playerId}</b><small>{team(i.teamId)?.name}, {plural(i.gamesRemaining, 'game')} left</small><button type="button" onClick={() => heal([i.playerId], `${i.playerId} is healthy.`)}>Heal</button></li>)}</ul>}
        <Row><label>Player <input list={names} value={hurt} placeholder="Type a name" onChange={e => setHurt(e.target.value)} /></label>
          <label>Out for <select value={games} onChange={e => setGames(Number(e.target.value))}>{INJURY_LENGTHS.map(l => <option key={l.games} value={l.games}>{l.label}</option>)}</select></label>
          <button type="button" disabled={!inLeague(hurt)} onClick={() => { set(injurePlayer(league, hurt, games)); onToast(`${hurt} is out for ${plural(games, 'game')}.`, 'info'); setHurt(''); }}>Injure</button></Row>
      </Fold>
      <Fold title="Change an award winner" icon="podium" note="Any award, this season or an old one"><AwardWinnerEditor league={league} extras={extras} names={names} onLeague={set} onToast={onToast} /></Fold>
      <Fold title="Change a box score" icon="receipt" note="Points, stats and the final score">
        <p>Open a game and press Edit box score. Records, season stats and the standings follow the new numbers.</p>
        <Row><label>Team <select value={nextTeam} onChange={e => setNextTeam(e.target.value)}>{league.teams.map(t => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}</select></label></Row>
        {recent.length ? <ul className="god-list">{recent.map(g => <li key={g.gameId}><b>{team(g.awayTeamId)?.name} {g.awayScore}, {team(g.homeTeamId)?.name} {g.homeScore}</b><small>{g.won ? 'Won' : 'Lost'}</small><button type="button" onClick={() => onOpenGame(g.gameId!)}>Open</button></li>)}</ul> : <p className="hint-text">No games played yet this season.</p>}
      </Fold>
    </FoldList>
    <p className="hint-text">This league doesn't count for the boards, achievements, daily goals, cards or coins, and that stays so if you turn god mode off again. Its games are played exactly like a normal league's.</p>
  </section>;
}

/** Pick a season, an award and a name. The Award Studio further down does the rest: joint winners, new awards, artwork. */
function AwardWinnerEditor({ league, extras, names, onLeague, onToast }: { league: League; extras: GMLeagueExtras; names: string; onLeague: (league: League) => void; onToast: Toast }) {
  const seasons = [league.season ?? '', ...[...(league.franchiseHistory ?? [])].reverse().map(r => r.season)].filter((s, i, all) => s && all.indexOf(s) === i);
  const [season, setSeason] = useState(seasons[1] ?? seasons[0] ?? ''), [id, setId] = useState('mvp'), [winner, setWinner] = useState('');
  const options = awardDefinitions(league).filter(d => d.enabled && !['pow', 'pom', 'allStar'].includes(d.id));
  const award = options.find(d => d.id === id) ?? options[0];
  const record = league.franchiseHistory?.find(r => r.season === season);
  const live = useMemo(() => season === league.season ? computeSeasonAwards(league, awardOptions(league.awardSettings)) : null, [season, league]);
  const now = league.awardStudio?.history[season]?.[award.id] ?? readAwardWinners(award.id, record?.fullAwards ?? live, record);
  const isTeam = award.kind === 'team', many = /^(all)/.test(award.id);
  const teams = [...new Map([...league.teams.map(t => [t.teamId, t.name] as const), ...(record?.teamSeasons ?? []).map(t => [t.teamId, t.teamName] as const)])];
  const name = (w: { playerId: string; teamId: string | null }) => isTeam ? teams.find(([t]) => t === (w.teamId ?? w.playerId))?.[1] ?? w.playerId : w.playerId;
  const known = isTeam ? teams.some(([t]) => t === winner) : !!winner.trim() && (!!teamOfPlayer(league, winner) || extras.freeAgents.some(p => p.playerId === winner) || !!league.retiredPlayers?.some(p => p.playerId === winner) || !!record?.teamSeasons?.some(t => t.roster.some(p => p.playerId === winner)));
  const give = () => {
    // The team of that season, so the trophy hangs in the right place.
    const club = isTeam ? winner : record?.teamSeasons?.find(t => t.roster.some(p => p.playerId === winner))?.teamId ?? teamOfPlayer(league, winner)?.teamId ?? null;
    const entry = { playerId: winner, teamId: club, teamName: teams.find(([t]) => t === club)?.[1] ?? '', score: 0, ...(award.id === 'coy' ? { coachName: league.teams.find(t => t.teamId === winner)?.coachIdentity?.coachId } : {}) };
    try {
      onLeague(editAwardHistory(league, season, award.id, many ? [...now.slice(0, 4), entry] : [entry]));
      onToast(`${award.name}, ${formatSeason(season)}: ${name(entry)}.`, 'success'); setWinner('');
    } catch (e) { onToast(say(e), 'error'); }
  };
  return <>
    <Row><label>Season <select value={season} onChange={e => setSeason(e.target.value)}>{seasons.map(s => <option key={s} value={s}>{formatSeason(s)}{s === league.season ? ' (now)' : ''}</option>)}</select></label>
      <label>Award <select value={award.id} onChange={e => { setId(e.target.value); setWinner(''); }}>{options.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label></Row>
    <p>{now.length ? <>{season === league.season && !league.awardStudio?.history[season]?.[award.id] ? 'Leading now: ' : 'Winner: '}<b>{now.slice(0, many ? 5 : 3).map(name).join(', ')}</b></> : 'Nobody has it yet.'}</p>
    <Row>{isTeam ? <label>New winner <select value={winner} onChange={e => setWinner(e.target.value)}><option value="">Choose…</option>{teams.map(([t, n]) => <option key={t} value={t}>{n}</option>)}</select></label>
      : <label>New winner <input list={names} value={winner} placeholder="Type a name" onChange={e => setWinner(e.target.value)} /></label>}
      <button type="button" className="primary" disabled={!known} onClick={give}>{many ? 'Add to the team' : 'Give it'}</button></Row>
    {many && <p className="hint-text">These teams hold five: the new name takes the last spot.</p>}
  </>;
}

/* ------------------------------------------------------------ a game's box score */

const COLUMNS: { key: EditableStat; label: string; name: string }[] = [
  { key: 'points', label: 'PTS', name: 'points' }, { key: 'oreb', label: 'OREB', name: 'offensive rebounds' }, { key: 'dreb', label: 'DREB', name: 'defensive rebounds' }, { key: 'ast', label: 'AST', name: 'assists' },
  { key: 'stl', label: 'STL', name: 'steals' }, { key: 'blk', label: 'BLK', name: 'blocks' }, { key: 'tov', label: 'TO', name: 'turnovers' }, { key: 'pf', label: 'PF', name: 'fouls' },
  { key: 'fgm', label: 'FGM', name: 'shots made' }, { key: 'fga', label: 'FGA', name: 'shots taken' }, { key: 'tpm', label: '3PM', name: 'threes made' }, { key: 'tpa', label: '3PA', name: 'threes taken' }, { key: 'ftm', label: 'FTM', name: 'free throws made' }, { key: 'fta', label: 'FTA', name: 'free throws taken' }, { key: 'minutes', label: 'MIN', name: 'minutes' },
];
const SHOTS = new Set<EditableStat>(['fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta']);

/** God mode, on a finished game: type over any number, or set the final score and let the points share themselves out. */
export function BoxScoreEditor({ league, extras, gameId, result, onSave, onToast }: { league: League; extras: GMLeagueExtras; gameId: string; result: GameResult; onSave: (league: League, extras: GMLeagueExtras) => void; onToast: Toast }) {
  const [open, setOpen] = useState(false), [side, setSide] = useState<'home' | 'away'>('home'), [edits, setEdits] = useState<LineEdits>({});
  const [score, setScore] = useState<{ home: string; away: string }>({ home: String(result.homeScore), away: String(result.awayScore) });
  if (!godModeOn(league)) return null;
  if (!open) return <div className="god-bar"><span className="god-tag">God mode</span><button type="button" onClick={() => setOpen(true)}><PixelIcon name="settings" size={14} /> Edit box score</button></div>;
  const after = editedResult(result, edits), box = side === 'home' ? after.homeBox : after.awayBox;
  const name = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id;
  const level = after.homeScore === after.awayScore, changed = Object.keys(edits).length > 0;
  const type = (playerId: string, key: EditableStat, text: string) => setEdits(all => {
    const { [playerId]: his = {}, ...others } = all, mine = { ...his };
    if (text.trim() === '' || !Number.isFinite(Number(text))) delete mine[key]; else mine[key] = Number(text);
    // Points and shots say the same thing twice: the last one typed is the one that counts.
    if (key === 'points') for (const k of SHOTS) delete mine[k]; else if (SHOTS.has(key)) delete mine.points;
    return Object.keys(mine).length ? { ...others, [playerId]: mine } : others;
  });
  const close = () => { setEdits({}); setOpen(false); };
  const setFinal = () => { const home = Number(score.home), away = Number(score.away); if (Number.isFinite(home) && Number.isFinite(away)) setEdits(all => ({ ...all, ...editsForScore(after, home, away) })); };
  const save = () => {
    try { const done = editBoxScore(league, extras, gameId, edits); onSave(done.league, done.extras); onToast('Box score changed. Records, season stats and the standings follow it.', 'success'); close(); }
    catch (e) { onToast(say(e), 'error'); }
  };
  const players = Object.values(box.players).sort((a, b) => b.minutes - a.minutes);
  return <section className="god-box" aria-label="Edit box score">
    <header><span className="god-tag">God mode</span><h3>Edit box score</h3><output aria-live="polite">{name(after.awayTeamId)} <b>{after.awayScore}</b>, {name(after.homeTeamId)} <b>{after.homeScore}</b></output></header>
    <Row><label>{name(result.awayTeamId)} <input type="number" min={0} max={400} value={score.away} onChange={e => setScore(s => ({ ...s, away: e.target.value }))} /></label>
      <label>{name(result.homeTeamId)} <input type="number" min={0} max={400} value={score.home} onChange={e => setScore(s => ({ ...s, home: e.target.value }))} /></label>
      <button type="button" onClick={setFinal}>Set this final score</button></Row>
    <div className="god-next" role="radiogroup" aria-label="Team">{(['away', 'home'] as const).map(s => <button key={s} type="button" role="radio" aria-checked={side === s} onClick={() => setSide(s)}>{name(s === 'home' ? result.homeTeamId : result.awayTeamId)}</button>)}</div>
    <div className="god-box-scroll"><table><thead><tr><th scope="col">Player</th>{COLUMNS.map(c => <th key={c.key} scope="col" title={c.name}>{c.label}</th>)}</tr></thead>
      <tbody>{players.map(l => <tr key={l.playerId}><th scope="row">{l.playerId}</th>{COLUMNS.map(c => <td key={c.key}><input type="number" inputMode="numeric" min={0} aria-label={`${l.playerId}, ${c.name}`} className={edits[l.playerId]?.[c.key] !== undefined ? 'typed' : ''}
        value={edits[l.playerId]?.[c.key] ?? (c.key === 'minutes' ? Math.round(l.minutes * 10) / 10 : l[c.key])} onChange={e => type(l.playerId, c.key, e.target.value)} /></td>)}</tr>)}</tbody></table></div>
    {level && <p role="alert">A game can't end level. Give one team another point.</p>}
    <p className="hint-text">Points follow the shots, and shots follow the points. The game's replay goes away once you save, because it would show the old game.</p>
    <Row><button type="button" className="primary" disabled={!changed || level} onClick={save}>Save this box score</button><button type="button" onClick={close}>Cancel</button></Row>
  </section>;
}
