import { useState } from 'react';
import { useAccount } from '../../cloud/account';
import { loadPets, lookOf } from '../../profile/pets';
import { PetSprite } from '../locker/PetSprite';
import type { FloorId } from '../../profile/profile';
import type { PetAccessory } from '../../profile/pets';
import { WEEKLY_LOOKS, buyWeeklyLook, looksThisWeek, weeksUntil, type WeeklyLook } from '../../relics/weeklyLooks';
import { wearWeeklyLook } from '../../relics/wearCosmetic';
import { CourtFloorPreview, PhonePreview } from '../ProfilePreviews';
import { UndoPurchase } from '../qol/UndoPurchase';
import { FrameReward } from '../AvatarFrame';
import { Price, type ShopProps } from './shopParts';
import './weeklyLooks.css';

const TILES = ['#2fa7a0', '#ffd166', '#e85d5d', '#4b7bd8', '#f4f0e6'];
/** A small share card in one of the four weekly frames (the full-size ones are drawn in share/cardThemes.ts). */
function CardFrameArt({ id }: { id: string }) {
  const [bg, a, b] = ({ chalk: ['#1f4034', '#f4f0e6', '#ffd166'], ticket: ['#e2cc9a', '#c8102e', '#7a4a24'], varsity: ['#16294f', '#f4ecd8', '#ff5a64'], mosaic: ['#0e2833', '#5fd6cd', '#ffd166'] } as Record<string, string[]>)[id] ?? ['#0e1522', '#f47b20', '#ffd166'];
  return <svg width="96" height="54" viewBox="0 0 96 54" shapeRendering="crispEdges" aria-hidden="true">
    <path d="M0 0h96v54H0z" fill={bg} />
    {id === 'chalk' && <><path d="M0 0h96v54H0zM3 3v48h90V3z" fill="#a9743f" fillRule="evenodd" /><path d="M58 40h3v-2h3v-3h3v-4h3v-5h3v-6h2M74 17l4 3M74 23l3 -3M66 12l5 5M71 12l-5 5M80 34l5 5M85 34l-5 5" stroke="#dfe9e2" fill="none" /></>}
    {id === 'ticket' && <><path d="M0 4h96v3H0zM0 47h96v3H0z" fill="#c8102e" />{[2, 11, 20, 29, 38, 47].map(y => <path key={y} d={`M0 ${y}h3v5h-3zM93 ${y}h3v5h-3z`} fill="#13213a" />)}<path d="M84 7v40" stroke="#7a4a24" strokeDasharray="2 2" /></>}
    {id === 'varsity' && <>{[0, 44].map(y => <g key={y}><path d={`M0 ${y}h96v10H0z`} fill="#c8102e" /><path d={`M0 ${y + 2}h96v2H0zM0 ${y + 6}h96v2H0z`} fill="#f4ecd8" /></g>)}</>}
    {id === 'mosaic' && Array.from({ length: 24 }, (_, i) => <g key={i}><path d={`M${i * 4} 0h3v3h-3z`} fill={TILES[(i * 7) % 5]} /><path d={`M${i * 4} 4h3v3h-3z`} fill={TILES[(i * 3 + 2) % 5]} /><path d={`M${i * 4} 47h3v3h-3z`} fill={TILES[(i * 4 + 1) % 5]} /><path d={`M${i * 4} 51h3v3h-3z`} fill={TILES[(i * 2 + 3) % 5]} /></g>)}
    <path d="M12 15h13v13H12z" fill={b} /><path d="M29 15h24v4H29z" fill={a} /><path d="M29 22h16v2H29z" fill={a} opacity=".6" />
    <path d="M12 33h10v6H12zM25 33h10v6H25zM38 33h10v6H38z" fill={a} opacity=".35" />
  </svg>;
}

/** A look as it will look: pet outfits on your own pet. */
function LookArt({ look }: { look: WeeklyLook }) {
  if (look.kind === 'floor') return <span className="shop-cosmetic-art"><CourtFloorPreview floor={look.id as FloorId} width={92} /></span>;
  if (look.kind === 'look') return <span className="shop-cosmetic-art"><i className="look-scene" data-theme-preview={look.id} aria-hidden="true"><i /></i></span>;
  if (look.kind === 'frame') return <span className="shop-cosmetic-art"><CardFrameArt id={look.id} /></span>;
  if (look.kind === 'phone') return <span className="shop-cosmetic-art"><PhonePreview phone={look.id} size={32} /></span>;
  if (look.kind === 'avatarFrame') return <span className="shop-cosmetic-art"><FrameReward id={look.id} size={58} /></span>;
  const pets = loadPets(), id = pets.equipped ?? 'cat';
  return <span className="shop-cosmetic-art"><PetSprite id={id} look={{ ...lookOf(pets, id), accessory: look.id as PetAccessory }} size={52} /></span>;
}

/** The four cheap looks on show this week. */
export function WeeklyLooks({ state, commit, busy }: ShopProps) {
  const account = useAccount(), [worn, setWorn] = useState<string | null>(null), owned = state.cosmetics ?? [];
  return <div className="relic-tiles shop-deals">{looksThisWeek().map(l => <div key={l.key} className="relic-tile shop-tile shop-look">
    <LookArt look={l} /><b>{l.name}</b><small>{l.label}</small>
    {owned.includes(l.key)
      ? <button className="arena-secondary" onClick={() => { wearWeeklyLook(l); setWorn(l.key); }} disabled={worn === l.key}>{worn === l.key ? 'Wearing it' : 'Equip'}</button>
      : <UndoPurchase short className="arena-secondary" label={`Buy ${l.name} for ${l.price.toLocaleString()} coins`} accountId={account.userId} purchase={() => commit(s => buyWeeklyLook(s, l.key))} disabled={busy || state.coins < l.price}><Price amount={l.price} /></UndoPurchase>}
  </div>)}</div>;
}

/** All 24, and when each is on show. */
export function AllWeeklyLooks({ state }: Pick<ShopProps, 'state'>) {
  const owned = state.cosmetics ?? [];
  return <div className="relic-tiles">{WEEKLY_LOOKS.map(l => {
    const wait = weeksUntil(l.key), mine = owned.includes(l.key);
    return <div key={l.key} className={`relic-tile shop-tile shop-look ${mine ? 'owned' : ''}`}><LookArt look={l} /><b>{l.name}</b><small>{l.label} · {l.price.toLocaleString()}</small>
      <small className={mine ? 'shop-owned' : ''}>{mine ? 'Owned' : wait === 0 ? 'On show now' : wait === 1 ? 'Next week' : `In ${wait} weeks`}</small></div>;
  })}</div>;
}
