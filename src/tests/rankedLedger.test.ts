import { createClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { loadRankedLedger, loadSeasonPlace } from '../cloud/rankedLedger';
import { loadBoard, loadProfileCareers, loadPublicProfile } from '../cloud/boards';

const { supa, accountId } = vi.hoisted(() => ({ accountId: '00000000-0000-4000-8000-000000000002', supa: vi.fn() }));
vi.mock('../cloud/account', () => ({ supa, getAccount: () => ({ userId: accountId }) }));

function useApi(handle: (url: URL, method: string | undefined) => Response) {
  supa.mockResolvedValue(createClient('https://ranked.test', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (url, init) => handle(new URL(String(url)), init?.method) },
  }));
}

describe('Ranked queries', () => {
  it('fetches the signed-in account’s season and the current Hunt across a month boundary', async () => {
    const rows = [
      { event: 'rh:2027-W13', season: '2027-03', points: 36 },
      { event: 'dl:2027-04-01', season: '2027-04', points: 40 },
    ];
    useApi(url => {
      expect(url.pathname).toBe('/rest/v1/ranked_events');
      expect(url.searchParams.get('user_id')).toBe(`eq.${accountId}`);
      expect(url.searchParams.get('or')).toBe('(season.eq.2027-04,event.eq.rh:2027-W13)');
      return Response.json(rows);
    });
    expect(await loadRankedLedger(accountId, '2027-04', '2027-W13')).toEqual(rows);
  });

  it('uses the same tie order and absolute positions on the nearby leaderboard', async () => {
    useApi((url, method) => {
      expect(url.searchParams.get('season')).toBe('eq.2026-12');
      if (method === 'HEAD') {
        const filter = url.searchParams.get('or');
        if (filter) expect(filter).toBe(`(points.gt.420,and(points.eq.420,user_id.lt.${accountId}))`);
        return new Response(null, { headers: { 'content-range': filter ? '*/105' : '*/350' } });
      }
      if (url.searchParams.get('select') === 'points') return Response.json([{ points: 420 }]);
      expect(url.searchParams.get('offset')).toBe('100');
      expect(url.searchParams.get('order')).toBe('points.desc,user_id.asc');
      return Response.json(Array.from({ length: 6 }, (_, i) => ({
        user_id: i === 5 ? accountId : `rival-${i}`, username: i === 5 ? 'You' : `Rival ${i}`,
        points: 425 - i, events: 7,
      })), { headers: { 'content-range': '100-105/350' } });
    });
    expect(await loadSeasonPlace(accountId, '2026-12')).toEqual({ rank: 106, total: 350 });
    const board = await loadBoard({ kind: 'ranked', season: '2026-12' }, 11, 100);
    expect(board.rows[0].rank).toBe(101);
    expect(board.you).toEqual({ rank: 106, score: 420 });
  });

  it('shares leaderboard requests and excludes unused database columns', async () => {
    const api = vi.fn((url: URL) => {
      expect(url.pathname).toBe('/rest/v1/lb_pvp');
      expect(url.searchParams.get('select')).toBe('user_id,rating,username,icon,color,avatar,title,wins,losses');
      return Response.json([{ user_id: accountId, username: 'You', wins: 2, losses: 1, rating: 55 }], {
        headers: { 'content-range': '0-0/1' },
      });
    });
    useApi(api);
    const spec = { kind: 'pvp' } as const;
    const [first, second] = await Promise.all([loadBoard(spec, 12), loadBoard(spec, 12)]);
    expect(second).toBe(first);
    expect(await loadBoard(spec, 12)).toBe(first);
    expect(api).toHaveBeenCalledTimes(1);
    await loadBoard(spec, 12, 0, 'manual');
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('loads a profile without career rows and fetches a narrow career summary on demand', async () => {
    const api = vi.fn((url: URL) => {
      if (url.pathname.endsWith('/lb_users')) return Response.json({ id: accountId, username: 'Player' });
      expect(url.pathname).toBe('/rest/v1/created_players');
      expect(url.searchParams.get('user_id')).toBe(`eq.${accountId}`);
      expect(url.searchParams.get('select')).toBe('career_id,name,legacy,seasons,ppg,rpg,apg,titles,mvps,hall_of_fame');
      return Response.json([{ career_id: 'career', ppg: 24.1 }]);
    });
    useApi(api);
    const profile = await loadPublicProfile('Player');
    expect(profile?.id).toBe(accountId);
    expect(api).toHaveBeenCalledTimes(1);
    expect(await loadProfileCareers(accountId)).toEqual([{ career_id: 'career', ppg: 24.1 }]);
    expect(await loadProfileCareers(accountId)).toHaveLength(1);
    expect(api).toHaveBeenCalledTimes(2);
  });
});
