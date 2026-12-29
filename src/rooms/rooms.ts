import { spendCoins, type RelicState } from '../relics/relics';

/*
 * Your Franchise office and your career locker room. A piece is bought once with coins and can stand in both rooms.
 * They are only decoration. What stands where is a short list in its own save key, synced like your equipped looks.
 */
export type RoomId = 'office' | 'locker';
export type RoomSlot = 'shell' | 'wall' | 'floor' | 'view' | 'art' | 'light' | 'seat' | 'corner' | 'rug';
export interface RoomPiece { id: string; slot: RoomSlot; name: string; price: number; key: string }
export const ROOM_SLOTS: { id: RoomSlot; name: string; free: string }[] = [
  { id: 'wall', name: 'Wall', free: 'Plain wall' }, { id: 'floor', name: 'Floor', free: 'Plain boards' }, { id: 'view', name: 'Window', free: 'Evening street' }, { id: 'art', name: 'Wall art', free: 'Nothing' },
  { id: 'light', name: 'Light', free: 'Nothing' }, { id: 'seat', name: 'Seat', free: 'Folding chair' }, { id: 'corner', name: 'Corner', free: 'Nothing' }, { id: 'rug', name: 'Rug', free: 'No rug' }, { id: 'shell', name: 'Full rooms', free: 'Your own walls' },
];
const p = (slot: RoomSlot, id: string, name: string, price: number): RoomPiece => ({ slot, id, name, price, key: `room-${id}` });
export const ROOM_PIECES: RoomPiece[] = [
  p('wall', 'panels', 'Navy panels', 300), p('wall', 'brick', 'Brick', 400), p('wall', 'stripes', 'Team stripes', 500), p('wall', 'wood', 'Wood panels', 600), p('wall', 'marble', 'Marble', 1500),
  p('floor', 'walnut', 'Walnut boards', 300), p('floor', 'tiles', 'Checker tiles', 400), p('floor', 'carpet', 'Team carpet', 500), p('floor', 'marblefloor', 'Marble floor', 1500),
  p('view', 'snow', 'Snowy pines', 700), p('view', 'city', 'City at night', 800), p('view', 'beach', 'Beach', 800), p('view', 'mountains', 'Mountains', 800), p('view', 'court', 'Practice court', 1200),
  p('art', 'painting', 'Ball painting', 300), p('art', 'records', 'Record covers', 500), p('art', 'play', 'Neon play', 600), p('art', 'neon', 'Neon ball sign', 900), p('art', 'goldball', 'Gold ball', 1200),
  p('light', 'lamp', 'Floor lamp', 200), p('light', 'lava', 'Lava lamp', 300), p('light', 'tubes', 'Neon tubes', 800), p('light', 'chandelier', 'Chandelier', 2000),
  p('seat', 'beanbag', 'Beanbag', 250), p('seat', 'sofa', 'Team sofa', 600), p('seat', 'leather', 'Leather chair', 900), p('seat', 'massage', 'Massage chair', 1800), p('seat', 'throne', 'Throne', 2500),
  p('corner', 'cactus', 'Cactus', 200), p('corner', 'palm', 'Palm', 250), p('corner', 'minihoop', 'Mini hoop', 500), p('corner', 'popcorn', 'Popcorn cart', 700), p('corner', 'jukebox', 'Jukebox', 1200), p('corner', 'aquarium', 'Aquarium', 1500), p('corner', 'arcade', 'Arcade machine', 1800),
  p('rug', 'roundrug', 'Team rug', 200), p('rug', 'striperug', 'Striped rug', 250), p('rug', 'ballrug', 'Ball rug', 350), p('rug', 'starrug', 'Star rug', 400),
  p('shell', 'beachhouse', 'Beach house', 4000), p('shell', 'castle', 'Castle', 5000), p('shell', 'space', 'Space station', 6000), p('shell', 'vault', 'Gold vault', 8000), p('shell', 'penthouse', 'Penthouse', 60_000),
];
export const ROOM_PIECE = new Map(ROOM_PIECES.map(x => [x.id, x]));
/** A full room brings its own wall, floor and window. */
export const SHELL_COVERS: RoomSlot[] = ['wall', 'floor', 'view'];

export type RoomLook = Partial<Record<RoomSlot, string>>;
export const ROOMS_KEY = 'cv-rooms', ROOMS_EVENT = 'cv-rooms-changed';
/** What stands in a room, with only pieces you own (or `owned` null for anything, to try one on). */
export function cleanRoom(raw: unknown, owned: readonly string[] | null): RoomLook {
  const out: RoomLook = {};
  if (raw && typeof raw === 'object') for (const { id } of ROOM_SLOTS) { const x = ROOM_PIECE.get((raw as Record<string, string>)[id]); if (x?.slot === id && (!owned || owned.includes(x.key))) out[id] = x.id; }
  return out;
}
const stored = (): Record<string, unknown> => { try { const x: unknown = JSON.parse(localStorage.getItem(ROOMS_KEY) ?? 'null'); return x && typeof x === 'object' ? x as Record<string, unknown> : {}; } catch { return {}; } };
export const readRoom = (room: RoomId, owned: readonly string[] | null): RoomLook => cleanRoom(stored()[room], owned);
export function placePiece(room: RoomId, slot: RoomSlot, id: string | null): void {
  const all = stored(), next = { ...cleanRoom(all[room], null) };
  if (id) next[slot] = id; else delete next[slot];
  try { localStorage.setItem(ROOMS_KEY, JSON.stringify({ ...all, [room]: next })); window.dispatchEvent(new Event(ROOMS_EVENT)); } catch { /* storage blocked */ }
}
export function buyRoomPiece(s: RelicState, id: string): RelicState | null {
  const x = ROOM_PIECE.get(id);
  if (!x || (s.cosmetics ?? []).includes(x.key)) return null;
  const paid = spendCoins(s, x.price, x.name);
  return paid && { ...paid, cosmetics: [...(paid.cosmetics ?? []), x.key] };
}
