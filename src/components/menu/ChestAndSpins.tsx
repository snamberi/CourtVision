import { useEffect, useRef, useState } from 'react';
import { menuArt } from '../../menu/art';
import type { MenuDesign } from '../../menu/design';
import { claimDailyChest, loadRelics, RELICS_EVENT, saveRelics } from '../../relics/relics';
import { plural } from '../../lib/humanize';

/** The free daily chest and any spins still waiting, on the Play page. Both used to be found only by people who looked
 *  for them. Nothing to open: nothing shown. */
export function ChestAndSpins({ design = 'fieldhouse', onSpins }: { design?: MenuDesign; onSpins: () => void }) {
  const [state, setState] = useState(loadRelics);
  const [got, setGot] = useState<string | null>(null);
  const opened = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const refresh = () => setState(loadRelics());
    window.addEventListener(RELICS_EVENT, refresh);
    return () => window.removeEventListener(RELICS_EVENT, refresh);
  }, []);
  useEffect(() => { if (got) opened.current?.focus(); }, [got]);
  const ready = (state.chestDay ?? '') < new Date().toISOString().slice(0, 10);
  const spins = state.spins + (state.luckySpins ?? 0);
  const open = () => {
    // Another tab may have opened it since this page was drawn.
    const before = loadRelics(), out = claimDailyChest(before);
    if (!out) { setState(before); return; }
    saveRelics(out.state);
    setState(out.state);
    setGot(`2 spins, ${(out.state.coins - before.coins).toLocaleString()} coins, ${plural(out.results.length, 'relic')} and ${plural(out.gems, 'gem')}. The next chest comes tomorrow.`);
  };
  if (!ready && !got && !spins) return null;
  return <section className="arena-section ready-open" aria-labelledby="free-today">
    <h2 id="free-today">Ready to open</h2>
    <div className="arena-mode-grid">
      {got ? <p ref={opened} tabIndex={-1} role="status" className="arena-row chest-opened">
        <img className="chest-art" src={menuArt('chest', design)} alt="" />
        <span className="arena-row-copy"><strong>You opened today’s chest</strong><small>{got}</small></span>
      </p> : ready && <button type="button" className="arena-row" onClick={open}>
        <img className="chest-art" src={menuArt('chest', design)} alt="" />
        <span className="arena-row-copy"><strong>Open your daily chest</strong><small>Free every day: 200 coins, 2 spins, relics and gems.</small></span>
        <span className="arena-chevron" aria-hidden="true">›</span>
      </button>}
      {spins > 0 && <button type="button" className="arena-row" onClick={onSpins}>
        <img className="chest-art" src={menuArt('crate', design)} alt="" />
        <span className="arena-row-copy"><strong>{plural(spins, 'spin')} waiting</strong><small>Use them on the relics page.</small></span>
        <span className="arena-chevron" aria-hidden="true">›</span>
      </button>}
    </div>
  </section>;
}
