import type { League } from '../../simulation/league';
import { cashId, cashLeft, cashOf, CASH_LIMIT } from '../../simulation/tradeMoney';
import '../letGo.css';

/** How much cash a team puts into the deal, up to what it may still send this season. `sent` is the amount in it now. */
export function CashPick({ league, from, name, picked, onPick }: { league: League; from: string; name: string; picked?: string; onPick: (id: string | null) => void }) {
  const left = cashLeft(league, from), now = picked ? cashOf(picked)?.m ?? 0 : 0;
  return <label className="trade-cash">Cash<select aria-label={`Cash from ${name}`} value={now} disabled={!left} onChange={e => onPick(Number(e.target.value) ? cashId(from, Number(e.target.value)) : null)}>
    <option value={0}>None</option>{Array.from({ length: left }, (_, i) => <option key={i} value={i + 1}>${i + 1}M</option>)}</select>
    <small className="hint-text">{left ? `$${left}M left to send this season` : `All $${CASH_LIMIT}M sent this season`}</small></label>;
}
