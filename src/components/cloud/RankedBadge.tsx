import { useEffect, useState } from 'react';
import { bestFinishLabel, loadBestFinish, type BestFinish } from '../../cloud/rankedBadge';
import { PixelIcon } from '../PixelIcon';

/** "Best Ranked finish" badge on a GM's profile, from their best finalized Ranked month. */
export function RankedBadge({ userId }: { userId: string | null | undefined }) {
  const [best, setBest] = useState<BestFinish | null>(null);
  useEffect(() => { let live = true; if (userId) void loadBestFinish(userId).then(b => { if (live) setBest(b); }); return () => { live = false; }; }, [userId]);
  if (!best) return null;
  return <p className="ranked-best-badge"><PixelIcon name="trophy" size={14} /> <b>Best Ranked finish</b> {bestFinishLabel(best)}</p>;
}
