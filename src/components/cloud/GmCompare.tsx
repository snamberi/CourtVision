import { useAccount } from '../../cloud/account';
import { compareGms, compareSummary } from '../../cloud/gmCompare';
import { gmAwardsOf } from '../../cloud/gmAwards';
import { useGmAwards } from './GmAwards';
import './gmAwards.css';

interface Theirs { id: string; username: string; level: number; xp: number; stats: Record<string, unknown> }

/** On another GM's public profile: your numbers next to theirs. Yours come from your last sync. */
export function GmCompare({ them }: { them: Theirs }) {
  const acct = useAccount();
  const awards = useGmAwards();
  const mine = acct.profile;
  if (acct.status !== 'signedIn' || !mine || mine.id === them.id) return null;
  const won = (id: string) => gmAwardsOf(awards ?? [], id).reduce((sum, shelf) => sum + shelf.count, 0);
  const rows = compareGms({ level: mine.level, xp: mine.xp, stats: mine.stats, awards: won(mine.id) }, { level: them.level, xp: them.xp, stats: them.stats, awards: won(them.id) });
  const sum = compareSummary(rows);
  return <details className="gm-compare">
    <summary>Compare with @{them.username}<small> · you lead {sum.you} of {rows.length}</small></summary>
    <table>
      <thead><tr><th scope="col">Stat</th><th scope="col">You</th><th scope="col">@{them.username}</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <th scope="row">{row.label}</th>
        <td className={row.lead === 'you' ? 'lead' : undefined}>{row.you}</td>
        <td className={row.lead === 'them' ? 'lead' : undefined}>{row.them}</td>
      </tr>)}</tbody>
    </table>
    <small className="hint-text">Your side uses your last sync{awards == null ? '. GM awards are still loading' : ''}.</small>
  </details>;
}
