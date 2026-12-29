import { useState } from 'react';
import {
  BASE_SLOTS, EXTRA_SLOTS, FUSE_COST, MAX_SLOTS, RARITY_ORDER, RELICS, RELIC_BY_ID, RELIC_RARITY, RELIC_SETS, SECRET_CHANCE, SECRET_RELICS, SLOT_PRICES, STACK_MAX, WEEKLY_BOOST, canUpgrade, equipRelic, fuseCost, fuseDuplicates, loadRelics, moveToPowerSlot, relicLuck, relicOfWeek, relicPower, saveRelics, setBonus, setComplete, slotCount, spareCopies, unequipRelic, upgradeCost, upgradeLevel, upgradeRelic, type Relic, type RelicRarity, type RelicState, type SpinResult, equipBest, unequipAll, totalLuck,
} from '../../relics/relics';
import { mastered50 } from '../../relics/mastery50';
import { SECRET_COSMETICS } from '../../relics/shopCosmetics';
import { LOADOUT_MODES } from '../../qol/relicLoadouts';
import { Modal } from '../Modal';
import { RelicLoadouts } from '../qol/RelicLoadouts';
import { Fold, Folds, PageArt, Section } from '../page/SimplePage';
import { RelicArt } from './RelicArt';
import { RelicMastery50 } from './RelicMastery50';
import { Reveal } from './SpinStage';
import { SecretCosmeticsSection } from './SecretCosmetics';
import { fmtLuck, pct, plural } from './relicText';

export type Commit = (fn: (s: RelicState) => RelicState | null) => void;
const luckNow = (s: RelicState, r: Relic) => relicLuck(r, s.owned[r.id] ?? 0, upgradeLevel(s, r.id), relicPower(s, r.id));
/** How many tiles show before "Show all": three rows on a phone. */
const FIRST_TILES = 12;

