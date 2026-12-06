import { useState, type ReactNode } from 'react';
import { Modal } from './Modal';
import { PixelIcon } from './PixelIcon';
export function ConfirmationDialog({ title, children, confirmLabel, onConfirm, onCancel, destructive = false }: {
  title: string; children: ReactNode; confirmLabel: string; onConfirm: () => void | Promise<void>; onCancel: () => void; destructive?: boolean;
}) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  return <Modal label={title} onClose={busy ? undefined : onCancel} dismissOnBackdrop={false} className="confirmation-modal">
    <header className="dialog-heading"><PixelIcon name="warning" size={22} /><h2>{title}</h2></header>
    <div className="confirmation-body">{children}</div>
    {error && <p role="alert">{error}</p>}
    <div className="dialog-actions"><button data-dialog-focus type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className={destructive ? 'danger' : 'primary'} type="button" disabled={busy} onClick={async () => {
      setBusy(true); setError(''); try { await onConfirm(); } catch { setError('Could not finish this action. Please try again.'); setBusy(false); }
    }}>{busy ? 'Please wait…' : confirmLabel}</button></div>
  </Modal>;
}
