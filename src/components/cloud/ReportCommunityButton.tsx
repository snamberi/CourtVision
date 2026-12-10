import { useState } from 'react';
import { deskPlayer } from '../../cloud/communityDesk';
import { Modal } from '../Modal';

export function ReportCommunityButton({ kind, object, label }: { kind: 'chat' | 'clan'; object: string | number; label: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const close = () => { if (!busy) setOpen(false); };
  const subject = kind === 'chat' ? 'Report message' : 'Report clan';
  return <>
    <button className="link-button" type="button" aria-label={label} onClick={() => setOpen(true)}>{sent ? 'Reported' : 'Report'}</button>
    {open && <Modal label={subject} className="community-report-modal" onClose={close}>
      <h2>{subject}</h2>
      {sent ? <><p role="status">Report sent to CourtVision moderation.</p><button onClick={close}>Done</button></> : <form className="player-voice-form" onSubmit={async e => {
        e.preventDefault();
        if (busy || reason.trim().length < 3) return;
        setBusy(true); setError('');
        try { await deskPlayer('report', { kind, object: String(object), reason }); setSent(true); }
        catch (problem) { setError(problem instanceof Error ? problem.message : 'Could not send the report.'); }
        finally { setBusy(false); }
      }}>
        <label>What should we review?<textarea data-dialog-focus value={reason} minLength={3} maxLength={600} required onChange={e => setReason(e.target.value)} /></label>
        {error && <p role="alert">{error}</p>}
        <div className="dialog-actions"><button type="button" disabled={busy} onClick={close}>Cancel</button><button className="primary" disabled={busy || reason.trim().length < 3}>Send report</button></div>
      </form>}
    </Modal>}
  </>;
}
