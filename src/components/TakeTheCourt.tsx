import { useMemo, useState } from 'react';
import { clutchPossessions, playOutRest, runClutchPossession, type CourtMoment, type PlayOut } from '../simulation/takeTheCourt';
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
      <p className="hint-text">Replay a late possession with a new play call. The original result stays in the record book.</p>
      {moments.length > 1 && <label>Clutch possession <select aria-label="Clutch possession" value={selected} onChange={e => setSelected(Number(e.target.value))}>
        {moments.map((m, i) => <option key={m.index} value={i}>{formatGameClock(m.entry.quarter, m.entry.clockSeconds, props.game.regulationPeriods)} · {m.score.away}–{m.score.home}</option>)}
      </select></label>}
      <PlayPossession key={moment.index} {...props} moment={moment} />
    </> : <p className="hint-text">Choose a close game with saved play-by-play and both on-court lineups available.</p>}
  </details>;
}

function PlayPossession({ game, home, away, moment, settings, rules }: Props & { moment: CourtMoment }) {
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
    <div className="coach-row">
      <button onClick={() => setOutcome(runClutchPossession(game, moment, handler.playerId, 'shoot', receiver, settings, rules))}>{settings?.era.threePointLineDistance === 0 ? 'Shoot a jumper' : 'Shoot a three'}</button>
      <button onClick={() => setOutcome(runClutchPossession(game, moment, handler.playerId, 'drive', receiver, settings, rules))}>Drive to the rim</button>
      <label>Pass target <select aria-label="Pass target" value={receiver} onChange={e => chooseReceiver(e.target.value)}>{teammates.map(p => <option key={p.playerId}>{p.playerId}</option>)}</select></label>
      <button onClick={() => setOutcome(runClutchPossession(game, moment, handler.playerId, 'pass', receiver, settings, rules))}>Pass to teammate</button>
    </div>
    {outcome && <p aria-live="polite">{outcome.pointsScored ? `+${outcome.pointsScored} points. ` : ''}{outcome.events.join(' · ')}</p>}
    {outcome && !rest && <button type="button" onClick={() => setRest(playOutRest(game, moment, outcome, settings, rules))}>Play out the rest</button>}
    {rest && <section aria-label="Play-out result" aria-live="polite">
      <p><strong>Final {away.name} {rest.away} · {home.name} {rest.home}</strong> · original {rest.originalAway}–{rest.originalHome}</p>
      <p>{rest.verdict === 'flipped' ? 'Your call flips the result.' : rest.verdict === 'overtime' ? 'Your call sends it to overtime.' : 'The same team still wins.'}</p>
      {rest.trips.length > 0 && <ol className="hint-text">{rest.trips.map((trip, i) => <li key={i}>
        {formatGameClock(moment.entry.quarter, trip.clock, game.regulationPeriods)} · {trip.teamId === home.teamId ? home.name : away.name}
        {trip.points ? ` +${trip.points}` : ''} · {trip.events.join(' · ')}</li>)}</ol>}
    </section>}
  </div>;
}
