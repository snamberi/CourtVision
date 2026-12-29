import { Tip } from './page/Tip';
import { PixelBall } from './PixelIcon';
import { memo, useMemo, useState } from 'react';
import type { LiveTeam } from '../simulation/liveBox';
import type { Highlight } from '../simulation/highlights';
import { HIGHLIGHT_LABEL, HIGHLIGHT_MIN, formatGameClock } from '../simulation/highlights';
import { TIMEOUTS_PER_GAME, MOMENTUM_RUN, type LiveCoachingCommand, type LiveDefense, type LivePace } from '../simulation/engine/game';
import type { LastShotType } from '../simulation/engine/possession';
import type { PlayerSeason } from '../simulation/types';
import { primaryPosition } from '../simulation/teamStatus';
import { foulTroubleAt } from '../simulation/coachMoments';

const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const shortName = (id: string) => { const parts = id.split(/\s+/); return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : id; };

function TeamTable({ team, name, foulLimit }: { team: LiveTeam; name: string; foulLimit: number }) {
  const bonus = team.teamFouls >= 5;
  return <div className="live-box-team">
    <div className="live-box-head"><strong>{name}</strong><span>{team.points} PTS</span>
      <span className={bonus ? 'live-box-bonus' : ''}>TEAM FOULS {team.teamFouls}{bonus ? ' · BONUS' : ''}</span>
      <span>TIMEOUTS {Math.max(0, TIMEOUTS_PER_GAME - team.timeoutsUsed)}</span></div>
    <div className="live-box-scroll"><table className="live-box-table">
      <thead><tr><th className="col-name">Player</th><th>MIN</th><th>PTS</th><th>FG</th><th>3P</th><th>FT</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TO</th><th>PF</th><th>+/-</th></tr></thead>
      <tbody>{team.lines.map(l => <tr key={l.playerId} className={l.onCourt ? 'on-court' : l.seconds === 0 ? 'dnp' : ''}>
        <td className="col-name"><span className="live-dot" aria-label={l.onCourt ? 'On court' : undefined}>{l.onCourt ? '●' : ''}</span>{shortName(l.playerId)}</td>
        <td>{l.seconds ? mmss(l.seconds) : '—'}</td><td><b>{l.pts}</b></td><td>{l.fgm}-{l.fga}</td><td>{l.tpm}-{l.tpa}</td><td>{l.ftm}-{l.fta}</td>
        <td>{l.oreb + l.dreb}</td><td>{l.ast}</td><td>{l.stl}</td><td>{l.blk}</td><td>{l.tov}</td>
        <td className={l.pf >= foulLimit - 1 ? 'foul-trouble' : ''}>{l.pf}</td><td>{l.pm > 0 ? `+${l.pm}` : l.pm}</td></tr>)}</tbody>
    </table></div>
  </div>;
}
/** The final buzzer's card: the best line of the game (by Game Score). */
export function PlayerOfGameCard({ pick, teamName }: { pick: import('../simulation/playerOfGame').PlayerOfGame; teamName: string }) {
  return <aside className="watch-player-of-game" aria-label="Player of the game">
    <span className="pixel-eyebrow">PLAYER OF THE GAME</span>
    <strong>{pick.playerId}</strong> <small>{teamName}{pick.won ? ' · win' : ' · in a loss'}</small>
    <p>{pick.summary}</p>
  </aside>;
}

/** A thin line of the home team's live win chance, with the current number for each side. */
export const WinChanceLine = memo(function WinChanceLine({ points, homeName, awayName }: { points: number[]; homeName: string; awayName: string }) {
  if (points.length < 2) return null;
  const w = 240, h = 36, now = points[points.length - 1];
  const path = points.map((p, i) => `${(i / (points.length - 1) * w).toFixed(1)},${((1 - p) * h).toFixed(1)}`).join(' ');
  const home = Math.round(now * 100);
  return <figure className="watch-win-chance" aria-label={`Win chance: ${homeName} ${home}%, ${awayName} ${100 - home}%`}>
    <figcaption><span>{awayName} {100 - home}%</span><b>WIN CHANCE</b><span>{homeName} {home}%</span></figcaption>
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2={w} y1={h / 2} y2={h / 2} className="watch-win-mid" />
      <polyline points={path} fill="none" className="watch-win-line" />
    </svg>
  </figure>;
});

