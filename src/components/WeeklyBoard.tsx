import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { cloudEnabled, useAccount } from '../cloud/account';
import { syncIfStale } from '../cloud/sync';
import { weekKey } from '../retention/week';
import { BoardTable } from './cloud/BoardTable';
import { openSignIn } from '../cloud/signIn';
import { track } from '../analytics/track';

type Board = 'week' | 'rebuild' | 'career';
const TAB: Record<Board, { name: string; score: string }> = { week: { name: 'All modes', score: 'Points' }, rebuild: { name: 'Rebuild of the Week', score: 'Score' }, career: { name: 'Career of the Week', score: 'Legacy' } };

/** The weekly standings and the boards for the Rebuild and Career of the Week, in a dialog. */
export function WeeklyBoardDialog({ onClose, initial = 'week', onCommunity }: { onClose: () => void; initial?: Board; onCommunity?: () => void }) {
  const [board, setBoard] = useState<Board>(initial);
  const [lastWeek, setLastWeek] = useState(false);
  const [weeks] = useState(() => ({ now: weekKey(), last: weekKey(new Date(Date.now() - 7 * 86_400_000)) }));
  const week = lastWeek ? weeks.last : weeks.now;
  useEffect(() => {
    track('leaderboard', { action: 'view' });
  }, []);
  return <Modal label="Weekly leaderboard" onClose={onClose} className="weekly-board">
      <div className="wb-head dialog-heading"><h2>Weekly leaderboard</h2><button data-dialog-focus className="link-button" onClick={onClose}>Close</button></div>
      <div className="stats-view-toggle" role="tablist" aria-label="Board">
        {(Object.keys(TAB) as Board[]).map(id => <button key={id} role="tab" aria-selected={board === id} className={board === id ? 'active' : ''} onClick={() => setBoard(id)}>{TAB[id].name}</button>)}
      </div>
      <div className="board-options"><button aria-pressed={lastWeek} onClick={() => setLastWeek(v => !v)}>{lastWeek ? 'Last week' : 'This week'}</button>{onCommunity && <button className="link-button" onClick={onCommunity}>All leaderboards</button>}</div>
      {cloudEnabled ? <BoardTable spec={board === 'week' ? { kind: 'week', week } : { kind: 'weekly', board, week }} scoreLabel={TAB[board].score} empty={`No scores yet ${lastWeek ? 'for last week' : 'this week'}. Finish ${board === 'week' ? 'anything' : `the ${TAB[board].name}`} while logged in to be first.`} />
        : <p className="empty-state">Online leaderboards are not available in this version.</p>}
  </Modal>;
}

/** Under a finished weekly result: signed in, it is on the board automatically; signed out, a way in. */
/** `guestPitch: false` when a ClaimRankCard already makes the pitch to a guest: then only the board link shows. */
export function PostScore({ board, week, guestPitch = true }: { board: Exclude<Board, 'week'>; week: string; guestPitch?: boolean }) {
  const acct = useAccount();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (acct.status === 'signedIn') syncIfStale(); }, [acct.status]);
  if (!cloudEnabled) return null;
  return <div className="post-score">
    {acct.status === 'signedIn'
      ? <span className="backup-msg ok">✓ On the {week} board as @{acct.profile?.username ?? '…'} (it syncs automatically).</span>
      : guestPitch && <><button className="primary" onClick={openSignIn}>Log in to put this on the weekly board</button><span className="hint-text">Your result is saved here and goes up as soon as you log in.</span></>}
    <button className="link-button" onClick={() => setOpen(true)}>See the board</button>
    {open && <WeeklyBoardDialog initial={board} onClose={() => setOpen(false)} />}
  </div>;
}
