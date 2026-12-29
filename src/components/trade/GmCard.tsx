import { useMemo } from 'react';
import type { League } from '../../simulation/league';
import type { GMLeagueExtras } from '../../simulation/gm';
import { gmProfile } from '../../simulation/gmTalks';
import { patienceOf, talksClosed, talkState } from '../../simulation/tradeTalks';
import { CoachFigure } from '../CoachFigure';
import { coachLook } from '../../visuals/coachLook';

const STYLE = { aggressive: 'Deals fast', balanced: 'Even-handed', conservative: 'Takes time' } as const, DIRECTION = { contender: 'Chasing a title', middle: 'In between', rebuilding: 'Rebuilding' } as const;

/** Who picks up the phone: what the GM wants, who is off limits, how far they trust you and how long they'll talk. */
export function GmCard({ league, extras, teamId, userTeamId }: { league: League; extras: GMLeagueExtras; teamId: string; userTeamId: string }) {
  const gm = useMemo(() => gmProfile(league, extras, teamId, userTeamId), [league, extras, teamId, userTeamId]);
  const patience = patienceOf(league, extras, teamId), left = Math.max(0, patience - talkState(league, extras, teamId).rounds), closed = talksClosed(league, extras, teamId);
  return <section className="talk-card" aria-label={`${gm.name}, general manager`}>
    <header><svg className="talk-face" viewBox="-22 -50 44 40" shapeRendering="crispEdges" aria-hidden="true"><CoachFigure look={{ ...coachLook(gm.name, 48), outfit: 'suit' }} primary="#d6af64" secondary="#f1ead5" pose={closed ? 'cross' : gm.trust >= 15 ? 'up' : 'down'} /></svg>
    <div className="talk-who"><strong>{gm.name}</strong><small>{DIRECTION[gm.direction]} · {STYLE[gm.style]}</small>
      <span className="talk-trust" role="img" aria-label={`Trust: ${gm.trustText}`}><i style={{ width: `${(gm.trust + 100) / 2}%` }} /></span>
      <small>{closed ? 'Not taking your calls for now' : <>{gm.trustText} · {left} of {patience} rounds left</>}</small></div></header>
    <dl className="talk-wants"><div><dt>Wants</dt><dd>{gm.wants.join(' · ')}</dd></div>
      {gm.eyes && <div><dt>Likes your</dt><dd>{gm.eyes}</dd></div>}
      <div><dt>Off limits</dt><dd>{gm.offLimits.join(', ') || 'Nobody'}</dd></div></dl>
  </section>;
}
