// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { derive } from '../../server/derive';
import { PublicStatues } from '../components/statues/PublicStatues';
import type { PublicStatue } from '../career/statues';
import type { CareerMeta } from '../career/career';

const career = (id: string, playerId: string, legacy: number, extra: object = {}) => ({ id, playerId, mode: 'standard', status: 'retired', years: [{ season: '2030-31', awards: [], stats: { gamesPlayed: 70, points: 900, rebounds: 300, assists: 200, steals: 50, blocks: 20 } }], identity: { name: playerId, jersey: 7 }, retired: { age: 38, season: '2040-41', legacy, rank: null, hallOfFame: 'no' }, ...extra }) as unknown as CareerMeta;
const stats = (statues: Record<string, string>, careers: CareerMeta[], storage: Record<string, string> = {}) => derive({ version: 1, updatedAt: Date.now(), careers, storage: { 'cv-relics': JSON.stringify({ v: 1, statues }), ...storage } } as never, new Date('2026-12-29T07:00:00Z')).profile.stats as { statues?: PublicStatue[] };
afterEach(cleanup);

describe('statues on a public profile', () => {
  it('shows the three finest, and a trophy for an 82-0 star', () => {
    const list = stats({ a: 'b1', b: 'g2', c: 's0', d: 's3', gone: 'g0' }, [career('a', 'Ann Lee', 90), career('b', 'Bo Rey', 10), career('c', 'Cy Day', 20), career('d', 'Di Fox', 40, { mode: 'squad' })]).statues!;
    expect(list.map(s => [s.n, s.m, s.p, s.j])).toEqual([['Bo Rey', 'g', '2', 7], ['Di Fox', 's', 't', undefined], ['Cy Day', 's', '0', 7]]);
    expect(JSON.stringify(list).length).toBeLessThan(400);
  });
  it('adds nothing for a player without statues', () => expect('statues' in stats({}, [career('a', 'Ann Lee', 90)])).toBe(false));
  it('draws them, and skips anything it cannot read', () => {
    render(<PublicStatues statues={[{ n: 'Bo Rey', l: '1 SEASON', m: 'g', p: '2', j: 7 }, { n: 'X', l: '', m: 'z', p: '9' } as never]} />);
    expect(screen.getAllByRole('img').map(x => x.getAttribute('aria-label'))).toEqual(['gold statue of Bo Rey: 1 season']);
  });
});
