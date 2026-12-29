// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EXTRA_SLOTS, MAX_SLOTS, RELICS, equipBest, loadRelics, mergeRelics, relicOfWeek, saveRelics, slotCount, totalLuck, unequipAll, type RelicState } from '../relics/relics';
import { RelicCollection } from '../components/relics/RelicCollection';

const now = new Date('2026-12-29T12:00:00Z'), week = relicOfWeek(now);
const own = (ids: string[], over: Partial<RelicState> = {}): RelicState => ({ ...loadRelics(() => null), owned: Object.fromEntries(ids.map(id => [id, 1])), equipped: [], ...over });
let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <T,>(list: T[], n: number) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
afterEach(cleanup);

describe('Equip best and Unequip all', () => {
  it('ends on the most luck there is: no swap, no order and no random pick beats it', () => {
    for (let round = 0; round < 25; round++) {
      const ids = [...new Set([...pick(RELICS.map(r => r.id), 10 + Math.floor(rand() * 25)), ...(round % 2 ? [week.id] : [])])];
      const s = own(ids, { slotsBought: round % 3 ? EXTRA_SLOTS : 0, upgraded: pick(ids, 5) }), best = equipBest(s, now), luck = totalLuck(best, now), n = slotCount(s);
      expect(best.equipped).toHaveLength(Math.min(n, ids.length));
      expect(new Set(best.equipped).size).toBe(best.equipped.length);
      const bench = ids.filter(id => !best.equipped.includes(id));
      for (let i = 0; i < best.equipped.length; i++) {
        for (const other of bench) expect(totalLuck({ ...best, equipped: best.equipped.map((id, k) => k === i ? other : id) }, now)).toBeLessThanOrEqual(luck);
        if (best.equipped.length === MAX_SLOTS) { const e = [...best.equipped]; [e[i], e[14]] = [e[14], e[i]]; expect(totalLuck({ ...best, equipped: e }, now)).toBeLessThanOrEqual(luck); }
      }
      for (let k = 0; k < 60; k++) expect(totalLuck({ ...s, equipped: pick(ids, n) }, now)).toBeLessThanOrEqual(luck);
    }
  });
  it('checks every choice for a small vault, the relic of the week and the double slot included', () => {
    const top = [...RELICS].filter(r => !r.stack && r.id !== week.id).sort((a, b) => totalLuck(own([b.id], { equipped: [b.id] }), now) - totalLuck(own([a.id], { equipped: [a.id] }), now));
    const ids = [...top.slice(0, 15).map(r => r.id), week.id], s = own(ids, { slotsBought: EXTRA_SLOTS }), luck = totalLuck(equipBest(s, now), now);
    let most = 0;
    for (const out of ids) for (const double of ids.filter(id => id !== out)) most = Math.max(most, totalLuck({ ...s, equipped: [...ids.filter(id => id !== out && id !== double), double] }, now));
    expect(luck).toBe(most);
  });
  it('empty slots stay empty after a reload and a sync', () => {
    const s = unequipAll(equipBest(own(RELICS.slice(0, 14).map(r => r.id)), now));
    saveRelics(s);
    expect(loadRelics().equipped).toEqual([]);
    expect(mergeRelics(loadRelics(), loadRelics()).equipped).toEqual([]);
  });
  it('the buttons say what changes, and undo puts your slots back', () => {
    const start = own(RELICS.slice(0, 20).map(r => r.id), { equipped: [RELICS[0].id] });
    let state = start;
    function Page() { const [s, set] = useState(start); state = s; return <RelicCollection state={s} commit={f => set(x => f(x) ?? x)} discount={0} luck={0} busy={false} onFused={() => {}} />; }
    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: /^Equip best \(\+/ }));
    expect(state.equipped).toHaveLength(10);
    expect((screen.getByRole('button', { name: 'Best relics equipped' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Unequip all' }));
    expect(state.equipped).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(state.equipped).toHaveLength(10);
  });
});
