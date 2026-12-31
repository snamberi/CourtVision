import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** A sheet: up from the bottom on an upright phone, in from the right on a turned one. Tap outside, Escape or Close shuts it. */
export function Sheet({ title, onClose, children, className = '' }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const stops = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, select, summary, [tabindex="0"]')];
      const first = stops[0], last = stops.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); before?.focus?.(); };
  }, []);
  return createPortal(<div className="ph-veil" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className={`ph-sheet ${className}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
      <header><h2>{title}</h2><button type="button" className="ph-x" onClick={onClose} aria-label="Close">×</button></header>
      <div className="ph-sheet-body">{children}</div>
    </div>
  </div>, document.body);
}
