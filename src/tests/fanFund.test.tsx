// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
const who = vi.hoisted(() => ({ status: 'signedIn', userId: 'me' as string | null }));
vi.mock('../cloud/account', async original => ({ ...(await original<object>()), cloudEnabled: true, supa: async () => ({ rpc }), getAccount: () => who, useAccount: () => who }));
vi.mock('../cloud/sync', () => ({ syncNow: async () => {} }));

import { giveToFund } from '../cloud/fanFund';
import { FanFund } from '../components/relics/FanFund';
import { AVATAR_FRAMES, avatarFrameDef, avatarFrameHow, avatarFrameOpen } from '../profile/avatarFrames';
import { DEFAULT_AVATAR } from '../profile/avatar';
import { decodeAvatar } from '../profile/avatarCode';
import { FUND_LOOKS, claimFund, fundAmounts, fundLook, fundToClaim, type FanFund as Fund } from '../relics/fanFund';
import { loadRelics, saveRelics, type RelicState } from '../relics/relics';
import { publicAvatar } from '../../server/derive';

const pot = (over: Partial<Fund> = {}): Fund => ({ month: '2027-01', goal: 25_000, total: 12_400, givers: 9, mine: 0, named: false, plaque: ['ana', 'ben'], reached: [], ...over });
const vault = (coins: number, cosmetics: string[] = []): RelicState => ({ ...loadRelics(() => null), coins, cosmetics });
let user = 0;
beforeEach(() => { localStorage.clear(); rpc.mockReset(); who.status = 'signedIn'; who.userId = `me${user++}`; });
afterEach(cleanup);

describe('the fan fund', () => {
  it('has a frame for every month, the same six taking turns', () => {
    expect(['2027-01', '2027-06', '2027-07', '2028-02'].map(m => fundLook(m).id)).toEqual(['snowglobe', 'floodlights', 'snowglobe', 'crowdwave']);
    for (const l of FUND_LOOKS) {
      const f = avatarFrameDef(l.id);
      expect(f.shop).toBe(l.key); expect(f.name).toBe(l.name); expect(avatarFrameHow(f)).toBe('Fan fund');
      expect(avatarFrameOpen(f, { level: 99, trophies: 9e6, honors: [] })).toBe(false);
      expect(avatarFrameOpen(f, { level: 1, trophies: 0, honors: [], shop: [l.key] })).toBe(true);
    }
    expect(new Set(AVATAR_FRAMES.map(f => f.id)).size).toBe(AVATAR_FRAMES.length);
  });
  it('offers only amounts you have and may still give', () => {
    expect(fundAmounts(pot(), 99)).toEqual([]);
    expect(fundAmounts(pot(), 1_600)).toEqual([100, 500, 1_000]);
    expect(fundAmounts(pot(), 90_000)).toEqual([100, 500, 1_000, 2_500, 5_000]);
    expect(fundAmounts(pot({ mine: 4_300 }), 90_000)).toEqual([100, 500, 700]);
    expect(fundAmounts(pot({ mine: 5_000 }), 90_000)).toEqual([]);
  });
  it('gives the frame once, only for a full pot, to givers and others alike', () => {
    expect(claimFund(vault(0), pot(), 'fund-snowglobe')).toBeNull();
    const full = pot({ month: '2027-02', reached: ['2027-01', '2027-02'] }), first = claimFund(vault(40), full, 'fund-snowglobe')!;
    expect(first).toMatchObject({ coins: 40, cosmetics: ['fund-snowglobe'] });
    expect(claimFund(first, full, 'fund-snowglobe')).toBeNull();
    expect(fundToClaim(full, first).map(l => l.id)).toEqual(['crowdwave']);
  });
  it('takes the coins only after the server says yes', async () => {
    saveRelics(vault(1_000));
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Your synced save has fewer coins than that.' } });
    await expect(giveToFund(500, false)).rejects.toThrow(/fewer coins/);
    expect(loadRelics().coins).toBe(1_000);
    rpc.mockResolvedValueOnce({ data: pot({ mine: 500 }), error: null });
    await giveToFund(500, true);
    expect(rpc).toHaveBeenLastCalledWith('cv_fan_give', { p_amount: 500, p_named: true });
    expect(loadRelics().coins).toBe(500);
    await expect(giveToFund(600, false)).rejects.toThrow(/that many coins/);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
  it('shows the pot, takes a gift, and thanks you', async () => {
    saveRelics(vault(1_600));
    rpc.mockResolvedValueOnce({ data: pot(), error: null }).mockResolvedValueOnce({ data: pot({ total: 12_900, givers: 10, mine: 500 }), error: null });
    render(<FanFund state={vault(1_600)} commit={() => {}} busy={false} />);
    await screen.findByText('12,400 of 25,000 coins');
    expect(screen.getByText('@ana · @ben')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '500' }));
    fireEvent.click(screen.getByRole('button', { name: /Give 500 coins/ }));
    await screen.findByText('12,900 of 25,000 coins');
    expect(screen.getByRole('status').textContent).toMatch(/You've given 500/);
    await waitFor(() => expect(loadRelics().coins).toBe(1_100));
  });
  it('hands out the frame when the pot is full, and asks a guest to sign in', async () => {
    who.status = 'signedOut'; who.userId = null;
    rpc.mockResolvedValueOnce({ data: pot({ total: 26_000, reached: ['2027-01'] }), error: null });
    const commit = vi.fn();
    render(<FanFund state={vault(0)} commit={commit} busy={false} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Get it' }));
    expect(commit.mock.calls[0][0](vault(0)).cosmetics).toEqual(['fund-snowglobe']);
    expect(screen.getByText(/Sign in to give/)).toBeTruthy();
    expect(screen.getByText('The pot is full!')).toBeTruthy();
  });
  it('waits for January, and stays hidden until the database has it', async () => {
    rpc.mockResolvedValueOnce({ data: pot({ month: '2026-12', total: 0, givers: 0, plaque: [] }), error: null });
    const { unmount } = render(<FanFund state={vault(900)} commit={() => {}} busy={false} />);
    await screen.findByText('Opens January 1');
    expect(screen.queryByRole('button')).toBeNull();
    unmount(); who.userId = 'other';
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'no function' } });
    const { container } = render(<FanFund state={vault(900)} commit={() => {}} busy={false} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    expect(container.textContent).toBe('');
  });
  it('boards show the frame only for a save that has it', () => {
    const save = (cosmetics: string[]) => ({ version: 1 as const, updatedAt: 0, careers: [], storage: { 'cv-avatar': JSON.stringify(DEFAULT_AVATAR), 'cv-profile-equip': '{"avatarFrame":"confetti"}', 'cv-relics': JSON.stringify(vault(0, cosmetics)) } });
    expect(decodeAvatar(publicAvatar(save([]), 1, []))!.frame).toBe('none');
    expect(decodeAvatar(publicAvatar(save(['fund-confetti']), 1, []))!.frame).toBe('confetti');
  });
});
