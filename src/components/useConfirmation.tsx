import { useState } from 'react';
import { ConfirmationDialog } from './ConfirmationDialog';

interface Confirmation {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  destructive?: boolean;
}

export function useConfirmation() {
  const [pending, ask] = useState<Confirmation | null>(null);
  const confirmation = pending && <ConfirmationDialog title={pending.title} confirmLabel={pending.confirmLabel}
    destructive={pending.destructive} onCancel={() => ask(null)}
    onConfirm={async () => { await pending.onConfirm(); ask(null); }}>
    <p>{pending.description}</p>
  </ConfirmationDialog>;
  return { ask, confirmation };
}
