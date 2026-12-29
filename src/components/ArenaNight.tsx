import { useEffect, useState } from 'react';
import { useAccount } from '../cloud/account';
import { NIGHT_COSTUMES, NIGHT_EVENT, NIGHT_PRICE, NIGHT_SEASON_PRICE, buyNight, buyNightSeason, nightPaid, pickNight, readNight, rememberNight, seasonPaid, type NightCostume, type NightKeys, type NightLook } from '../arena/arenaNight';
import { RELICS_EVENT, loadRelics, saveRelics } from '../relics/relics';
import type { TeamIdentity } from '../simulation/teamIdentity';
import { UndoPurchase } from './qol/UndoPurchase';
import './arenaNight.css';

/** Tonight's look when this game is paid for, or null. */
export function useArenaNight(keys: NightKeys | null | undefined): NightLook | null {
  const read = () => (keys && nightPaid(loadRelics(), keys) ? readNight().look : null);
  const [, bump] = useState(0);
  useEffect(() => { const on = () => bump(n => n + 1); for (const e of [NIGHT_EVENT, RELICS_EVENT]) window.addEventListener(e, on); return () => { for (const e of [NIGHT_EVENT, RELICS_EVENT]) window.removeEventListener(e, on); }; }, []);
  // Read as text so the court only redraws when the look itself changes.
  const text = JSON.stringify(read());
  const [look, setLook] = useState<NightLook | null>(() => JSON.parse(text) as NightLook | null), [seen, setSeen] = useState(text);
  if (seen !== text) { setSeen(text); setLook(JSON.parse(text) as NightLook | null); }
  return look;
}

/** Under a home game: pay for the night or the season, then pick what the building wears. */
export function ArenaNightPanel({ keys, team }: { keys: NightKeys; team: string }) {
  const account = useAccount(), look = useArenaNight(keys), wallet = loadRelics(), short = NIGHT_PRICE - wallet.coins;
  const set = (patch: Partial<NightLook>) => { if (look) pickNight({ ...look, ...patch }); };
  return <details className="watch-options arena-night"><summary>Arena night{look ? ': On' : ''}</summary><div>
    {look ? <>
      <label><input type="checkbox" checked={look.lights} onChange={e => set({ lights: e.target.checked })} /> Light show</label>
      <label><input type="checkbox" checked={look.crowd} onChange={e => set({ crowd: e.target.checked })} /> One-colour crowd</label>
      <label>Mascot<select aria-label="Mascot costume" value={look.costume} onChange={e => set({ costume: e.target.value as NightCostume })}>{NIGHT_COSTUMES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    </> : <p>A light show, the whole crowd in your colour and a mascot in costume. It's only for show: tickets and results stay the same.</p>}
    {!look && <UndoPurchase accountId={account.userId} disabled={short > 0} purchase={() => { const next = buyNight(loadRelics(), team); if (next) { saveRelics(next); rememberNight(keys.game); } }}>This game · {NIGHT_PRICE} coins</UndoPurchase>}
    {!seasonPaid(wallet, keys) && <UndoPurchase accountId={account.userId} disabled={wallet.coins < NIGHT_SEASON_PRICE} purchase={() => { const next = buyNightSeason(loadRelics(), keys, team); if (next) saveRelics(next); }}>All season · {NIGHT_SEASON_PRICE} coins</UndoPurchase>}
    {!look && <small>You have {wallet.coins.toLocaleString()} coins.</small>}
  </div></details>;
}

/** Scattered, but the same every time. */
const PHONES = Array.from({ length: 70 }, (_, i) => { const h = Math.imul((i + 7) ^ ((i + 7) >>> 3), 0x45d9f3b) >>> 0, k = Math.imul(h ^ (h >>> 13), 0x27d4eb2d) >>> 0; return [h % 1260, k % 997]; });
const BEAMS = [-90, 90, 270, 500, 730, 910, 1090];
/** Moving beams from the rafters, a darker bowl, phone lights in the stands and colour pools on the floor. */
export function LightShow({ identity }: { identity: TeamIdentity }) {
  const c = [identity.primary, '#ffffff', identity.secondary];
  return <g data-testid="arena-light-show" pointerEvents="none">
    <path d="M-140 -175H1140V64H-140ZM-140 556H1140V690H-140Z" fill="#04020c" opacity=".3" />
    {Array.from({ length: 70 }, (_, i) => <rect key={i} className={`night-phone night-phone-${i % 4}`} x={-130 + PHONES[i][0]} y={i % 3 ? -168 + PHONES[i][1] % 160 : 606 + PHONES[i][1] % 70} width="3" height="3" fill="#f4fbff" />)}
    {BEAMS.map((x, i) => <g key={x} transform={`translate(${x} -175)`}><g className={`night-beam night-beam-${i % 3}`}><path d="M-7 0H7L78 420H-78Z" fill={c[i % 3]} opacity={i % 3 === 1 ? 0.1 : 0.2} /><path d="M-3 0H3L30 420H-30Z" fill="#ffffff" opacity=".1" /></g><path d="M-13 -4H13V10H-13Z" fill="#0b0a14" /><path d="M-7 6H7V12H-7Z" fill="#fff8d8" /></g>)}
    {[180, 380, 620, 820].map((x, i) => <ellipse key={x} className={`court-spot court-spot-${i % 2}`} cx={x} cy={i % 2 ? 210 : 410} rx="62" ry="30" fill={c[(i % 2) * 2]} opacity=".2" />)}
  </g>;
}
