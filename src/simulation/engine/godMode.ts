import type { PlayerStatLine } from '../boxscore';
import type { PlayerSeason } from '../types';
import type { RNG } from './rng';

export const isCareerGod = (player: PlayerSeason) => !!(player.careerPlayer && player.careerGodMode);

/** One montage represents thousands of impossible plays without flooding the replay or save. */
export function godModeBurst(
  playerId: string,
  teammates: string[],
  opponents: string[],
  periods: number,
  hasThreePointLine: boolean,
  rng: RNG,
) {
  const count = (center: number, spread: number) => Math.round((center + (rng.next() * 2 - 1) * spread) / periods);
  const points = count(4970, 700);
  const threes = hasThreePointLine ? Math.floor(points / 7) : 0;
  const twos = Math.floor((points - 3 * threes) / 2);
  const freeThrows = points - 3 * threes - 2 * twos;
  const rebounds = count(1200, 125);
  const assists = teammates.length ? count(1100, 105) : 0;
  const steals = count(1090, 100);
  const blocks = Math.min(rebounds, count(1080, 100));
  const makes = threes + twos;
  const deltas: Record<string, Partial<PlayerStatLine>> = {
    [playerId]: {
      points, fgm: makes, fga: makes, tpm: threes, tpa: threes, ftm: freeThrows, fta: freeThrows,
      dreb: rebounds, ast: assists, stl: steals, blk: blocks, blkAtt: rebounds,
      touches: makes + assists, possessionsUsed: makes + freeThrows,
    },
  };

  const share = (total: number, index: number, size: number) => Math.floor(total / size) + Number(index < total % size);
  teammates.forEach((id, index) => {
    const baskets = share(assists, index, teammates.length);
    deltas[id] = { points: baskets * 2, fgm: baskets, fga: baskets, rimMakes: baskets, rimAttempts: baskets, possessionsUsed: baskets };
  });
  opponents.forEach((id, index) => {
    const misses = share(rebounds, index, opponents.length);
    const lost = share(steals, index, opponents.length);
    deltas[id] = { fga: misses, rimAttempts: misses, ba: share(blocks, index, opponents.length), tov: lost, possessionsUsed: misses + lost };
  });
  return { deltas, points, rebounds, assists, steals, blocks };
}