/** My relics: the ones in your slots, the ones on the bench, and the rest of the vault folded away. */
export function RelicCollection({ state, commit, discount, luck, busy, onShop, onFused }: { state: RelicState; commit: Commit; discount: number; luck: number; busy: boolean; onShop?: () => void; onFused: (r: SpinResult) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [rarity, setRarity] = useState<RelicRarity | 'all'>('all');
  const [all, setAll] = useState(false);
  const [mode, setMode] = useState<string>('General'), [secretQuery, setSecretQuery] = useState('');
  const [fused, setFused] = useState<SpinResult | null>(null);
  const has = (r: Relic) => (state.owned[r.id] ?? 0) > 0;
  const wanted = (text: string, q = query) => text.toLowerCase().includes(q.trim().toLowerCase());
  const best = [...RELICS].sort((a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity));
  const mine = best.filter(has), missing = best.filter(r => !has(r)), bench = mine.filter(r => !state.equipped.includes(r.id));
  const found = bench.filter(r => (rarity === 'all' || r.rarity === rarity) && wanted(`${r.name} ${r.blurb} ${r.rarity} luck coin`));
  const shown = all || query || rarity !== 'all' ? found : found.slice(0, FIRST_TILES);
  const sets = RELIC_SETS.filter(s => setComplete(state, s)).length;
  const fuses = RARITY_ORDER.slice(0, -1).filter(r => spareCopies(state, r) >= fuseCost(r)).length;
  const looks = SECRET_COSMETICS.filter(c => (state.cosmetics ?? []).includes(c.key)).length;
  const secrets = SECRET_RELICS.filter(s => wanted(`${s.name} ${s.ability} ${s.mode}`, secretQuery) && (mode === 'General' || s.mode.toLowerCase().includes(mode.toLowerCase())))
    .sort((a, b) => Number(state.secrets.includes(b.id)) - Number(state.secrets.includes(a.id)));

  return <>
    <Section title="In your slots" note={`${state.equipped.length}/${slotCount(state)} full · ${fmtLuck(luck)} luck`}>
      <Slots state={state} commit={commit} onOpen={setOpen} onShop={onShop} />
    </Section>

    {!mine.length ? <p className="pg-card pg-text">No relics yet. Open your first spin and it goes straight into a slot.</p>
      : !bench.length ? <p className="pg-card pg-text">Every relic you own is in a slot. New ones wait here once your slots are full.</p>
      : <Section title="On the bench" note={`${plural(bench.length, 'relic')} not in a slot`}>
        {bench.length > FIRST_TILES && <div className="relic-filter">
          <input type="search" aria-label="Search relic names and effects" placeholder="Search" value={query} onChange={e => setQuery(e.target.value)} />
          <select aria-label="Rarity" value={rarity} onChange={e => setRarity(e.target.value as RelicRarity | 'all')}>
            <option value="all">All rarities</option>{[...RARITY_ORDER].reverse().map(r => <option key={r} value={r}>{RELIC_RARITY[r].name}</option>)}
          </select>
        </div>}
        <div className="relic-tiles">{shown.map(r => <RelicTile key={r.id} relic={r} state={state} onOpen={() => setOpen(r.id)} />)}</div>
        {!found.length && <p className="pg-text">No relic on the bench matches.</p>}
        {shown.length < found.length && <button className="arena-secondary relic-all" type="button" onClick={() => setAll(true)}>Show all {found.length}</button>}
      </Section>}

    <Folds label="More in the vault">
      <Fold art="icon-mask" title="Still to find" note={missing.length ? `${plural(missing.length, 'relic')} left` : 'You have every relic'}>
        {missing.length ? <div className="relic-tiles small">{missing.map(r => <div key={r.id} className={`relic-tile missing r-${r.rarity}`}><RelicArt id={r.id} size={48} locked /><b>???</b><small>{RELIC_RARITY[r.rarity].name}{r.stack ? ' · stacks' : ''}</small></div>)}</div>
          : <p className="pg-text">Nothing left. That also opened Ultra Cheat.</p>}
      </Fold>
      <Fold art="icon-puzzle" title="Sets" note={`${sets} of ${RELIC_SETS.length} complete · +${setBonus(state)}% luck`}>
        <p className="pg-text">Own every relic in a set for bonus luck. They don't need a slot.</p>
        <div className="relic-sets">{RELIC_SETS.map(set => {
          const have = set.relics.filter(id => (state.owned[id] ?? 0) > 0).length;
          return <div key={set.id} className={`relic-set ${setComplete(state, set) ? 'done' : ''}`}>
            <b>{set.name} <em>+{set.bonus}%</em></b>
            <div className="relic-set-art">{set.relics.map(id => <span key={id} className={`r-${RELIC_BY_ID.get(id)!.rarity}`} title={(state.owned[id] ?? 0) > 0 ? RELIC_BY_ID.get(id)!.name : 'Undiscovered relic'}><RelicArt id={id} size={36} locked={!(state.owned[id] ?? 0)} /></span>)}</div>
            <small>{set.relics.map(id => ((state.owned[id] ?? 0) > 0 ? RELIC_BY_ID.get(id)!.name : '???')).join(' · ')}</small>
            <span className="relic-set-bar" role="img" aria-label={`${have} of ${set.relics.length}`}><i style={{ width: `${(have / set.relics.length) * 100}%` }} /></span>
          </div>;
        })}</div>
      </Fold>
      <Fold art="icon-forge" title="Fuse spares" note={`${FUSE_COST} spares make a rarer relic`} ready={fuses ? `${fuses} ready` : undefined}>
        <p className="pg-text">Every copy after your first is a spare. Fusing gives you a new relic one rarity up while there are any left. Stacking relics can't be fused.</p>
        {fused && <div className="relic-fused" role="status"><RelicArt id={fused.id} size={56} /><span className="vault-caption"><Reveal result={fused} /></span></div>}
        <ul className="relic-rows">{RARITY_ORDER.slice(0, -1).map((r, i) => {
          const have = spareCopies(state, r);
          return <li key={r} className={`r-${RARITY_ORDER[i + 1]}`}>
            <span><b>{RELIC_RARITY[r].name} → {RELIC_RARITY[RARITY_ORDER[i + 1]].name}</b><small>{have} of {fuseCost(r)} spares</small></span>
            <button className="arena-secondary" onClick={() => { const out = fuseDuplicates(loadRelics(), r); if (!out) return; saveRelics(out.state); setFused(out.result); onFused(out.result); }} disabled={busy || have < fuseCost(r)}>Fuse</button>
          </li>;
        })}</ul>
      </Fold>
      <Fold art="chest" title="Secrets" note={`${state.secrets.length} of ${SECRET_RELICS.length} secret relics · ${looks} of ${SECRET_COSMETICS.length} cosmetics`}>
        <p className="pg-text"><b>Secret relics</b> are abilities that always work, with no slot. Any normal spin has a {pct(SECRET_CHANCE)} chance at a regular Secret. Event Secrets need their event's spin, and mission Secrets need their feat.</p>
        <div className="relic-filter">
          <input type="search" aria-label="Search secret relics" placeholder="Search" value={secretQuery} onChange={e => setSecretQuery(e.target.value)} />
          <select aria-label="Mode" value={mode} onChange={e => setMode(e.target.value)}>{LOADOUT_MODES.map(m => <option key={m} value={m}>{m === 'General' ? 'All modes' : m}</option>)}</select>
        </div>
        {!secrets.length && <p className="pg-text">No Secret relic matches.</p>}
        <ul className="relic-rows">{secrets.map(s => {
          const got = state.secrets.includes(s.id);
          const how = s.event ? s.hint : s.earnedOnly ? s.feat : s.feat ? `${s.feat} Or any spin, by luck.` : 'Any spin, by luck alone.';
          return <li key={s.id} className={`r-secret ${got ? '' : 'missing'}`}><RelicArt id={got ? s.id : undefined} size={44} locked={!got} />
            <span><b>{s.name}</b><small>{s.mode}: {s.ability}</small>{!got && <small className="relic-secret-how">How to find it: {how}</small>}</span></li>;
        })}</ul>
        <SecretCosmeticsSection owned={state.cosmetics ?? []} />
      </Fold>
      <Fold art="achievements" title="Relic mastery" note={`${mine.filter(r => mastered50(state, r)).length} of ${RELICS.length} mastered · gold frames and titles`}><RelicMastery50 state={state} /></Fold>
      <Fold art="icon-bag" title="Saved loadouts" note="Keep a set of slots and swap back later"><RelicLoadouts state={state} commit={commit} /></Fold>
    </Folds>
    {open && RELIC_BY_ID.has(open) && <RelicSheet relic={RELIC_BY_ID.get(open)!} state={state} commit={commit} discount={discount} onClose={() => setOpen(null)} />}
  </>;
}

/** Your slots: press a relic to see it, take it out or upgrade it. */
function Slots({ state, commit, onOpen, onShop }: { state: RelicState; commit: Commit; onOpen: (id: string) => void; onShop?: () => void }) {
  const slots = slotCount(state), next = slots - BASE_SLOTS;
  const [undo, setUndo] = useState<{ equipped: string[]; text: string } | null>(null);
  const best = equipBest(state), gain = Math.round((totalLuck(best) - totalLuck(state)) * 100) / 100;
  const put = (change: (s: RelicState) => RelicState, text: string) => { setUndo({ equipped: state.equipped, text }); commit(change); };
  return <>
    <div className="relic-quick">
      <button type="button" className="arena-gold" disabled={gain <= 0} onClick={() => put(s => equipBest(s), 'Your best relics are in.')}>{gain > 0 ? `Equip best (+${fmtLuck(gain)} luck)` : 'Best relics equipped'}</button>
      <button type="button" className="arena-secondary" disabled={!state.equipped.length} onClick={() => put(unequipAll, 'All slots are empty.')}>Unequip all</button>
      {undo && <span role="status">{undo.text} <button type="button" className="link-button" onClick={() => { const back = undo.equipped; commit(s => ({ ...s, equipped: back.filter(id => (s.owned[id] ?? 0) > 0).slice(0, slotCount(s)) })); setUndo(null); }}>Undo</button></span>}
    </div>
    <div className="relic-slots">
      {Array.from({ length: slots }, (_, i) => {
        const r = RELIC_BY_ID.get(state.equipped[i] ?? '');
        if (!r) return <div key={i} className="relic-socket empty"><small>Empty</small></div>;
        return <button key={r.id} type="button" className={`relic-socket r-${r.rarity}`} onClick={() => onOpen(r.id)} aria-label={`${r.name}, ${fmtLuck(luckNow(state, r))} luck`}>
          <RelicArt id={r.id} size={48} /><small>{fmtLuck(luckNow(state, r))}</small>
        </button>;
      })}
      {next < EXTRA_SLOTS && <button type="button" className="relic-socket locked" onClick={onShop} disabled={!onShop} aria-label={`Buy slot ${slots + 1} in the shop for ${SLOT_PRICES[next].toLocaleString()} coins`}><PageArt name="icon-slot" /><small>{SLOT_PRICES[next] >= 1e6 ? `${SLOT_PRICES[next] / 1e6}M` : SLOT_PRICES[next].toLocaleString()}</small></button>}
    </div>
    {state.equipped.length === MAX_SLOTS && <label className="relic-mode">Double-power slot <select value={state.equipped[MAX_SLOTS - 1]} onChange={e => commit(s => moveToPowerSlot(s, e.target.value))}>{state.equipped.map(id => <option key={id} value={id}>{RELIC_BY_ID.get(id)?.name}</option>)}</select></label>}
  </>;
}

function RelicTile({ relic: r, state, onOpen }: { relic: Relic; state: RelicState; onOpen: () => void }) {
  const n = state.owned[r.id] ?? 0, up = upgradeLevel(state, r.id);
  return <button type="button" className={`relic-tile r-${r.rarity} ${mastered50(state, r) ? 'mastered' : ''}`} onClick={onOpen}
    aria-label={`${r.name}, ${RELIC_RARITY[r.rarity].name}${up ? ', upgraded' : ''}`}>
    <RelicArt id={r.id} size={56} /><b>{r.name}</b>
    <small>{fmtLuck(luckNow(state, r))}{r.stack ? ` · ${Math.min(n, STACK_MAX)}/${STACK_MAX}` : up ? ' ★' : ''}</small>
  </button>;
}

/** One relic: what it does, in or out of a slot, and its upgrade. */
export function RelicSheet({ relic: r, state, commit, discount, onClose }: { relic: Relic; state: RelicState; commit: Commit; discount: number; onClose: () => void }) {
  const n = state.owned[r.id] ?? 0, up = upgradeLevel(state, r.id), cost = upgradeCost(state, r, discount), on = state.equipped.includes(r.id), power = relicPower(state, r.id);
  const full = !on && state.equipped.length >= slotCount(state), star = relicOfWeek().id === r.id;
  return <Modal label={r.name} onClose={onClose} className="arena-dialog relic-sheet-dialog">
    <div className={`relic-sheet r-${r.rarity} ${mastered50(state, r) ? 'mastered' : ''}`}>
      <RelicArt id={r.id} size={128} />
      <span className={`vault-tag r-${r.rarity}`}>{RELIC_RARITY[r.rarity].name}{up ? ' · upgraded' : ''}{mastered50(state, r) ? ' · mastered' : ''}</span>
      <h2>{r.name}</h2>
      <p>{r.blurb}</p>
      <p><b>{fmtLuck(relicLuck(r, n, up, power))} luck</b> in a slot{r.stack ? ` · ${Math.min(n, STACK_MAX)} of ${STACK_MAX} stacked` : n > 1 ? ` · found ${n} times` : ''}{star ? ` · relic of the week: +${WEEKLY_BOOST * 100}% more` : ''}</p>
      {full && <p className="relic-sheet-full">Your slots are full. Take a relic out first.</p>}
      <div className="relic-sheet-actions">
        <button className={on ? 'arena-secondary' : 'arena-gold'} data-dialog-focus onClick={() => commit(s => (s.equipped.includes(r.id) ? unequipRelic(s, r.id) : equipRelic(s, r.id)))} disabled={full}>{on ? 'Take out of its slot' : 'Put in a slot'}</button>
        {canUpgrade(state, r) && <button className="arena-secondary" onClick={() => commit(s => upgradeRelic(s, r.id, discount))} disabled={state.coins < cost.coins || (state.gems ?? 0) < cost.gems}>Upgrade to {fmtLuck(relicLuck(r, 1, up + 1, power))}: {cost.coins.toLocaleString()} coins{cost.gems ? ` + ${cost.gems} gems` : ''}</button>}
        <button className="arena-secondary" onClick={onClose}>Close</button>
      </div>
    </div>
  </Modal>;
}
