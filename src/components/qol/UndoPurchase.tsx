import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
type Props = { children: ReactNode; disabled?: boolean; purchase: () => void; accountId: string | null; /** A few words instead of the full sentence, where there's little room. */ short?: boolean; className?: string; label?: string };
/** Delay the charge, not its refund. Account changes remount and cancel the pending purchase. */
export function UndoPurchase(props: Props) {
  return <PendingPurchase key={props.accountId ?? 'signed-out'} {...props} />;
}
function PendingPurchase({ children, disabled, purchase, short, className, label }: Props) {
  const [pending, setPending] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const action = useRef(purchase);
  useLayoutEffect(() => { action.current = purchase; }, [purchase]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setPending(false);
  };
  return pending ? <span role="status" className={short ? 'undo-short' : undefined}>{short ? 'Yours in 8 seconds. ' : 'Purchase pending for 8 seconds. Nothing charged yet. '}<button className={className} onClick={cancel}>{short ? 'Undo' : 'Undo purchase'}</button></span>
    : <button className={className} aria-label={label} disabled={disabled} onClick={() => {
      setPending(true);
      timer.current = setTimeout(() => { timer.current = null; setPending(false); action.current(); }, 8000);
    }}>{children}</button>;
}
