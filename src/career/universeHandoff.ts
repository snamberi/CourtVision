import { calculateOverall } from '../simulation/engine/overall';
import { acceptJobOffer, ensureFrontOffice } from '../simulation/frontOffice';
import type { League } from '../simulation/league';
import { retiredData } from '../simulation/playerDevelopment';
import { hasSave, openOrCreateSave } from '../storage/saves';
import { findPlayer, removeFromLeague, type CareerMeta } from './career';
import { isUniverseCareer } from './modes';
import { readCareerSnapshot, type CareerWorld } from './storage';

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

export async function continueUniverseAsGm(careerId: string, teamId?: string): Promise<string> {
  const id = universeFranchiseId(careerId);
  if (await hasUniverseFranchise(careerId)) return id;
  const snapshot = await readCareerSnapshot(careerId);
  if (!snapshot || !isUniverseCareer(snapshot.meta) || snapshot.meta.status !== 'retired' || snapshot.world.phase !== 'atDraft') {
    throw new Error('A saved, retired Universe career is required.');
  }
  const { meta, world } = snapshot;
  const offer = universeGmOffers(meta, world.league).find(candidate => candidate.team.teamId === teamId);
  if (!offer) throw new Error('Choose one of the available GM jobs.');
  const hired = acceptJobOffer(ensureFrontOffice(world.league, null), offer.team.teamId);
  const league = {
    ...hired,
    frontOffice: { ...hired.frontOffice!, sandboxUsed: true },
    universe: { careerId, playerId: meta.playerId, lastSeason: world.lastUniverseSeason },
  };
  return openOrCreateSave(id, `${meta.identity.name} — Universe`, league, world.extras, offer.team.teamId);
}
