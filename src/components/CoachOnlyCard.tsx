import { Tip } from './page/Tip';
import type { League } from '../simulation/league';
import { changeFranchiseRole, franchiseRoleOf, FRANCHISE_ROLES, type FranchiseRole } from '../simulation/coachOnly';
import '../improvements.css';

/** League Settings: switch the league to coach-only (the AI runs your front office). */
export function CoachOnlyCard({ league, onChange }: { league: League; onChange: (update: (l: League) => League) => void }) {
  const role = franchiseRoleOf(league);
  return (
    <section className="settings-card">
      <h4>Franchise responsibilities</h4>
      <label>Control<select value={role} onChange={e => { const next = e.target.value as FranchiseRole; onChange(l => changeFranchiseRole(l, next)); }}>
        {FRANCHISE_ROLES.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <p className="hint-text">{FRANCHISE_ROLES.find(item => item.id === role)?.detail}</p>
    </section>
  );
}

/** Shown in place of a front-office page while the league is coach-only. */
export function CoachOnlyNotice({ onOpenSettings }: { onOpenSettings: () => void }) {
  return (
    <section className="reset-preview" role="status">
      <h4>Coach only</h4>
      <Tip>This league is coach-only: the AI front office makes your trades, signings, draft picks and re-signings. You run the rotation and coach the games.</Tip>
      <button onClick={onOpenSettings}>Change in League Settings</button>
    </section>
  );
}
