import { useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { loadBoard, type BoardResult } from '../../cloud/boards';
import { openSignIn } from '../../cloud/signIn';
import { readWeekLog } from '../../retention/weekLog';
import { POINT_MODES, POINT_RULES, weekTotal } from '../../retention/weekPoints';
import { CodeAvatar } from '../AvatarFrame';
import { NameTag } from '../ProfileIcon';
import { WeeklyBoardDialog } from '../WeeklyBoard';

const SHOWN = 5;

/** The week's one board: everyone's points from every mode, and where yours came from. */
export function WeekStandings({ week, onBoards }: { week: string; onBoards: () => void }) {
  const { userId, status } = useAccount();
  const key = [week, userId, status].join('/');
  const [result, setResult] = useState<{ key: string; board: BoardResult | 'error' } | null>(null);
  const board = result?.key === key ? result.board : null;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let current = true;
    if (cloudEnabled) loadBoard({ kind: 'week', week }, SHOWN).then(
      data => { if (current) setResult({ key, board: data }); }, () => { if (current) setResult({ key, board: 'error' }); });
    return () => { current = false; };
  }, [week, key]);
  const mine = weekTotal(readWeekLog()[week]), most = mine.by[0]?.points ?? 1;
  const you = board && board !== 'error' && !board.rows.some(r => r.you) ? board.you : null;
  return <><article className="arena-panel arena-leaders week-standings">
    <div className="week-standings-board">
      <h2>Weekly standings</h2>
      <small>Every mode counts. First place on Monday wins the Weekly Champion title.</small>
      {board && board !== 'error' && board.rows.length ? <ol>{board.rows.map(row =>
        <li key={row.userId} className={row.you ? 'you' : undefined}><b>{row.rank}</b><CodeAvatar code={row.avatar} size={24} /><NameTag name={row.username} accountId={row.userId} icon={null} /><strong>{row.score.toLocaleString()} pts</strong></li>)}
        {you && <li className="you"><b>{you.rank}</b><span>You</span><strong>{you.score.toLocaleString()} pts</strong></li>}</ol>
        : <p role="status">{!cloudEnabled ? 'Online rankings are unavailable in this edition.' : board === 'error' ? 'The board is unavailable right now.' : !board ? 'Loading this week’s standings…' : 'Nobody has points yet this week. Finish anything to go first.'}</p>}
      {cloudEnabled && <button type="button" className="arena-text-link" onClick={() => setOpen(true)}>Full standings and last week</button>}
    </div>
    <div className="week-standings-mine">
      <h3>Your week: {mine.total.toLocaleString()} points</h3>
      {mine.by.length > 0 ? <ul>{mine.by.slice(0, 6).map(({ mode, points }) => <li key={mode}><span>{POINT_RULES[mode].name}</span><i style={{ width: `${Math.max(4, points / most * 100)}%` }} aria-hidden="true" /><b>{points}</b></li>)}</ul>
        : <p>Play any mode and your points show here.</p>}
      {cloudEnabled && status === 'signedOut' && <button type="button" className="arena-secondary" onClick={() => openSignIn()}>Log in to be ranked</button>}
      <details><summary>How points work</summary>
        <ul className="week-rules">{POINT_MODES.map(mode => <li key={mode}><b>{POINT_RULES[mode].name}</b> {POINT_RULES[mode].how} <small>(up to {POINT_RULES[mode].cap})</small></li>)}</ul></details>
    </div>
  </article>
    {open && <WeeklyBoardDialog onClose={() => setOpen(false)} onCommunity={onBoards} />}
  </>;
}
