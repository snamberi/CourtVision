// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ROOMS_KEY, ROOM_PIECES, ROOM_SLOTS, buyRoomPiece, cleanRoom, placePiece, readRoom } from '../rooms/rooms';
import { drawPiece } from '../components/rooms/roomArt';
import { RoomDecorator } from '../components/rooms/RoomDecorator';
import { loadRelics, saveRelics } from '../relics/relics';
import { mergeStorage } from '../cloud/merge';

const colors = { team: '#1d5fbf', trim: '#ffc72c' };
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const button = (name: RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;

describe('office and locker room', () => {
  it('has a drawing, a price and its own key for every piece', () => {
    expect(new Set(ROOM_PIECES.map(p => p.key)).size).toBe(ROOM_PIECES.length);
    expect(ROOM_PIECES.length).toBeGreaterThanOrEqual(40);
    for (const p of ROOM_PIECES) {
      expect(drawPiece(p.slot, p.id, colors), p.id).toBeTruthy();
      if (p.id === 'penthouse') expect(p.price).toBe(60_000);
      else if (p.slot === 'shell') expect(p.price >= 4000 && p.price <= 8000, p.id).toBe(true);
      else expect(p.price >= 200 && p.price <= 2500, p.id).toBe(true);
    }
  });
  it('sells a piece once, and keeps each room to pieces you own', () => {
    const s = buyRoomPiece({ ...loadRelics(), coins: 1000 }, 'cactus')!;
    expect([s.coins, s.cosmetics]).toEqual([800, ['room-cactus']]);
    expect(buyRoomPiece(s, 'cactus')).toBeNull();
    expect(buyRoomPiece(s, 'penthouse')).toBeNull();
    placePiece('office', 'corner', 'cactus'); placePiece('office', 'seat', 'throne'); placePiece('locker', 'corner', 'cactus');
    expect(readRoom('office', s.cosmetics!)).toEqual({ corner: 'cactus' });
    expect(readRoom('locker', s.cosmetics!)).toEqual({ corner: 'cactus' });
    expect(cleanRoom({ corner: 'throne', wall: 'nope', x: 'cactus' }, null)).toEqual({});
  });
  it('tries a piece for free, then buys and places it', () => {
    saveRelics({ ...loadRelics(), coins: 700 });
    render(<RoomDecorator room="office" colors={colors} label="Your office" />);
    fireEvent.click(button(/Decorate/));
    fireEvent.click(screen.getByRole('radio', { name: 'Seat' }));
    fireEvent.click(screen.getByRole('radio', { name: /^Throne/ }));
    expect(button(/Buy Throne/).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /^Team sofa/ }));
    fireEvent.click(button(/Buy Team sofa/));
    expect(loadRelics().coins).toBe(700);
    act(() => { vi.advanceTimersByTime(8000); });
    expect([loadRelics().coins, readRoom('office', loadRelics().cosmetics!)]).toEqual([100, { seat: 'sofa' }]);
    fireEvent.click(screen.getByRole('radio', { name: /^Folding chair/ }));
    expect(readRoom('office', loadRelics().cosmetics!)).toEqual({});
    fireEvent.click(screen.getByRole('radio', { name: /^Team sofa, yours/ }));
    expect(readRoom('office', loadRelics().cosmetics!)).toEqual({ seat: 'sofa' });
    expect(loadRelics().coins).toBe(100);
  });
  it('keeps a full room small in the save, and follows you to another device', () => {
    for (const room of ['office', 'locker'] as const) for (const s of ROOM_SLOTS) placePiece(room, s.id, ROOM_PIECES.filter(p => p.slot === s.id).at(-1)!.id);
    const save = localStorage.getItem(ROOMS_KEY)!;
    expect(save.length).toBeLessThan(400);
    expect(mergeStorage({}, { [ROOMS_KEY]: save })[ROOMS_KEY]).toBe(save);
  });
});
