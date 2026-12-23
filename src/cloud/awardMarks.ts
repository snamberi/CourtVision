import { useEffect, useState } from 'react';
import { GM_AWARD_KINDS, GM_AWARD_NAME, loadGmAwards, type GmAwardKind } from './gmAwards';

/*
 * Award marks next to names (Update 51): a small trophy beside any GM who has won a GM award, in CourtChat, on the
 * boards and anywhere else a name tag knows the account. One shared, cached read of the award list serves them all.
 */
let marks: Promise<Map<string, { kind: GmAwardKind; count: number }>> | null = null;

export function awardMarks(): Promise<Map<string, { kind: GmAwardKind; count: number }>> {
  return marks ??= loadGmAwards().then(list => {
    const out = new Map<string, { kind: GmAwardKind; count: number }>();
    for (const a of list) {
      const was = out.get(a.userId);
      // Keep the most important award (GM_AWARD_KINDS runs from GM of the Year down).
      const kind = !was || GM_AWARD_KINDS.indexOf(a.kind) < GM_AWARD_KINDS.indexOf(was.kind) ? a.kind : was.kind;
      out.set(a.userId, { kind, count: (was?.count ?? 0) + 1 });
    }
    return out;
  }, () => new Map());
}

export function useAwardMark(accountId: string | null | undefined): { kind: GmAwardKind; count: number; label: string } | null {
  const [mark, setMark] = useState<{ kind: GmAwardKind; count: number } | null>(null);
  useEffect(() => {
    if (!accountId) return;
    let live = true;
    void awardMarks().then(m => { if (live) setMark(m.get(accountId) ?? null); });
    return () => { live = false; };
  }, [accountId]);
  return mark ? { ...mark, label: `${GM_AWARD_NAME[mark.kind]}${mark.count > 1 ? ` · ${mark.count} GM awards` : ''}` } : null;
}
