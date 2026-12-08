import { shortMoney } from '../lib/humanize';
import type { Contract, SalaryCapSettings } from '../simulation/gm';

type CapContract = Omit<Contract, 'playerId' | 'teamId'>;

export function projectCap(contracts: readonly CapContract[], cap: number) {
  return [0, 1, 2].map(year => {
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
