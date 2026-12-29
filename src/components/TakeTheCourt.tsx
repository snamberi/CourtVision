import { Tip } from './page/Tip';
import { useMemo, useState } from 'react';
import { clutchPossessions, makeCourtChallenge, playOutRest, readCourtChallenge, runClutchPossession, runDefensiveCall, type CourtChallenge, type CourtMoment, type DefensiveCall, type PlayOut } from '../simulation/takeTheCourt';
import { formatGameClock } from '../simulation/highlights';
import type { GameResult } from '../simulation/boxscore';
import type { LeagueRulesSettings } from '../simulation/leagueRules';
import type { GameSettings, PlayerSeason } from '../simulation/types';

interface Props {
  game: GameResult;
  home: { teamId: string; name: string };
  away: { teamId: string; name: string };
  homeRoster: PlayerSeason[];
  awayRoster: PlayerSeason[];
  settings?: GameSettings;
  rules?: LeagueRulesSettings;
}

export function TakeTheCourt(props: Props) {
  const { game, homeRoster, awayRoster } = props;
  const moments = useMemo(() => clutchPossessions(game, homeRoster, awayRoster), [game, homeRoster, awayRoster]);
  const [selected, setSelected] = useState(0);
  const moment = moments[selected];
  return <details className="franchise-gm-career">
    <summary>Take the Court <small>· Preview</small></summary>
    {moment ? <>
      <Tip>Replay a late possession with a new play call. The original result stays in the record book.</Tip>
      {moments.length > 1 && <label>Clutch possession <select aria-label="Clutch possession" value={selected} onChange={e => setSelected(Number(e.target.value))}>
        {moments.map((m, i) => <option key={m.index} value={i}>{formatGameClock(m.entry.quarter, m.entry.clockSeconds, props.game.regulationPeriods)} · {m.score.away}–{m.score.home}</option>)}
      </select></label>}
      <PlayPossession key={moment.index} {...props} moment={moment} />
      <ShareChallenge game={game} moment={moment} home={props.home} away={props.away} />
    </> : <p className="hint-text">Choose a close game with saved play-by-play and both on-court lineups available.</p>}
  </details>;
}

function ShareChallenge({ game, moment, home, away }: Pick<Props, 'game' | 'home' | 'away'> & { moment: CourtMoment }) {
  const [status, setStatus] = useState('');
  return <p className="coach-row"><button type="button" onClick={async () => {
    try { await navigator.clipboard.writeText(makeCourtChallenge(game, moment, home, away)); setStatus('Challenge code copied. A friend can paste it in their Film Room under Take the Court challenges.'); }
    catch (e) { setStatus(e instanceof Error && e.message.includes('too large') ? e.message : 'Clipboard unavailable.'); }
  }}>Share as a challenge</button>{status && <span role="status"> {status}</span>}</p>;
}

/** Paste a friend's challenge code and try to flip their game. */
export function CourtChallengeBox({ settings, rules }: Pick<Props, 'settings' | 'rules'>) {
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<CourtChallenge | null>(null);
  const [error, setError] = useState('');
  return <details className="franchise-gm-career">
    <summary>Take the Court challenges</summary>
    <p className="hint-text">Paste a friend's challenge code to play their late possession and try to flip the result.</p>
    <label>Challenge code <input value={code} onChange={e => setCode(e.target.value)} /></label>
    <button type="button" onClick={() => { try { setChallenge(readCourtChallenge(code)); setError(''); } catch (e) { setChallenge(null); setError(e instanceof Error ? e.message : 'Enter a valid code.'); } }}>Open challenge</button>
    {error && <p role="alert">{error}</p>}
    {challenge && <PlayPossession key={code} game={challenge.game} home={challenge.home} away={challenge.away} homeRoster={[]} awayRoster={[]}
      moment={challenge.moment} settings={settings} rules={rules} challenge />}
  </details>;
}

const DEFENSE_LABEL: Record<DefensiveCall, string> = { double: 'Double the ball handler', straight: 'Play it straight', foul: 'Foul on purpose' };

