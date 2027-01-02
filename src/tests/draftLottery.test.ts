import { describe, it, expect } from 'vitest';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateRemainingSeason } from '../simulation/league';
import { draftOrderWithLottery, draftOrderFromStandings } from '../simulation/gm';
import { beginNewSeasonRoster } from '../simulation/seasonTransition';

describe('draftOrderWithLottery', () => {
  it('gives every team one pick, the same for a seed, with the teams outside the lottery in order of record', () => {
    const { league } = generateFullLeague(2, 20, 6, 8, '2026-27');
    const order = draftOrderWithLottery(league, 2);
    expect([...order].sort()).toEqual(league.teams.map(t => t.teamId).sort());
    expect(order.slice(14)).toEqual(draftOrderFromStandings(league).slice(14));
    expect(draftOrderWithLottery(league, 2)).toEqual(order);
  });
});

describe('beginNewSeasonRoster sets a lottery-based draftOrder', () => {
  it('stores a two-round draftOrder (round 1 lottery + round 2 standings), covering every team twice', () => {
    const { league, extras } = generateFullLeague(5, 8, 8, 10, '2026-27');
    const played = simulateRemainingSeason(league, 5);
    const { extras: nextExtras } = beginNewSeasonRoster(played, extras, 5, { minGames: 1 });
    expect(nextExtras.draftOrder?.length).toBe(league.teams.length * 2);
  });
});
