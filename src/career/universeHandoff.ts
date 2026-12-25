import { changeFranchiseRole, type FranchiseRole } from '../simulation/coachOnly';
import { calculateOverall } from '../simulation/engine/overall';
import { acceptJobOffer, becomeSpectator, ensureFrontOffice } from '../simulation/frontOffice';
import type { GMLeagueExtras } from '../simulation/gm';
import type { League } from '../simulation/league';
import { hireCoach } from '../simulation/coaching';
import { retiredCoach50 } from '../simulation/leagueStories50';
import { retiredData } from '../simulation/playerDevelopment';
import { hasSave, openOrCreateSave } from '../storage/saves';
import { findPlayer, removeFromLeague, type CareerMeta } from './career';
import { isUniverseCareer } from './modes';
import { universeChapterList } from './universe';
import { applyClassStrength, type ClassStrength } from './classStrength';
import { stashChapter } from './universeVault';
import { readCareerSnapshot, type CareerWorld } from './storage';

export function canStartUniverseDraft(league: League, extras: GMLeagueExtras): boolean {
  return !league.online && !league.rebuildChallenge && !league.scenarioChallenge && !league.worldLeague && league.seasonPhase === 'draft'
    && extras.draftPickIndex === 0 && !extras.draftPicksMade?.length && extras.draftClass.length > 0;
}

export function prepareUniverseDraft(source: League, draft: GMLeagueExtras, strength: ClassStrength = 'normal'): CareerWorld {
  if (!canStartUniverseDraft(source, draft)) throw new Error('Start a Universe before the first pick of a solo Franchise draft.');
  const { league, extras } = structuredClone({ league: source, extras: draft });
  extras.draftClass = applyClassStrength(extras.draftClass, strength);
  const previous = league.franchiseHistory?.findLast(row => !row.imported);
  return {
    id: '', phase: 'atDraft',
    league: becomeSpectator({ ...league, gmCareer: undefined, coachingUserTeamId: null, settings: { ...league.settings, coachOnly: false } }),
    extras,
    partial: {
      season: previous?.season ?? league.season ?? '', championTeamName: previous?.championTeamName ?? null,
      mvpPlayerId: previous?.mvpPlayerId ?? null, allStarGameMVPPlayerId: previous?.allStarGameMVPPlayerId ?? null,
      threePointChampionId: previous?.threePointChampionId ?? null, dunkChampionId: previous?.dunkChampionId ?? null,
    },
  };
}

export function recordUniverseRetirement(world: CareerWorld, meta: CareerMeta): CareerWorld {
  const found = findPlayer(world.league, world.extras, meta.playerId);
  const removed = removeFromLeague(world.league, world.extras, meta.playerId);
  if (!found || !meta.retired) return { ...world, ...removed };
  const last = meta.years.at(-1);
  const record = {
    playerId: meta.playerId, finalTeamId: last?.teamId ?? found.teamId ?? '',
    finalTeamName: last?.teamName ?? world.league.teams.find(team => team.teamId === found.teamId)?.name ?? 'Free agent',
    finalSeason: last?.season ?? meta.retired.season, finalAge: meta.retired.age, finalOverall: last?.overall ?? calculateOverall(found.player),
    finalSeasonData: retiredData(found.player),
  };
  const retiredPlayers = (removed.league.retiredPlayers ?? []).filter(player => player.playerId !== meta.playerId);
  return { ...world, ...removed, league: { ...removed.league, retiredPlayers: [...retiredPlayers, record] } };
}

export function universeGmOffers(meta: CareerMeta, league: League) {
  const former = new Set(meta.years.map(year => year.teamId));
  if (meta.draft?.teamId) former.add(meta.draft.teamId);
  const homecomings = league.teams.filter(team => former.has(team.teamId));
  if (homecomings.length) return homecomings.map(team => ({ team, reason: 'Former team' }));

  const results = league.franchiseHistory?.findLast(entry => !entry.imported)?.teamSeasons ?? [];
  const byTeam = new Map(results.map(row => [row.teamId, row.wins / (row.wins + row.losses || 1)]));
  return [...league.teams].sort((a, b) => (byTeam.get(a.teamId) ?? 0) - (byTeam.get(b.teamId) ?? 0))
    .slice(0, 2).map(team => ({ team, reason: 'Rebuilding team' }));
}

export const universeFranchiseId = (careerId: string) => `save_gm_${careerId}`;

export const hasUniverseFranchise = (careerId: string) => hasSave(universeFranchiseId(careerId));

export type UniverseJob = { teamId: string; role: FranchiseRole };

export async function continueUniverseAfterRetirement(careerId: string, job?: UniverseJob): Promise<string> {
  const id = universeFranchiseId(careerId);
  if (await hasUniverseFranchise(careerId)) return id;
  const snapshot = await readCareerSnapshot(careerId);
  if (!snapshot || !isUniverseCareer(snapshot.meta) || snapshot.meta.status !== 'retired' || snapshot.world.phase !== 'atDraft') {
    throw new Error('A saved, retired Universe career is required.');
  }
  const { meta, world } = snapshot;
  const offer = universeGmOffers(meta, world.league).find(candidate => candidate.team.teamId === job?.teamId);
  if (!offer || !job) throw new Error('Choose one of the available front-office jobs.');
  const coaches = job.role === 'coach' || job.role === 'combined';
  const office = ensureFrontOffice(world.league, null);
  const hired = acceptJobOffer({
    ...changeFranchiseRole(office, job.role),
    frontOffice: { ...office.frontOffice!, sandboxUsed: true },
  }, offer.team.teamId);
  const record = coaches ? hired.retiredPlayers?.find(player => player.playerId === meta.playerId) : undefined;
  const coach = record && retiredCoach50(record, hired.season ?? '');
  const league = {
    ...hired,
    teams: coach ? hired.teams.map(team => team.teamId === job.teamId ? hireCoach(team, coach, hired.season ?? '') : team) : hired.teams,
    careerTraining: undefined,
    soloPlayerId: undefined,
    universe: {
      careerId, playerId: meta.playerId, draft: meta.draft, retired: meta.retired, job,
      seasons: meta.years.map(({ season, teamId, teamName, finish, awards }) => ({ season, teamId, teamName, finish, awards })),
      lastSeason: world.lastUniverseSeason, earlierSeasons: world.earlierUniverseSeasons,
      past: await Promise.all(universeChapterList(world.league.universe).filter(chapter => chapter.careerId !== careerId).map(stashChapter)),
    },
  };
  return openOrCreateSave(id, `${meta.identity.name} — Universe`, league, world.extras, offer.team.teamId);
}
