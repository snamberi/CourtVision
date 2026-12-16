import { CAREER_PROGRESSION, findPlayer, isSandboxCareer, type CareerMeta } from '../career/career';
import { careerPlayerAt } from '../career/importCareer';
import { captureCareerPlayerBuild } from '../career/playerBuild';
import { readCareerSnapshot, type CareerWorld } from '../career/storage';
import type { HuntCareerPlayer } from './model';

export function careerPlayerForHunt(meta: CareerMeta, world?: CareerWorld): HuntCareerPlayer {
  const found = world && findPlayer(world.league, world.extras, meta.playerId);
  const prospect = world?.extras.draftClass.find(player => player.playerId === meta.playerId)?.trueSeason;
  const retired = world?.league.retiredPlayers?.find(player => player.playerId === meta.playerId);
  const saved = found?.player ?? prospect ?? retired?.finalSeasonData;
  const last = meta.years.at(-1);
  const season = saved?.season ?? meta.retired?.season ?? last?.season ?? meta.startSeason;
  const teamId = found?.teamId ?? retired?.finalTeamId ?? last?.teamId ?? meta.setup?.teamId ?? meta.draft?.teamId ?? null;
  const build = meta.retiredBuild ?? (saved && captureCareerPlayerBuild(saved));
  if (build) return { name: meta.identity.name, season, teamId, build };

  const rebuilt = careerPlayerAt(meta, 'last', season);
  const extended = isSandboxCareer(meta) && meta.extendedRatings;
  return {
    name: meta.identity.name, season, teamId, reconstructed: true,
    build: captureCareerPlayerBuild({
      ...rebuilt, age: meta.retired?.age ?? last?.age ?? meta.setup?.age ?? rebuilt.age,
      development: { ...rebuilt.development, progressionMultiplier: meta.setup && CAREER_PROGRESSION[meta.setup.progression] },
      extendedCareerRatings: extended || undefined,
      careerGodMode: extended ? meta.godMode : undefined,
      careerGrowthSeasons: meta.godMode === 'growth' ? meta.years.length : undefined,
    }),
  };
}

export async function loadCareerPlayerForHunt(meta: CareerMeta): Promise<HuntCareerPlayer> {
  const snapshot = await readCareerSnapshot(meta.id);
  return snapshot ? careerPlayerForHunt(snapshot.meta, snapshot.world) : careerPlayerForHunt(meta);
}
