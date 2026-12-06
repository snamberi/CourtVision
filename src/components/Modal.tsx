import { useLayoutEffect, useRef, type ReactNode } from 'react';
import './overlays.css';

const controls = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]';

export function Modal({ label, onClose, children, className = '', panelClassName = '', dismissOnBackdrop = true }: {
  label: string;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  panelClassName?: string;
  dismissOnBackdrop?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const backdropPress = useRef(false);
  useLayoutEffect(() => {
    const el = dialog.current!;
    const trigger = document.activeElement;
    if (typeof el.showModal === 'function') el.showModal();
    else el.setAttribute('open', '');
    el.querySelector<HTMLElement>('[data-dialog-focus]')?.focus({ preventScroll: true });
    return () => {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return <dialog ref={dialog} className={`share-modal cloud-modal cv-modal ${className}`} role="dialog" aria-modal="true" aria-label={label}
    onCancel={e => { e.preventDefault(); onClose?.(); }}
    onPointerDown={e => { backdropPress.current = e.target === e.currentTarget; }}
    onClick={e => {
      if (dismissOnBackdrop && backdropPress.current && e.target === e.currentTarget) onClose?.();
      backdropPress.current = false;
    }}
    onKeyDown={e => {
      if (e.key !== 'Tab') return;
      const items = [...e.currentTarget.querySelectorAll<HTMLElement>(controls)].filter(item =>
        item.tabIndex >= 0 && !item.matches(':disabled') && item.getClientRects().length > 0);
      const first = items[0], last = items.at(-1);
      if (!first || !last) { e.preventDefault(); return; }
      const current = document.activeElement;
      if ((e.shiftKey && current === first) || (!e.shiftKey && current === last) || !e.currentTarget.contains(current)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }}>
    <div className={`share-box cv-modal-panel ${panelClassName}`}>{children}</div>
  </dialog>;
}
