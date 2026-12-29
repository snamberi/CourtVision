import { Tip } from './page/Tip';
import { shortMoney } from '../lib/humanize';
import type { Contract, SalaryCapSettings } from '../simulation/gm';

type CapContract = Omit<Contract, 'playerId' | 'teamId'>;

export function projectCap(contracts: readonly CapContract[], cap: number, years = 3) {
  return Array.from({ length: years }, (_, year) => year).map(year => {
    let guaranteed = 0, options = 0, expiring = 0;
    for (const deal of contracts) {
      if (year < deal.yearsRemaining) {
        if (year > 0 && year === deal.yearsRemaining - 1 && (deal.playerOption || deal.teamOption)) options += deal.annualSalary;
        else guaranteed += deal.annualSalary;
        if (year === deal.yearsRemaining - 1 && !deal.extension) expiring += deal.annualSalary;
      } else if (deal.extension && year - deal.yearsRemaining < deal.extension.years) {
        guaranteed += deal.extension.annualSalary;
      }
    }
    return { year, guaranteed, options, expiring, room: cap - guaranteed - options };
  });
}

export function CapPlanner({ contracts, cap, proposed }: { contracts: readonly CapContract[]; cap: SalaryCapSettings; proposed?: readonly CapContract[] }) {
  const current = projectCap(contracts, cap.salaryCap);
  const preview = proposed ? projectCap(proposed, cap.salaryCap) : null;
  return <details className="franchise-disclosure">
    <summary>Three-year cap planner</summary>
    <p className="hint-text">Uses today’s cap and assumes all options are picked up for the cap room estimate.</p>
    <div className="finances-table-wrap"><table className="db-table">
      <thead><tr><th>Season</th><th>Guaranteed</th><th>Options</th><th>Expiring</th><th>Cap room</th>{preview && <th>Room after deal</th>}</tr></thead>
      <tbody>{current.map(row => <tr key={row.year}><th scope="row">{['This season', 'Next season', 'In two seasons'][row.year]}</th>
        <td>{shortMoney(row.guaranteed)}</td><td>{shortMoney(row.options)}</td><td>{shortMoney(row.expiring)}</td><td>{shortMoney(row.room)}</td>
        {preview && <td>{shortMoney(preview[row.year].room)}</td>}</tr>)}</tbody>
    </table></div>
  </details>;
}

/** Five seasons of cap room as bars (Update 51): room above the line, over the cap below it, at today's cap. */
export function CapRoomChart({ contracts, cap }: { contracts: readonly CapContract[]; cap: SalaryCapSettings }) {
  const rows = projectCap(contracts, cap.salaryCap, 5);
  const max = Math.max(1, ...rows.map(r => Math.abs(r.room)));
  const w = 300, h = 120, mid = h / 2, bar = w / rows.length;
  return <figure className="cap-room-chart">
    <figcaption>Cap room, the next five seasons</figcaption>
    <svg viewBox={`0 0 ${w} ${h + 18}`} role="img" aria-label={rows.map(r => `Season ${r.year + 1}: ${r.room >= 0 ? 'room' : 'over'} ${shortMoney(Math.abs(r.room))}`).join('; ')}>
      <line x1="0" x2={w} y1={mid} y2={mid} className="cap-room-axis" />
      {rows.map(r => { const len = Math.abs(r.room) / max * (mid - 6); const x = r.year * bar + bar * .2;
        return <g key={r.year}>
          <rect x={x} width={bar * .6} y={r.room >= 0 ? mid - len : mid} height={Math.max(1, len)} className={r.room >= 0 ? 'cap-room-under' : 'cap-room-over'} />
          <text x={x + bar * .3} y={h + 14} textAnchor="middle" className="cap-room-label">{r.year === 0 ? 'Now' : `+${r.year}`}</text>
          <text x={x + bar * .3} y={r.room >= 0 ? mid - len - 3 : mid + len + 11} textAnchor="middle" className="cap-room-value">{r.room >= 0 ? '' : '−'}{shortMoney(Math.abs(r.room))}</text>
        </g>; })}
    </svg>
    <Tip>At today's cap, with options picked up and only signed extensions counted. Room grows as deals expire.</Tip>
  </figure>;
}
