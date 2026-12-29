import { useMemo } from 'react';
import type { League } from '../../simulation/league';
import type { GMLeagueExtras } from '../../simulation/gm';
import { isTradeDeadlinePassed } from '../../simulation/gm';
import { seasonRumors, type RumorKind } from '../../simulation/tradeRumors';
import { TeamLogo } from '../TeamLogo';
import { TeamText } from '../TeamLink';

const KIND: Record<RumorKind, string> = { wants_out: 'Wants out', shopping: 'Shopping', buying: 'Buying', on_block: 'On the block', your_team: 'About you', salary: 'Cutting salary', watching: 'Asking about you' };
/** This week's talk around the league, with a way to act on each line. */
export function TradeRumors({ league, extras, me, onFind, onCall }: { league: League; extras: GMLeagueExtras; me: string | null; onFind: (playerId: string) => void; onCall: (teamId: string) => void }) {
  const rumors = useMemo(() => seasonRumors(league, extras, me), [league, extras, me]), closed = isTradeDeadlinePassed(league);
  return <div className="rumor-page">
    {closed && <p className="calendar-banner">The deadline has passed. The phones are quiet until summer.</p>}
    <ul className="rumor-list" aria-label="This week's rumors">{rumors.map(r => { const team = league.teams.find(t => t.teamId === r.teamId), theirs = r.teamId !== me;
      return <li key={r.id} className={`heat-${r.heat}`}>{team && <TeamLogo team={team} size={34} />}
        <div><small>{KIND[r.kind]}<span className="rumor-heat" role="img" aria-label={['A whisper', 'Gaining steam', 'Hot'][r.heat - 1]}>{[1, 2, 3].map(n => <i key={n} className={n <= r.heat ? 'on' : ''} />)}</span></small><p><TeamText text={r.text} /></p></div>
        {me && theirs && !closed && (r.playerId && r.kind !== 'watching' ? <button type="button" className="page-side" onClick={() => onFind(r.playerId!)}>Ask the price</button> : <button type="button" className="page-side" onClick={() => onCall(r.teamId)}>Call them</button>)}
      </li>; })}</ul>
    {!rumors.length && <p className="empty-state">Quiet week. New talk comes every seven game days.</p>}
  </div>;
}
