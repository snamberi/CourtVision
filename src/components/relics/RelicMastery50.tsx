import { RELICS, type RelicState } from '../../relics/relics';
import { mastered50, masteryNeed50, masteryTitle50 } from '../../relics/mastery50';
import { RelicArt } from './RelicArt';

/** How far each relic you own is toward its gold frame and profile title. The ones closest to done come first. */
export function RelicMastery50({ state }: { state: RelicState }) {
  const rows = RELICS.filter(r => state.owned[r.id]).map(r => {
    const p = state.feats50?.[r.id], need = masteryNeed50(r.rarity);
    return { r, need, done: mastered50(state, r), runs: Math.min(need, p?.runs.length ?? 0), modes: Math.min(2, new Set(p?.runs.map(k => k.split(':')[0])).size), draws: Math.min(1, p?.rareDraws ?? 0) };
  }).sort((a, b) => Number(b.done) - Number(a.done) || (b.runs / b.need + b.modes / 2 + b.draws) - (a.runs / a.need + a.modes / 2 + a.draws));
  return <>
    <p className="pg-text">Keep a relic in a slot while you finish rewarded runs in two different modes and find an Epic or better relic. Each mastered relic earns a gold frame and a profile title.</p>
    {!rows.length && <p className="pg-text">Collect your first relic to start.</p>}
    <ul className="relic-rows">{rows.map(({ r, need, done, runs, modes, draws }) => <li key={r.id} className={`r-${r.rarity} ${done ? 'mastered' : ''}`}><RelicArt id={r.id} size={44} />
      <span><b>{r.name}</b><small>{done ? `Unlocked: ${masteryTitle50(r.name)}` : `Runs ${runs}/${need} · modes ${modes}/2 · Epic or better ${draws}/1`}</small></span></li>)}</ul>
  </>;
}
