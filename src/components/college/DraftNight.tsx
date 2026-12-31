import { useEffect, useState } from 'react';
import { classBlocked, fromText, sendClass } from '../../college/draft';
import { personOf } from '../../college/people';
import type { CollegeRun, DraftEntry } from '../../college/types';
import { YEAR_NAME } from '../../college/types';
import { formatSeason } from '../../simulation/calendar';
import { getSave, listSaves, updateSave, type SaveSummary } from '../../storage/saves';
import { Card, Chips, Face, lineText } from './parts';

/** Draft night: your players first, then the whole board, and the way into your own Franchise. */
export function DraftNight({ run, flush }: { run: CollegeRun; flush?: () => Promise<unknown> }) {
  const list = run.draft ?? [], mine = list.filter(d => d.me), picked = mine.filter(d => d.pick), first = picked.filter(d => d.pick <= 30).length, [all, setAll] = useState(false), board = list.filter(d => d.pick);
  return <>
    <Chips label="Draft night" items={[[picked.length, 'Your players picked'], [first, 'In the first round'], [run.pros.length, 'Pros you coached']]} />
    {mine.length > 0 ? <ul className="clg-class clg-drafted" aria-label="Your players">{mine.map(d => <li key={d.s} className={d.pick && d.pick <= 14 ? 'big' : ''}><Face s={d.s} at={run.me} size={84} full /><strong>{personOf(d.s).name}</strong><b>{d.pick ? `Pick ${d.pick}` : 'Not picked'}</b><small>{YEAR_NAME[d.y]} {personOf(d.s).pos}</small><small>{lineText(d)}</small></li>)}</ul> : <p className="clg-note">None of yours left this year.</p>}
    <SendClass run={run} flush={flush} />
    <Card title="The board" note={`${board.length} picks`}><ol className="clg-list clg-picks">{(all ? board : board.slice(0, 14)).map(d => <Pick key={d.s} d={d} />)}</ol>{!all && <button type="button" className="page-side clg-more" onClick={() => setAll(true)}>Show all {board.length}</button>}</Card>
  </>;
}
const Pick = ({ d }: { d: DraftEntry }) => <li className={d.me ? 'me' : ''}><b>{d.pick}</b><Face s={d.s} at={d.from} size={30} /><span>{personOf(d.s).name}<small>{personOf(d.s).pos}, {fromText(d)}</small></span>{d.me ? <em>Coached by you</em> : null}</li>;

/** Sends the class to one of your Franchise leagues, as its next draft. */
export function SendClass({ run, flush }: { run: CollegeRun; flush?: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false), [saves, setSaves] = useState<SaveSummary[] | null>(null), [said, setSaid] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  useEffect(() => { if (open && !saves) listSaves().then(l => setSaves(l.filter(s => !s.archived)), () => setSaves([])); }, [open, saves]);
  if (!run.draft?.length) return null;
  const top = run.draft.find(d => d.me && d.pick);
  const send = async (s: SaveSummary) => {
    setBusy(true);
    let note = 'That league could not be opened.';
    try {
      await flush?.();
      const snap = await getSave(s.id);
      if (snap?.league && snap.extras) {
        const no = classBlocked(snap.league, snap.extras);
        if (no) note = no;
        else {
          const next = sendClass(run.draft!, snap.league, snap.extras);
          await updateSave(s.id, next.league, next.extras, snap.controlledTeamId ?? null);
          note = 'Sent. They are on that league’s draft board now.';
        }
      }
    } catch { note = 'It could not be saved. Try again.'; }
    setSaid(x => ({ ...x, [s.id]: note })); setBusy(false);
  };
  return <Card title="Draft them in your Franchise" note={top ? `${personOf(top.s).name} and the rest of the class` : 'This class, in your own league'} className="clg-send">
    {!open ? <button type="button" className="page-main" onClick={() => setOpen(true)}>Send this class to a league</button>
      : !saves ? <p role="status">Looking for your leagues...</p>
        : !saves.length ? <p>You have no Franchise league yet. Start one from the main menu, then come back: this class waits until next June.</p>
          : <div className="clg-rows">{saves.slice(0, 12).map(s => <div key={s.id} className="clg-row"><span className="clg-row-who"><strong>{s.name}</strong><small>{[s.controlledTeamName, s.season && formatSeason(s.season)].filter(Boolean).join(', ')}</small>{said[s.id] && <small role="status">{said[s.id]}</small>}</span><span className="clg-row-side"><button type="button" className="page-side" disabled={busy || !!said[s.id]?.startsWith('Sent')} aria-label={`Send to ${s.name}`} onClick={() => void send(s)}>Send</button></span></div>)}</div>}
    <p className="clg-note">It takes the place of that league’s next class. The talent is the same as in any class, so it is fair for every team.</p>
  </Card>;
}