/** The final shot chart: each team's shooting by period, with the game total. */
export function ShotSplitsPanel({ rows, home, away, regulation }: { rows: import('../simulation/shotSplits').PeriodShots[]; home: { teamId: string; name: string }; away: { teamId: string; name: string }; regulation: number }) {
  const pct = (m: number, a: number) => a ? `${m}-${a} (${Math.round(m / a * 100)}%)` : '—';
  const label = (p: number) => p <= regulation ? `Q${p}` : `OT${p - regulation > 1 ? p - regulation : ''}`;
  const sum = (teamId: string) => rows.reduce((acc, r) => { const t = r.teams[teamId]; return t ? { fgm: acc.fgm + t.fgm, fga: acc.fga + t.fga, tpm: acc.tpm + t.tpm, tpa: acc.tpa + t.tpa } : acc; }, { fgm: 0, fga: 0, tpm: 0, tpa: 0 });
  return <details className="watch-shot-splits">
    <summary>Shot chart by team and period</summary>
    <div className="live-box-scroll"><table className="live-box-table">
      <thead><tr><th>Period</th><th>{away.name} FG</th><th>3P</th><th>{home.name} FG</th><th>3P</th></tr></thead>
      <tbody>{rows.map(r => { const a = r.teams[away.teamId], h = r.teams[home.teamId]; return <tr key={r.period}>
        <td>{label(r.period)}</td><td>{pct(a?.fgm ?? 0, a?.fga ?? 0)}</td><td>{pct(a?.tpm ?? 0, a?.tpa ?? 0)}</td><td>{pct(h?.fgm ?? 0, h?.fga ?? 0)}</td><td>{pct(h?.tpm ?? 0, h?.tpa ?? 0)}</td>
      </tr>; })}
      {(() => { const a = sum(away.teamId), h = sum(home.teamId); return <tr><td><b>Game</b></td><td><b>{pct(a.fgm, a.fga)}</b></td><td>{pct(a.tpm, a.tpa)}</td><td><b>{pct(h.fgm, h.fga)}</b></td><td>{pct(h.tpm, h.tpa)}</td></tr>; })()}</tbody>
    </table></div>
  </details>;
}

export const LiveBoxPanel = memo(function LiveBoxPanel({ home, away, homeName, awayName, foulLimit = 6 }: { home: LiveTeam; away: LiveTeam; homeName: string; awayName: string; foulLimit?: number }) {
  return <div className="live-box" aria-label="Live box score">
    <TeamTable team={home} name={homeName} foulLimit={foulLimit} /><TeamTable team={away} name={awayName} foulLimit={foulLimit} />
    <Tip>● on the floor now. Counts only what has been shown so far; the full box score has every stat.</Tip>
  </div>;
});

