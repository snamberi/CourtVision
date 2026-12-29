import { useEffect, useState, type ReactNode } from 'react';
import { useAccount } from '../../cloud/account';
import { hasOwnerAccess } from '../../profile/ownerAccess';
import { RELICS_EVENT, loadRelics, saveRelics } from '../../relics/relics';
import { ROOMS_EVENT, ROOM_PIECES, ROOM_SLOTS, SHELL_COVERS, buyRoomPiece, placePiece, readRoom, type RoomId, type RoomLook, type RoomPiece, type RoomSlot } from '../../rooms/rooms';
import { UndoPurchase } from '../qol/UndoPurchase';
import { RoomScene, type RoomFacts } from './RoomScene';
import { SLOT_BOX, drawPiece, type RoomColors } from './roomArt';
import './rooms.css';

/** One room with its decorating panel, closed until you want it. Trying a piece is free; it stays once you buy it. */
export function RoomDecorator({ room, colors, facts, person, label }: { room: RoomId; colors: RoomColors; facts?: RoomFacts; person?: ReactNode; label: string }) {
  const account = useAccount(), [, bump] = useState(0), [slot, setSlot] = useState<RoomSlot | null>(null), [trying, setTrying] = useState<RoomPiece | null>(null);
  useEffect(() => { const on = () => bump(n => n + 1); for (const e of [RELICS_EVENT, ROOMS_EVENT]) window.addEventListener(e, on); return () => { for (const e of [RELICS_EVENT, ROOMS_EVENT]) window.removeEventListener(e, on); }; }, []);
  const wallet = loadRelics(), owned = wallet.cosmetics ?? [], owner = hasOwnerAccess(), look = readRoom(room, owner ? null : owned);
  const mine = (x: RoomPiece) => owner || owned.includes(x.key);
  // Trying on a wall, floor or window looks past a full room that would hide it.
  const shown: RoomLook = trying ? { ...look, [trying.slot]: trying.id } : { ...look };
  if (trying && SHELL_COVERS.includes(trying.slot)) delete shown.shell;
  const pick = (x: RoomPiece) => { if (mine(x)) { placePiece(room, x.slot, x.id); if (SHELL_COVERS.includes(x.slot)) placePiece(room, 'shell', null); setTrying(null); } else setTrying(trying?.id === x.id ? null : x); };
  const buy = (x: RoomPiece) => { const next = buyRoomPiece(loadRelics(), x.id); if (!next) return; saveRelics(next); placePiece(room, x.slot, x.id); if (SHELL_COVERS.includes(x.slot)) placePiece(room, 'shell', null); setTrying(null); };
  const def = slot && ROOM_SLOTS.find(x => x.id === slot)!, pieces = ROOM_PIECES.filter(x => x.slot === slot), short = trying ? trying.price - wallet.coins : 0;
  return <section className="room-card" aria-label={label}>
    <RoomScene room={room} look={shown} colors={colors} facts={facts} person={person} label={label} />
    {!slot ? <div className="room-actions"><button type="button" onClick={() => setSlot('wall')}>Decorate</button><small>{ROOM_PIECES.filter(mine).length} of {ROOM_PIECES.length} pieces yours</small></div> : <>
      <div className="room-slots" role="radiogroup" aria-label="Part of the room">{ROOM_SLOTS.map(x => <button key={x.id} type="button" role="radio" aria-checked={slot === x.id} className={slot === x.id ? 'active' : ''} onClick={() => { setSlot(x.id); setTrying(null); }}>{x.name}</button>)}</div>
      <div className="room-pieces" role="radiogroup" aria-label={def!.name}>
        <button type="button" role="radio" aria-checked={!look[slot] && !trying} className={!look[slot] && !trying ? 'active' : ''} aria-label={`${def!.free}, free`} onClick={() => { placePiece(room, slot, null); setTrying(null); }}><svg viewBox={SLOT_BOX[slot]} shapeRendering="crispEdges" aria-hidden="true">{drawPiece(slot, '', colors)}</svg><b>{def!.free}</b><small>Free</small></button>
        {pieces.map(x => { const on = trying ? trying.id === x.id : look[slot] === x.id; return <button key={x.id} type="button" role="radio" aria-checked={on} aria-label={`${x.name}, ${mine(x) ? 'yours' : `${x.price.toLocaleString()} coins`}`} className={on ? 'active' : ''} onClick={() => pick(x)}>
          <svg viewBox={SLOT_BOX[slot]} shapeRendering="crispEdges" aria-hidden="true">{drawPiece(slot, x.id, colors)}</svg><b>{x.name}</b><small>{mine(x) ? 'Yours' : `${x.price.toLocaleString()} coins`}</small></button>; })}
      </div>
      <div className="room-actions">
        {trying && <><UndoPurchase accountId={account.userId} disabled={short > 0} purchase={() => buy(trying)}>Buy {trying.name} · {trying.price.toLocaleString()} coins</UndoPurchase><small>{short > 0 ? `You have ${wallet.coins.toLocaleString()} coins, ${short.toLocaleString()} short.` : 'Works in your office and your locker room.'}</small></>}
        <button type="button" onClick={() => { setSlot(null); setTrying(null); }}>Done</button>
      </div></>}
  </section>;
}
