import type { LeagueTeam } from '../../simulation/league';
import type { GameResult } from '../../simulation/boxscore';
import { periodScores } from '../../simulation/gameNights';
import { periodLabel } from '../../simulation/gameLength';
import { whyItHappened, type Reason } from '../../simulation/whyResult';
import './whyResult.css';

/** Three reasons for the result, each with a bar for about how many points it was worth, and what went the other way. */
export function WhyResult({ result, team, onFix }: { result: GameResult; team: LeagueTeam; onFix?: (tab: NonNullable<Reason['fix']>['tab']) => void }) {
  const regulation = result.regulationPeriods ?? 4, name = (n: number) => n > regulation ? `overtime` : regulation === 4 ? `the ${['first', 'second', 'third', 'fourth'][n - 1]} quarter` : periodLabel(n, regulation);
  const { won, reasons, but } = whyItHappened(result, team, periodScores(result), name), top = Math.max(1, ...reasons.map(r => Math.abs(r.points)));
  if (!reasons.length) return null;
  const fix = won ? undefined : reasons.find(r => r.fix)?.fix;
  const row = (r: Reason) => <li key={r.id} className={r.points > 0 ? 'for' : 'against'}><span>{r.text}</span><i aria-hidden="true" style={{ width: `${Math.max(8, Math.abs(r.points) / top * 100)}%` }} /><b>{r.points > 0 ? '+' : '-'}{Math.round(Math.abs(r.points))}</b></li>;
  return <section className="why-result" aria-label={won ? 'Why you won' : 'Why you lost'}><h3>{won ? 'Why you won' : 'Why you lost'}</h3>
    <ol>{reasons.map(row)}</ol>
    {but && <p><b>{won ? 'What kept it close:' : 'What went right:'}</b> {but.text}.</p>}
    {fix && onFix && <button type="button" className="page-side" onClick={() => onFix(fix.tab)}>{fix.text}</button>}
    <small>Points are rough: what each thing was worth in this game.</small>
  </section>;
}