export interface CoachingProps {
  teamId: string;
  teamName: string;
  roster: PlayerSeason[];
  commands: LiveCoachingCommand[];
  onCommand: (command: LiveCoachingCommand) => string | null;
  /** Open on the Coach tab ("Coach Next Game"); otherwise the tab waits until you take over. */
  openCoach?: boolean;
}
const DEFENSES: { id: LiveDefense; label: string }[] = [
  { id: 'man', label: 'Man-to-man' }, { id: 'switch', label: 'Switch everything' }, { id: 'drop', label: 'Drop coverage' },
  { id: 'zone', label: 'Zone' }, { id: 'pressure', label: 'Full-court pressure' },
];
const PLAYS: { id: 'motion' | 'pnr' | 'iso' | 'post' | 'threes'; label: string; focus?: boolean }[] = [
  { id: 'motion', label: 'Motion (our normal offense)' }, { id: 'pnr', label: 'Pick-and-roll' }, { id: 'iso', label: 'Isolation for…', focus: true },
  { id: 'post', label: 'Post-up for…', focus: true }, { id: 'threes', label: 'Hunt threes' },
];
const SHOTS: { id: LastShotType; label: string }[] = [{ id: 'three', label: 'Three-pointer' }, { id: 'drive', label: 'Drive to the rim' }, { id: 'mid', label: 'Pull-up jumper' }, { id: 'post', label: 'Post-up' }];
function describeCommand(c: LiveCoachingCommand): string {
  switch (c.kind) {
    case 'timeout': return 'Timeout';
    case 'pace': return `Pace → ${c.pace}`;
    case 'defense': return `Defense → ${c.defense}`;
    case 'lineup': return `Lineup → ${c.lineup.map(shortName).join(', ')}`;
    case 'play': return `Play → ${PLAYS.find(p => p.id === c.play)?.label.replace('…', '')}${c.focusId ? ` ${shortName(c.focusId)}` : ''}`;
    case 'double': return `Double → ${c.target === 'none' ? 'nobody' : c.target === 'hot' ? 'the hot hand' : shortName(c.target)}`;
    case 'lastShot': return `Last shot → ${shortName(c.shooterId)}, ${SHOTS.find(s => s.id === c.shot)?.label.toLowerCase()}`;
    case 'speech': return `Halftime speech → ${c.speech}`;
  }
}
export function CoachPanel({ coaching, team, opponent, run, lastShotNow, crunchNow, callPlays, onCallPlays, crunchAt, onSkipToCrunch, onResume, atPossession, quarter = 1, regulation = 4, finished, onDecision, clockLabel }: {
  coaching: CoachingProps; team: LiveTeam; opponent?: LiveTeam; run?: { teamId: string | null; points: number }; lastShotNow?: boolean;
  /** Crunch time, your ball, and you're calling the plays yourself. */
  crunchNow?: boolean; callPlays?: boolean; onCallPlays?: (on: boolean) => void;
  /** Where crunch time starts (when it's still ahead), and the jump there. */
  crunchAt?: number; onSkipToCrunch?: () => void; onResume?: () => void;
  atPossession: number; /** The period now, for foul trouble. */ quarter?: number; regulation?: number; finished: boolean; onDecision: () => void; clockLabel: string }) {
  const [picked, setPicked] = useState<string[]>(() => team.lines.filter(l => l.onCourt).map(l => l.playerId));
  const [message, setMessage] = useState<string | null>(null);
  const mine = coaching.commands.filter(c => c.teamId === coaching.teamId);
  const timeoutsLeft = TIMEOUTS_PER_GAME - mine.filter(c => c.kind === 'timeout').length;
  const pace = ([...mine].reverse().find(c => c.kind === 'pace') as Extract<LiveCoachingCommand, { kind: 'pace' }> | undefined)?.pace ?? 'normal';
  const defense = ([...mine].reverse().find(c => c.kind === 'defense') as Extract<LiveCoachingCommand, { kind: 'defense' }> | undefined)?.defense ?? 'default';
  const lines = new Map(team.lines.map(l => [l.playerId, l]));
  const standing = <K extends LiveCoachingCommand['kind']>(kind: K) => [...mine].reverse().find(c => c.kind === kind) as Extract<LiveCoachingCommand, { kind: K }> | undefined;
  const play = standing('play'), double = standing('double');
  const onFloorLines = team.lines.filter(l => l.onCourt);
  const [focus, setFocus] = useState<string>(() => play?.focusId ?? [...onFloorLines].sort((a, b) => b.pts - a.pts)[0]?.playerId ?? '');
  const [shooter, setShooter] = useState<string>(() => [...onFloorLines].sort((a, b) => b.pts - a.pts)[0]?.playerId ?? '');
  const [shot, setShot] = useState<LastShotType>('three');
  const theirRun = run && run.teamId && run.teamId !== coaching.teamId && run.points >= MOMENTUM_RUN ? run.points : 0;
  const available = coaching.roster.filter(p => lines.has(p.playerId));
  // Foul trouble: your player on the floor with too many fouls for this point of the game, and who'd come in for him.
  const trouble = foulTroubleAt(quarter, regulation);
  const inTrouble = finished ? undefined : onFloorLines.filter(l => l.pf >= trouble && l.pf < 6).sort((a, b) => b.pf - a.pf)[0];
  const sub = inTrouble && (() => {
    const me = available.find(p => p.playerId === inTrouble.playerId), pos = me ? primaryPosition(me) : '';
    const bench = available.filter(p => { const l = lines.get(p.playerId)!; return !l.onCourt && l.pf < trouble; })
      .sort((a, b) => (+(primaryPosition(b) === pos) - +(primaryPosition(a) === pos)) || (lines.get(b.playerId)!.seconds - lines.get(a.playerId)!.seconds));
    return bench[0]?.playerId;
  })();
  const theirTrouble = finished ? undefined : (opponent?.lines ?? []).filter(l => l.onCourt && l.pf >= trouble && l.pf < 6).sort((a, b) => b.pf - a.pf)[0];
  const send = (command: LiveCoachingCommand, done: string) => {
    onDecision();
    const error = coaching.onCommand(command);
    setMessage(error ?? done);
  };
  const toggle = (id: string) => setPicked(cur => cur.includes(id) ? cur.filter(x => x !== id) : cur.length >= 5 ? cur : [...cur, id]);
  const onFloor = team.lines.filter(l => l.onCourt).map(l => l.playerId).sort().join();
  return <div className="watch-coach-panel">
    <p className="hint-text">You are coaching {coaching.teamName}. Decisions apply from the next possession; everything already shown stays exactly as it happened, and the rest of the game is re-simulated.</p>
    {finished && <p className="empty-state">The game is final. Coaching decisions are locked in.</p>}
    {theirRun > 0 && !finished && <div className="coach-alert" role="alert">They're on a {theirRun}-0 run and playing with momentum. A timeout stops it.
      <button disabled={timeoutsLeft <= 0} onClick={() => send({ kind: 'timeout', atPossession, teamId: coaching.teamId }, 'Timeout called. The run is over; your players catch their breath.')}>Call Timeout</button></div>}
    {inTrouble && <div className="coach-alert coach-foul" role="alert"><b>Foul trouble:</b> {shortName(inTrouble.playerId)} has {inTrouble.pf} fouls{quarter <= regulation ? ` in the ${['1st', '2nd', '3rd', '4th'][quarter - 1] ?? `${quarter}th`} quarter` : ' in overtime'}. One more and {inTrouble.pf >= 5 ? 'he fouls out' : 'he is in real danger'}.
      {sub && <button onClick={() => { const five = onFloorLines.map(l => l.playerId === inTrouble.playerId ? sub : l.playerId); setPicked(five); send({ kind: 'lineup', atPossession, teamId: coaching.teamId, lineup: five }, `${shortName(inTrouble.playerId)} sits; ${shortName(sub)} checks in.`); }}>Sit him · bring in {shortName(sub)}</button>}</div>}
    {theirTrouble && !inTrouble && <p className="coach-tip"><b>Their foul trouble:</b> {shortName(theirTrouble.playerId)} has {theirTrouble.pf} fouls. Attack him: a post-up or drives at him can send him to the bench.</p>}
    {onCallPlays && !finished && <div className="coach-crunch">
      <label><input type="checkbox" checked={!!callPlays} onChange={e => onCallPlays(e.target.checked)} /> <b>Play crunch time yourself</b> <small>In the last 2:00 of a game within 8, the tape stops on every one of your trips and you call the play.</small></label>
      {crunchAt != null && onSkipToCrunch && <button onClick={onSkipToCrunch}>Skip to crunch time</button>}
    </div>}
    {(lastShotNow || crunchNow) && !finished && <div className="coach-last-shot" role="group" aria-label={lastShotNow ? 'Draw up the last shot' : 'Call the play'}>
      <b><PixelBall size={16} /> {lastShotNow ? 'Your ball, game on the line. Draw up the last shot.' : `Crunch time, ${clockLabel}. Your ball: call the play.`}</b>
      <label>Shooter<select value={shooter} onChange={e => setShooter(e.target.value)}>{onFloorLines.map(l => <option key={l.playerId} value={l.playerId}>{shortName(l.playerId)} ({l.pts} pts)</option>)}</select></label>
      <label>Shot<select value={shot} onChange={e => setShot(e.target.value as LastShotType)}>{SHOTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <button className="primary" disabled={!shooter} onClick={() => send({ kind: 'lastShot', atPossession, teamId: coaching.teamId, shooterId: shooter, shot }, `Play drawn up: ${shortName(shooter)}, ${SHOTS.find(s => s.id === shot)!.label.toLowerCase()}. Press Play to run it.`)}>Run it</button>
      {crunchNow && onResume && <button onClick={() => { setMessage('Running the normal offense.'); onResume(); }}>Let the offense run</button>}
    </div>}
    <div className="coach-row">
      <button className="primary" disabled={finished || timeoutsLeft <= 0} onClick={() => send({ kind: 'timeout', atPossession, teamId: coaching.teamId }, 'Timeout called. Your players catch their breath.')}>Call Timeout ({timeoutsLeft} left)</button>
      <label>Pace<select aria-label="Pace" disabled={finished} value={pace} onChange={e => send({ kind: 'pace', atPossession, teamId: coaching.teamId, pace: e.target.value as LivePace }, `Pace set to ${e.target.value}.`)}>
        <option value="slow">Slow it down</option><option value="normal">Normal</option><option value="fast">Push the pace</option></select></label>
      <label>Defense<select aria-label="Defense" disabled={finished} value={defense} onChange={e => send({ kind: 'defense', atPossession, teamId: coaching.teamId, defense: e.target.value as LiveDefense }, `Defense switched to ${DEFENSES.find(d => d.id === e.target.value)?.label}.`)}>
        {defense === 'default' && <option value="default">Coach's game plan</option>}
        {DEFENSES.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
    </div>
    <div className="coach-row">
      <label>Play call<select aria-label="Play call" disabled={finished} value={play?.play ?? 'motion'} onChange={e => { const id = e.target.value as typeof PLAYS[number]['id']; const needs = PLAYS.find(p => p.id === id)?.focus; send({ kind: 'play', atPossession, teamId: coaching.teamId, play: id, ...(needs && focus ? { focusId: focus } : {}) }, `Play call: ${PLAYS.find(p => p.id === id)!.label.replace('…', needs ? ` ${shortName(focus)}` : '')}.`); }}>
        {PLAYS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      <label>Go-to player<select aria-label="Go-to player" disabled={finished} value={focus} onChange={e => { setFocus(e.target.value); if (play && (play.play === 'iso' || play.play === 'post')) send({ kind: 'play', atPossession, teamId: coaching.teamId, play: play.play, focusId: e.target.value }, `Now running it for ${shortName(e.target.value)}.`); }}>
        {available.map(p => <option key={p.playerId} value={p.playerId}>{shortName(p.playerId)}</option>)}</select></label>
      <label>Double-team<select aria-label="Double-team" disabled={finished} value={double?.target ?? 'none'} onChange={e => send({ kind: 'double', atPossession, teamId: coaching.teamId, target: e.target.value }, e.target.value === 'none' ? 'No more double teams.' : e.target.value === 'hot' ? 'Doubling their hot hand every time he touches it.' : `Doubling ${shortName(e.target.value)} every time he touches it.`)}>
        <option value="none">Nobody</option><option value="hot">The hot hand</option>
        {(opponent?.lines ?? []).map(l => <option key={l.playerId} value={l.playerId}>{shortName(l.playerId)} ({l.pts} pts)</option>)}</select></label>
    </div>
    <fieldset className="coach-lineup" disabled={finished}><legend>Lineup — pick five ({picked.length}/5)</legend>
      <div className="coach-lineup-grid">{available.map(p => { const l = lines.get(p.playerId)!; const out = l.pf >= 6; return <label key={p.playerId} className={picked.includes(p.playerId) ? 'picked' : ''}>
        <input type="checkbox" checked={picked.includes(p.playerId)} disabled={out || (!picked.includes(p.playerId) && picked.length >= 5)} onChange={() => toggle(p.playerId)} />
        <span>{p.jerseyNumber != null ? `#${p.jerseyNumber} ` : ''}{shortName(p.playerId)}</span><small>{primaryPosition(p)} · {l.pts} PTS · {l.pf} PF{l.onCourt ? ' · ON' : ''}{out ? ' · FOULED OUT' : ''}</small></label>; })}</div>
      <button disabled={picked.length !== 5 || [...picked].sort().join() === onFloor} onClick={() => send({ kind: 'lineup', atPossession, teamId: coaching.teamId, lineup: picked }, 'Substitution made. That five stays in for the rest of the period unless someone fouls out.')}>Send In Lineup</button>
    </fieldset>
    {message && <p role="status" className="coach-status">{message}</p>}
    {mine.length > 0 && <details className="coach-log"><summary>Your decisions ({mine.length})</summary><ol>{mine.map((c, i) => <li key={i}>Possession {c.atPossession + 1}: {describeCommand(c)}</li>)}</ol></details>}
    <p className="hint-text">Now: {clockLabel}.</p>
  </div>;
}

export function HighlightsPanel({ highlights, completed, finished, regulationPeriods, onJump, onReel, reelCount, onShare, shareStatus, onVideo, videoStatus, onClip, onTikTok, clipStatus }: {
  highlights: Highlight[]; completed: number; finished: boolean; regulationPeriods: number; onJump: (h: Highlight) => void;
  onReel: () => void; reelCount: number; onShare: () => void; shareStatus: string | null; onVideo?: () => void; videoStatus: string | null;
  /** Makes a GIF of one highlight. */ onClip?: (h: Highlight) => void; /** The same, 9:16 with a caption, for TikTok, Reels and Shorts. */ onTikTok?: (h: Highlight) => void; clipStatus?: string | null;
}) {
  const seen = useMemo(() => highlights.filter(h => h.index < completed && h.score >= HIGHLIGHT_MIN).reverse(), [highlights, completed]);
  return <div className="highlights-panel">
    <div className="coach-row">
      <button className="primary" disabled={!reelCount} onClick={onReel}>▶ {reelCount}-play highlight reel (~60s)</button>
      <button disabled={!reelCount} onClick={onShare}>Share highlights</button>
      {onVideo && <button disabled={!reelCount || !!videoStatus?.startsWith('Recording')} onClick={onVideo}>Save reel as video</button>}
    </div>
    {!finished && <p className="hint-text">The reel covers the whole game, including how it ends.</p>}
    {(shareStatus || videoStatus || clipStatus) && <p role="status" className="coach-status">{clipStatus ?? videoStatus ?? shareStatus}</p>}
    {seen.length ? <ol className="highlight-list">{seen.map(h => <li key={h.index}><button onClick={() => onJump(h)}>
      <span className={`hl-kind hl-${h.kind}`}>{HIGHLIGHT_LABEL[h.kind]}</span><span>{h.text}</span><small>{formatGameClock(h.quarter, h.clockSeconds, regulationPeriods)} · {h.homeScoreAfter}–{h.awayScoreAfter}</small></button>{onClip && <button className="hl-clip" disabled={!!clipStatus} onClick={() => onClip(h)} aria-label={`Make a GIF of: ${h.text}`}>GIF</button>}{onTikTok && <button className="hl-clip hl-tiktok" disabled={!!clipStatus} onClick={() => onTikTok(h)} aria-label={`Make a vertical TikTok clip of: ${h.text}`} title="Vertical 9:16 clip with a caption, for TikTok, Reels and Shorts">9:16</button>}</li>)}</ol>
      : <p className="empty-state">Key moments appear here as they happen.</p>}
  </div>;
}
