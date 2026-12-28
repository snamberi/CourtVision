import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RELICS, RELIC_BY_ID, RELIC_RARITY, SECRET_BY_ID, STACK_LUCK, STACK_MAX, type SpinResult } from '../../relics/relics';
import { burst, celebrate } from '../../fx/effects';
import { PageArt } from '../page/SimplePage';
import { RelicArt } from './RelicArt';
import { rank, reduceMotion, shownLuck } from './relicText';

const nameOf = (r: SpinResult) => (r.kind === 'secret' ? SECRET_BY_ID.get(r.id as never)?.name : RELIC_BY_ID.get(r.id)?.name) ?? r.id;
const rarityName = (r: SpinResult) => (r.kind === 'secret' ? 'Secret' : RELIC_RARITY[r.rarity as keyof typeof RELIC_RARITY].name);

/** The stand in the spotlight: a waiting crate, the reel while it opens, then the relic (or a tray of them). */
export function SpinStage({ rolling, result, batch, idle, children }: { rolling: boolean; result: SpinResult | null; batch: SpinResult[] | null; /** Said under the waiting crate. */ idle: ReactNode; children?: ReactNode }) {
  const landed = !rolling && result;
  return <section className="vault-stage" aria-label="Relic spins">
    <div aria-live="polite">
      {!rolling && batch ? <BatchSummary results={batch} /> : <>
        <div className={`vault-scene ${rolling ? 'rolling' : ''} ${landed ? `landed r-${result.rarity}` : ''}`}>
          <PageArt name="stage" className="vault-backdrop" />
          {rolling ? <><PageArt name="crate-open" className="vault-crate" /><SpinReel /></>
            : landed ? <><i className="vault-glow" aria-hidden="true" /><RelicArt id={result.id} size={128} /></>
            : <PageArt name="crate" className="vault-crate" />}
        </div>
        <div className="vault-caption">{rolling ? <b>Opening…</b> : landed ? <Reveal result={result} /> : idle}</div>
      </>}
    </div>
    {children}
  </section>;
}

/** While a spin rolls: relic art flicking past like a slot machine reel. */
function SpinReel() {
  const [i, setI] = useState(() => Math.floor(Math.random() * RELICS.length));
  useEffect(() => { if (reduceMotion()) return; const t = window.setInterval(() => setI(n => (n + 7) % RELICS.length), 80); return () => window.clearInterval(t); }, []);
  const r = RELICS[i];
  return <span className={`relic-reel r-${r.rarity}`}><RelicArt id={r.id} size={96} /></span>;
}

/** What you got, in words. */
export function Reveal({ result }: { result: SpinResult }) {
  if (result.kind === 'secret') {
    const s = SECRET_BY_ID.get(result.id as never)!;
    return <><span className="vault-tag r-secret">Secret relic</span><b>{s.name}</b><small>{s.mode}: {s.ability}</small></>;
  }
  const r = RELIC_BY_ID.get(result.id)!, rar = RELIC_RARITY[r.rarity];
  const tag = result.duplicate ? 'duplicate' : result.stack && result.stack > 1 ? `stack ${result.stack}/${STACK_MAX}` : 'new';
  return <><span className={`vault-tag r-${r.rarity}`}>{result.lucky ? 'Lucky Spin · ' : ''}{rar.name} · {tag}</span><b>{r.name}</b>
    <small>{result.duplicate ? `${r.stack ? 'Fully stacked already' : 'You already had it'}: +${result.coins} coins.` : r.stack ? `+${shownLuck(STACK_LUCK)}% luck (${result.stack}/${STACK_MAX} stacked). ${r.blurb}` : `+${shownLuck(rar.luck)}% luck. ${r.blurb}`}</small></>;
}

/** Several spins at once: a tray of what came out, best first. */
function BatchSummary({ results }: { results: SpinResult[] }) {
  const coins = results.reduce((n, r) => n + r.coins, 0);
  const best = [...results].sort((a, b) => rank(b) - rank(a));
  return <div className="vault-tray">
    <p><b>{results.length} relics opened</b>{coins > 0 && <small> · +{coins.toLocaleString()} coins from duplicates</small>}</p>
    <ul>{best.map((r, i) => <li key={i} className={`relic-tile r-${r.rarity}`}><RelicArt id={r.id} size={56} /><b>{nameOf(r)}</b><small>{r.duplicate ? `+${r.coins} coins` : r.stack ? `Stack ${r.stack}/${STACK_MAX}` : 'New'}</small></li>)}</ul>
  </div>;
}

/** The full-screen moment for a Legendary, Mythic or secret relic, with a share button. */
export function BigReveal({ result, onClose }: { result: SpinResult; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const [shared, setShared] = useState('');
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', on);
    return () => { window.removeEventListener('keydown', on); prev?.focus?.(); };
  }, [onClose]);
  const name = nameOf(result), rarity = rarityName(result);
  // The rarer the pull, the bigger the party.
  useEffect(() => {
    const big = /mythic|legendary|secret/i.test(rarity);
    if (big) celebrate(['#ffd166', '#c18cff', '#f4f0e6']); else burst({ x: innerWidth / 2, y: innerHeight * 0.4 }, { count: 30, power: 6 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const text = `I just pulled ${name} (${rarity} relic) in Court Vision! https://courtvisiongame.com`;
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ text }); setShared('Shared!'); }
      else { await navigator.clipboard.writeText(text); setShared('Copied to your clipboard.'); }
    } catch { setShared(''); }
  };
  const relic = result.kind === 'relic' ? RELIC_BY_ID.get(result.id) : undefined, secret = result.kind === 'secret' ? SECRET_BY_ID.get(result.id as never) : undefined;
  return <div className="relic-big-backdrop" onClick={onClose}>
    <div className={`relic-big r-${result.rarity}`} role="dialog" aria-modal="true" aria-label={`${rarity} relic: ${name}`} onClick={e => e.stopPropagation()}>
      <div className="relic-big-rays" aria-hidden="true" />
      <RelicArt id={result.id} size={192} />
      <span className="pixel-eyebrow">{result.kind === 'secret' ? 'SECRET RELIC UNCOVERED' : `${rarity.toUpperCase()} RELIC`}</span>
      <h2>{name}</h2>
      <p>{secret ? `${secret.mode}: ${secret.ability}` : relic?.blurb}</p>
      <div className="relic-big-actions"><button className="primary" onClick={share}>Share</button><button ref={close} onClick={onClose}>Nice!</button></div>
      {shared && <small role="status">{shared}</small>}
    </div>
  </div>;
}
