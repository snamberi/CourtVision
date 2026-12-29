import { useEffect, useState } from 'react';
import { useAccount } from '../../cloud/account';
import type { CareerMeta } from '../../career/career';
import { STATUE_METALS, STATUE_POSES, buyStatue, metalOf, plaqueLine, poseStatue, statueGarden, statueOf, statuePrice, statueShowsPlayer } from '../../career/statues';
import { RELICS_EVENT, loadRelics, saveRelics, type RelicState } from '../../relics/relics';
import { metalRank, type StatueMetal, type StatuePose } from '../../relics/statueCode';
import { UndoPurchase } from '../qol/UndoPurchase';
import { Statue } from './Statue';

/** The wallet, kept current when anything else spends or earns. */
function useWallet(): [RelicState, (fn: (s: RelicState) => RelicState | null) => void] {
  const [state, setState] = useState(loadRelics);
  useEffect(() => { const bump = () => setState(loadRelics()); window.addEventListener(RELICS_EVENT, bump); return () => window.removeEventListener(RELICS_EVENT, bump); }, []);
  return [state, fn => { const next = fn(loadRelics()); if (next) { saveRelics(next); setState(next); } }];
}

/** On a finished career: put up his statue, turn it, or have it recast in a better metal. */
export function StatuePanel({ meta }: { meta: CareerMeta }) {
  const account = useAccount(), [state, commit] = useWallet();
  const has = statueOf(state, meta.id), figure = statueShowsPlayer(meta);
  const [metal, setMetal] = useState<StatueMetal>(has?.metal ?? 'g');
  const [pose, setPose] = useState<StatuePose>(has?.pose ?? '0');
  if (!meta.retired) return null;
  const shown: StatuePose = figure ? pose : 't', price = statuePrice(state, meta.id, metal), standing = !!has && metalRank(has.metal) >= metalRank(metal), short = price - state.coins;
  const pickPose = (id: StatuePose) => { setPose(id); if (has) commit(s => poseStatue(s, meta.id, id)); };
  return <section className="cv-panel statue-panel" aria-label="Statue">
    <Statue name={meta.playerId} line={plaqueLine(meta)} metal={metal} pose={shown} number={meta.identity.jersey} size={208} />
    <div className="statue-panel-copy">
      <h3>{has ? `His ${metalOf(has.metal).name.toLowerCase()} statue stands in your garden` : `Build ${meta.playerId} a statue`}</h3>
      <p className="hint-text">{has ? 'It stands in the statue garden on your profile.' : 'It stands in the statue garden on your profile for good.'}</p>
      <div className="statue-picks" role="radiogroup" aria-label="Metal">{STATUE_METALS.map(m => {
        const gone = !!has && metalRank(m.id) < metalRank(has.metal);
        return <button key={m.id} type="button" role="radio" aria-checked={metal === m.id} className={`statue-metal statue-metal-${m.id}${metal === m.id ? ' active' : ''}`} disabled={gone} onClick={() => setMetal(m.id)}>
          <b>{m.name}</b><small>{has?.metal === m.id ? 'Yours' : gone ? '—' : `${statuePrice(state, meta.id, m.id).toLocaleString()} coins`}</small></button>;
      })}</div>
      {figure && <div className="statue-picks" role="radiogroup" aria-label="Pose">{STATUE_POSES.map(p => <button key={p.id} type="button" role="radio" aria-checked={pose === p.id} className={pose === p.id ? 'active' : ''} onClick={() => pickPose(p.id)}>{p.name}</button>)}</div>}
      {!standing && <div className="statue-buy">
        <UndoPurchase accountId={account.userId} disabled={short > 0} purchase={() => commit(s => buyStatue(s, { id: meta.id, name: meta.playerId, showsPlayer: figure }, metal, shown))}>{has ? 'Recast in' : 'Put up in'} {metalOf(metal).name.toLowerCase()} · {price.toLocaleString()} coins</UndoPurchase>
        <small>{short > 0 ? `You have ${state.coins.toLocaleString()} coins, ${short.toLocaleString()} short.` : `You have ${state.coins.toLocaleString()} coins.`}</small>
      </div>}
    </div>
  </section>;
}

/** Your statues, side by side in one garden. */
export function StatueGarden({ careers }: { careers: readonly CareerMeta[] }) {
  const [state] = useWallet(), statues = statueGarden(state, careers), number = new Map(careers.map(m => [m.id, m.identity.jersey]));
  const ready = careers.filter(m => m.retired).length > statues.length;
  if (!statues.length && !ready) return null;
  return <><h3 className="hunt-subhead">Statue garden</h3>
    {statues.length > 0 && <div className="statue-garden" tabIndex={0} role="group" aria-label="Statue garden">{statues.map(s => <Statue key={s.careerId} name={s.name} line={s.line} metal={s.metal} pose={s.pose} number={number.get(s.careerId)} size={148} />)}</div>}
    {ready && <p className="hint-text">{statues.length ? 'Open another finished career' : 'Open a finished career'} in Career Mode to put up a statue, from {STATUE_METALS[0].price} coins.</p>}</>;
}
