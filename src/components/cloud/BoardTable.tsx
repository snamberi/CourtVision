import { useEffect, useState } from 'react';
import { loadBoard, type BoardSpec, type BoardResult, type BoardRow } from '../../cloud/boards';
import { useAccount } from '../../cloud/account';
import { baseline, loadRankHistory, rankChange, recordRanks, saveRankHistory, YOU, type RankSnapshot } from '../../cloud/rankHistory';
import { NameTag } from '../ProfileIcon';
import { PixelIcon } from '../PixelIcon';
import { CodeAvatar } from '../AvatarFrame';
import { myAvatarCode } from '../../profile/avatarCode';
import { equipped } from '../../profile/profile';
import { FollowButton } from './friends/FollowButton';

/** Boards that last long enough for rank changes to mean something (not a single day, week or league code). */
const trackedBoard = (spec: BoardSpec): string | null =>
  spec.kind === 'daily' || spec.kind === 'week' || spec.kind === 'weekly' || spec.kind === 'code' || (spec.kind === 'players' && spec.week) ? null : JSON.stringify(spec);

/** Keeps today's ranks for a board and returns the snapshot to compare against (last week's, or the oldest kept). */
function trackRanks(spec: BoardSpec, d: BoardResult): { base: RankSnapshot | null; since?: string } {
  const board = trackedBoard(spec);
  if (!board) return { base: null };
  const now = Date.now();
  const history = loadRankHistory(board);
  const ranks: Record<string, number> = Object.fromEntries(d.rows.map(r => [r.userId, r.rank]));
  if (d.you) ranks[YOU] = d.you.rank;
  saveRankHistory(board, recordRanks(history, ranks, now));
  const base = baseline(history, now);
  const ago = base ? Math.floor(now / 86_400_000) - base.day : 0;
  return { base, since: ago >= 7 ? 'last week' : ago === 1 ? 'yesterday' : `${ago} days ago` };
}

function Move({ change, since }: { change: number | 'new' | null; since: string }) {
  if (change == null) return null;
  if (change === 'new') return <span className="wb-move new" title={`New on the board since ${since}`}>NEW</span>;
  if (change === 0) return <span className="wb-move same" title={`Same rank as ${since}`} aria-label="No change">–</span>;
  return <span className={`wb-move ${change > 0 ? 'up' : 'down'}`} title={`${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} since ${since}`}><PixelIcon name={change > 0 ? 'up' : 'down'} size={12} />{Math.abs(change)}</span>;
}

const MEDAL = ['GOLD', 'SILVER', 'BRONZE'];