function PlayPossession({ game, home, away, moment, settings, rules, challenge }: Props & { moment: CourtMoment; challenge?: boolean }) {
  const [side, setSide] = useState<'offense' | 'defense'>('offense');
  const handler = moment.offense.find(p => p.playerId === moment.entry.ballHandlerId) ?? moment.offense[0];
  const teammates = moment.offense.filter(p => p !== handler);
  const [receiver, chooseReceiver] = useState(teammates[0].playerId);
  const [outcome, setOutcomeState] = useState<ReturnType<typeof runClutchPossession> | null>(null);
  const [rest, setRest] = useState<PlayOut | null>(null);
  const setOutcome = (next: ReturnType<typeof runClutchPossession>) => { setOutcomeState(next); setRest(null); };
  const homeBall = home.teamId === moment.entry.offenseTeamId;
  const homeScore = moment.score.home + (homeBall ? outcome?.pointsScored ?? 0 : 0);
  const awayScore = moment.score.away + (!homeBall ? outcome?.pointsScored ?? 0 : 0);
  return <div>
    <p><strong>{away.name} {awayScore} · {home.name} {homeScore}</strong> · {formatGameClock(moment.entry.quarter, moment.entry.clockSeconds, game.regulationPeriods)}</p>
    <p>{handler.playerId} has the ball for {homeBall ? home.name : away.name}.</p>
    <div className="coach-row" role="group" aria-label="Your side">
      <button type="button" aria-pressed={side === 'offense'} onClick={() => setSide('offense')}>Call the offense</button>
      <button type="button" aria-pressed={side === 'defense'} onClick={() => setSide('defense')}>Call the defense</button>
    </div>
    {side === 'defense' && <div className="coach-row">{(['double', 'straight', 'foul'] as const).map(call =>
      <button key={call} onClick={() => setOutcome(runDefensiveCall(game, moment, call, settings, rules))}>{DEFENSE_LABEL[call]}</button>)}</div>}
    {side === 'offense' && <div className="coach-row">
      <button onClick={() => setOutcome(runClutchPossession(game, moment, handler.playerId, 'shoot', receiver, settings, rules))}>{settings?.era.threePointLineDistance === 0 ? 'Shoot a jumper' : 'Shoot a three'}</button>
      <button onClick={() => setOutcome(runClutchPossession(game, moment, handler.playerId, 'drive', receiver, settings, rules))}>Drive to the rim</button>
      <label>Pass target <select aria-label="Pass target" value={receiver} onChange={e => chooseReceiver(e.target.value)}>{teammates.map(p => <option key={p.playerId}>{p.playerId}</option>)}</select></label>
      <button onClick={() => setOutcome(runClutchPossession(game, moment, handler.playerId, 'pass', receiver, settings, rules))}>Pass to teammate</button>
    </div>}
    {outcome && <p aria-live="polite">{outcome.pointsScored ? `+${outcome.pointsScored} points. ` : ''}{outcome.events.join(' · ')}</p>}
    {outcome && !rest && <button type="button" onClick={() => setRest(playOutRest(game, moment, outcome, settings, rules))}>Play out the rest</button>}
    {rest && <section aria-label="Play-out result" aria-live="polite">
      <p><strong>Final {away.name} {rest.away} · {home.name} {rest.home}</strong> · original {rest.originalAway}–{rest.originalHome}</p>
      <p>{rest.verdict === 'flipped' ? 'Your call flips the result.' : rest.verdict === 'overtime' ? 'Your call sends it to overtime.' : 'The same team still wins.'}</p>
      {challenge && rest.verdict !== 'same' && <button type="button" onClick={() => void navigator.clipboard?.writeText(`I ${rest.verdict === 'flipped' ? 'flipped' : 'forced overtime in'} ${away.name} at ${home.name} on Take the Court: ${rest.away}–${rest.home}, was ${rest.originalAway}–${rest.originalHome}.`)}>Copy my result</button>}
      {rest.trips.length > 0 && <ol className="hint-text">{rest.trips.map((trip, i) => <li key={i}>
        {formatGameClock(moment.entry.quarter, trip.clock, game.regulationPeriods)} · {trip.teamId === home.teamId ? home.name : away.name}
        {trip.points ? ` +${trip.points}` : ''} · {trip.events.join(' · ')}</li>)}</ol>}
    </section>}
  </div>;
}
