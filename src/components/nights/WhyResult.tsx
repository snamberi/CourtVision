import type { LeagueTeam } from '../../simulation/league';
import type { GameResult } from '../../simulation/boxscore';
import { periodScores } from '../../simulation/gameNights';
import { periodLabel } from '../../simulation/gameLength';
import { whyItHappened, type Reason } from '../../simulation/whyResult';
import { rivalText } from '../../simulation/engine/rivalCoach';
import './whyResult.css';

/** Three reasons for the result, each with a bar for about how many points it was worth, and what went the other way. */
export function WhyResult({ result, team, rival = 'They', onFix }: { result: GameResult; team: LeagueTeam; /** The other team's name, for what its coach did. */ rival?: string; onFix?: (tab: NonNullable<Reason['fix']>['tab']) => void }) {
  const regulation = result.regulationPeriods ?? 4, name = (n: number) => n > regulation ? `overtime` : regulation === 4 ? `the ${['first', 'second', 'third', 'fourth'][n - 1]} quarter` : periodLabel(n, regulation);
  const { won, reasons, but } = whyItHappened(result, team, periodScores(result), name), top = Math.max(1, ...reasons.map(r => Math.abs(r.points)));
  if (!reasons.length) return null;
  // The two changes that mattered most to you: the double team first, then the scheme.
  const moves = [...result.rivalMoves ?? []].filter(m => ['double', 'line', 'paint', 'press', 'hot'].includes(m.k)).sort((a, b) => ['double', 'line', 'paint', 'press', 'hot'].indexOf(a.k) - ['double', 'line', 'paint', 'press', 'hot'].indexOf(b.k)).slice(0, 2).sort((a, b) => a.at - b.at);
  const fix = won ? undefined : reasons.find(r => r.fix)?.fix;
  const row = (r: Reason) => <li key={r.id} className={r.points > 0 ? 'for' : 'against'}><span>{r.text}</span><i aria-hidden="true" style={{ width: `${Math.max(8, Math.abs(r.points) / top * 100)}%` }} /><b>{r.points > 0 ? '+' : '-'}{Math.round(Math.abs(r.points))}</b></li>;
  return <section className="why-result" aria-label={won ? 'Why you won' : 'Why you lost'}><h3>{won ? 'Why you won' : 'Why you lost'}</h3>
    <ol>{reasons.map(row)}</ol>
    {but && <p><b>{won ? 'What kept it close:' : 'What went right:'}</b> {but.text}.</p>}
    {moves.length > 0 && <p><b>Their coach:</b> {moves.map(m => `${rivalText(m, rival)} in ${name(m.q)}`).join('; ')}.</p>}
    {fix && onFix && <button type="button" className="page-side" onClick={() => onFix(fix.tab)}>{fix.text}</button>}
    <small>Points are rough: what each thing was worth in this game.</small>
  </section>;
}