/** One online leaderboard: the top three on a podium, the rest in a table, and your own rank pinned at the bottom. */
export function BoardTable({ spec, scoreLabel, onUser, empty = 'No one on this board yet.', limit = 25, offset: fixedOffset, showPodium = true, refreshKey = '' }: { spec: BoardSpec; scoreLabel: string; onUser?: (username: string) => void; empty?: string; limit?: number; offset?: number; showPodium?: boolean; refreshKey?: string }) {
  const { userId } = useAccount();
  const scope = JSON.stringify([userId, spec, limit, showPodium]);
  const [page, setPage] = useState<{ scope: string; offset: number }>();
  const offset = fixedOffset ?? (page?.scope === scope ? page.offset : 0);
  const key = `${scope}:${offset}`;
  const [res, setRes] = useState<{ key: string; data?: BoardResult; base?: RankSnapshot | null; since?: string; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    loadBoard(spec, limit, offset, refreshKey || undefined).then(d => { if (live) setRes({ key, data: d, ...(showPodium && offset === 0 ? trackRanks(spec, d) : {}) }); }, e => { if (live) setRes({ key, error: e instanceof Error ? e.message : String(e) }); });
    return () => { live = false; };
  }, [key, limit, offset, showPodium, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = res?.key === key ? res : null;
  if (!cur) return <p className="hint-text" role="status">Loading the board…</p>;
  if (cur.error) return <p className="empty-state">The leaderboard is not available right now. {cur.error.includes('fetch') ? 'Check your connection.' : ''}</p>;
  const d = cur.data!;
  const previous = () => setPage({ scope, offset: Math.max(0, offset - limit) });
  if (!d.rows.length) return <><p className="empty-state">{empty}</p>
    {fixedOffset === undefined && offset > 0 && <button type="button" className="arena-secondary" onClick={previous}>Previous page</button>}</>;
  const base = cur.base ?? null;
  const since = cur.since ?? 'last week';
  // Your own rows always show your character as it is on this device: the server's copy only updates when you sync,
  // and is missing until your first sync after changing it.
  const mineCode = myAvatarCode(equipped().avatarFrame);
  const look = (r: BoardRow) => (r.you ? mineCode ?? r.avatar : r.avatar);
  const tag = (r: BoardRow) => <><CodeAvatar code={look(r)} size={26} /><NameTag name={r.username} accountId={r.userId} icon={r.icon} color={r.color} title={r.title} /></>;
  const name = (r: BoardRow) => onUser && r.username ? <button className="link-button name-link" onClick={() => onUser(r.username)}>{tag(r)}</button> : <span className="name-link">{tag(r)}</span>;
  const followIt = (r: BoardRow) => !r.you && r.username && spec.kind !== 'friends' ? <FollowButton id={r.userId} username={r.username} compact /> : null;
  const podium = showPodium ? d.rows.filter(r => r.rank <= 3).slice(0, 3) : [];
  const rest = d.rows.filter(r => !podium.includes(r));
  const mine = d.rows.find(r => r.you);
  const you = d.you ?? (mine ? { rank: mine.rank, score: mine.score } : null);
  const nextRank = you ? d.rows.find(r => r.rank === you.rank - 1) : null;
  return <>
    <details className="qol-panel"><summary>Leaderboard rules and next rank</summary><p>Log in and sync eligible results to appear. Each board uses its selected mode and period. Daily and weekly shared-seed challenges ignore personal relic bonuses. Sandbox results do not count toward official GM progress.</p><p>Higher {scoreLabel} ranks first. Equal scores are ordered by the stable record identifier, not who refreshed first.</p>{you?.rank === 1 ? <p>You are at the top.</p> : nextRank && you ? <p>Rank #{nextRank.rank}: {nextRank.score.toLocaleString()} {scoreLabel}. You are {Math.max(0, nextRank.score - you.score).toLocaleString()} behind that score; exceed it to pass regardless of the tie order.</p> : <p>Your next rank is outside the loaded results, or you do not have an eligible result yet.</p>}</details>
    {podium.length > 0 && <ol className="wb-podium" aria-label="Top three">{[podium[1], podium[0], podium[2]].map(r => r && <li key={r.userId} className={`wb-step p${r.rank} ${r.you ? 'wb-you' : ''}`}>
      {look(r) && <span className="wb-character"><CodeAvatar code={look(r)} full size={r.rank === 1 ? 70 : 56} title={`${r.username}'s character`} /></span>}
      <span className="wb-who">{name(r)}{r.you ? <small> (you)</small> : followIt(r)}</span>
      <b className="wb-pscore">{r.score.toLocaleString()} <small>{scoreLabel}</small></b>
      <Move since={since} change={rankChange(base, r.userId, r.rank)} />
      <span className="wb-block" aria-label={`Rank ${r.rank}`}><i>{r.rank}</i><small>{MEDAL[r.rank - 1]}</small></span>
    </li>)}</ol>}
    {rest.length > 0 && <div className="feature-table-scroll"><table className="db-table wb-table">
      <thead><tr><th>#</th><th className="col-name">GM</th><th>{scoreLabel}</th><th className="col-name">Result</th></tr></thead>
      <tbody>{rest.map(r => <tr key={`${r.userId}-${r.rank}`} className={r.you ? 'wb-you' : ''}>
        <td>{r.rank} <Move since={since} change={rankChange(base, r.userId, r.rank)} /></td>
        <td className="col-name">{name(r)}{r.you ? ' (you)' : followIt(r)}</td>
        <td>{r.score.toLocaleString()}</td><td className="col-name">{r.detail}</td>
      </tr>)}</tbody>
    </table></div>}
    {you && <div className="wb-pinned" role="status">
      <span className="wb-pin-rank">#{you.rank.toLocaleString()}</span>
      <span className="wb-pin-name">{mine ? name(mine) : <span className="name-link"><CodeAvatar code={mineCode} size={26} /> You</span>}</span>
      <Move since={since} change={rankChange(base, YOU, you.rank)} />
      <b>{you.score.toLocaleString()} <small>{scoreLabel}</small></b>
      <small className="wb-pin-of">of {d.total.toLocaleString()}</small>
    </div>}
    <p className="hint-text">{d.total.toLocaleString()} on this board{base ? ` · arrows show rank changes since ${since}` : ''}.</p>
    {fixedOffset === undefined && (offset > 0 || d.total > limit) &&
      <nav className="contest-actions" aria-label="Leaderboard pages">
        <button type="button" className="arena-secondary" disabled={offset === 0} onClick={previous}>Previous page</button>
        <span>{(offset + 1).toLocaleString()}–{(offset + d.rows.length).toLocaleString()} of {d.total.toLocaleString()}</span>
        <button type="button" className="arena-secondary" disabled={offset + limit >= d.total} onClick={() => setPage({ scope, offset: offset + limit })}>Next page</button>
      </nav>}
  </>;
}
