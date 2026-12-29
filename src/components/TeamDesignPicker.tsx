import { useEffect, useState } from 'react';
import { useAccount } from '../cloud/account';
import { hasOwnerAccess } from '../profile/ownerAccess';
import { RELICS_EVENT, loadRelics, saveRelics, spendCoins, type RelicState } from '../relics/relics';
import { COURT_DESIGNS, JERSEY_DESIGNS, designOwned, type TeamDesign } from '../simulation/teamDesigns';
import type { TeamIdentity } from '../simulation/teamIdentity';
import { CourtDesignPreview } from './CourtDesign';
import { PlayerAvatar } from './PlayerAvatar';
import { UndoPurchase } from './qol/UndoPurchase';
import './teamDesigns.css';

/** Buys a jersey or a court once, for every team in every save. */
export function buyTeamDesign(s: RelicState, d: TeamDesign<string>): RelicState | null {
  if (!d.key || (s.cosmetics ?? []).includes(d.key)) return null;
  const paid = spendCoins(s, d.price, `${d.name} ${d.key.startsWith('team-court') ? 'court' : 'jersey'}`);
  return paid && { ...paid, cosmetics: [...(paid.cosmetics ?? []), d.key] };
}
/** The designs on this draft that still have to be bought. */
export const unboughtDesigns = (draft: TeamIdentity, owned: readonly string[]) => (hasOwnerAccess() ? [] : [JERSEY_DESIGNS.find(d => d.id === draft.jerseyStyle), COURT_DESIGNS.find(d => d.id === draft.courtDesign)].filter((d): d is TeamDesign<never> => !!d && !designOwned(d, owned)));

export function useDesignWallet() {
  const [state, setState] = useState(loadRelics);
  useEffect(() => { const bump = () => setState(loadRelics()); window.addEventListener(RELICS_EVENT, bump); return () => window.removeEventListener(RELICS_EVENT, bump); }, []);
  return state;
}

/** Jersey patterns and painted courts to try on the team. Tap one to see it; buy it to save it. */
export function TeamDesignPicker({ draft, onDraft, playerId, number }: { draft: TeamIdentity; onDraft: (d: TeamIdentity) => void; playerId: string; number: number }) {
  const account = useAccount(), wallet = useDesignWallet(), owned = wallet.cosmetics ?? [], owner = hasOwnerAccess();
  const tag = (d: TeamDesign<string>) => (!d.key ? 'Free' : owner || owned.includes(d.key) ? 'Yours' : `${d.price.toLocaleString()} coins`);
  const need = unboughtDesigns(draft, owned);
  return <div className="team-designs">
    <h4>Jerseys <small>Buy once, use on any team you run</small></h4>
    <div className="team-design-row" role="radiogroup" aria-label="Jersey patterns">{JERSEY_DESIGNS.map(d => <button key={d.id} type="button" role="radio" aria-checked={draft.jerseyStyle === d.id} aria-label={`${d.name}, ${tag(d)}`} className={draft.jerseyStyle === d.id ? 'active' : ''} onClick={() => onDraft({ ...draft, jerseyStyle: d.id })}>
      <PlayerAvatar playerId={playerId} primaryColor={draft.primary} secondaryColor={draft.secondary} jerseyStyle={d.id} jerseyNumber={number} mode="full" size={62} /><b>{d.name}</b><small>{tag(d)}</small></button>)}</div>
    <h4>Painted courts</h4>
    <div className="team-design-row" role="radiogroup" aria-label="Painted courts">{[null, ...COURT_DESIGNS].map(d => { const on = (draft.courtDesign ?? null) === (d?.id ?? null); return <button key={d?.id ?? 'plain'} type="button" role="radio" aria-checked={on} aria-label={d ? `${d.name}, ${tag(d)}` : 'Plain floor, free'} className={on ? 'active' : ''} onClick={() => { const next = { ...draft }; if (d) next.courtDesign = d.id; else delete next.courtDesign; onDraft(next); }}>
      <CourtDesignPreview design={d?.id ?? null} paint={draft.courtPaint} trim={draft.courtApron} /><b>{d?.name ?? 'Plain floor'}</b><small>{d ? tag(d) : 'Free'}</small></button>; })}</div>
    {need.map((d: TeamDesign<string>) => <div key={d.key} className="team-design-buy"><UndoPurchase accountId={account.userId} disabled={wallet.coins < d.price} purchase={() => { const next = buyTeamDesign(loadRelics(), d); if (next) saveRelics(next); }}>Buy {d.name} · {d.price.toLocaleString()} coins</UndoPurchase>
      <small>{wallet.coins < d.price ? `You have ${wallet.coins.toLocaleString()} coins, ${(d.price - wallet.coins).toLocaleString()} short.` : 'You can look for free. Buy it to save it.'}</small></div>)}
  </div>;
}
