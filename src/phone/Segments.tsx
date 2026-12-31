import { useRef, type ReactNode, type TouchEvent } from 'react';

export interface Segment<Id extends string> { id: Id; label: string; badge?: ReactNode; /** Where the coach's tour points. */ tour?: string }

/** Swipe left or right to the neighbour tab. A finger that starts on something that scrolls sideways itself is left alone. */
export function useSwipe(onSwipe: (step: 1 | -1) => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0];
      let el = e.target as HTMLElement | null;
      for (; el && el !== e.currentTarget; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(el).overflowX) || el.tagName === 'INPUT') { from.current = null; return; }
      from.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e: TouchEvent) => {
      const start = from.current, t = e.changedTouches[0];
      from.current = null;
      if (!start) return;
      const x = t.clientX - start.x, y = t.clientY - start.y;
      if (Math.abs(x) > 56 && Math.abs(x) > Math.abs(y) * 1.8) onSwipe(x < 0 ? 1 : -1);
    },
  };
}

/** The row of tabs a phone page is split into. One part shows at a time, so a page stays about one screen long. */
export function Segments<Id extends string>({ label, items, current, onPick }: { label: string; items: readonly Segment<Id>[]; current: Id; onPick: (id: Id) => void }) {
  return <div className="ph-segments" role="tablist" aria-label={label}>
    {items.map(item => <button type="button" role="tab" key={item.id} data-tour={item.tour} aria-selected={item.id === current} onClick={() => onPick(item.id)}>{item.label}{item.badge != null && <em>{item.badge}</em>}</button>)}
  </div>;
}

/** Tabs with their page under them, and a swipe between them. */
export function SegmentView<Id extends string>({ label, items, current, onPick, children }: { label: string; items: readonly Segment<Id>[]; current: Id; onPick: (id: Id) => void; children: ReactNode }) {
  const swipe = useSwipe(step => { const next = items[items.findIndex(i => i.id === current) + step]; if (next) onPick(next.id); });
  return <section className="ph-segment-view">
    <Segments label={label} items={items} current={current} onPick={onPick} />
    <div className="ph-segment-body" role="tabpanel" key={current} {...swipe}>{children}</div>
  </section>;
}
