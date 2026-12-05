import type { PlayerStatLine } from '../boxscore';
import type { CareerGodMode, PlayerSeason } from '../types';
import type { RNG } from './rng';

export const isCareerGod = (player: PlayerSeason): player is PlayerSeason & { careerGodMode: CareerGodMode } =>
  !!(player.careerPlayer && player.careerGodMode);

// Each pair sets the per-game target and its variation. The burst divides both across regulation periods.
const GOD_STATS = {
  regular: { points: [4970, 700], rebounds: [1200, 125], assists: [1100, 105], steals: [1090, 100], blocks: [1080, 100] },
  ultra: { points: [1_000_000, 36_000], rebounds: [20_200, 650], assists: [20_000, 850], steals: [20_000, 850], blocks: [20_000, 550] },
} as const;

/** One montage represents thousands of impossible plays without flooding the replay or save. */
export function godModeBurst(
  playerId: string,
  teammates: string[],
  opponents: string[],
  periods: number,
  hasThreePointLine: boolean,
  rng: RNG,
  mode: CareerGodMode,
) {
  const count = ([center, spread]: readonly [number, number]) => Math.round((center + (rng.next() * 2 - 1) * spread) / periods);
  const targets = mode === 'ultra' ? GOD_STATS.ultra : GOD_STATS.regular;
  const points = count(targets.points);
  const threes = hasThreePointLine ? Math.floor(points / 7) : 0;
  const twos = Math.floor((points - 3 * threes) / 2);
  const freeThrows = points - 3 * threes - 2 * twos;
  const rebounds = count(targets.rebounds);
  const assists = teammates.length ? count(targets.assists) : 0;
  const steals = count(targets.steals);
  const blocks = Math.min(rebounds, count(targets.blocks));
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
