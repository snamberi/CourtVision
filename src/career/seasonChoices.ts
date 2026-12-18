import { findPlayer, isSandboxCareer, newCareerMeta, replacePlayer, startOnTeam, uniqueName, type CareerMeta, type Offer } from './career';
import { primeFromRatings, startProgress } from './create';
import type { CareerWorld } from './storage';
import { gameOverall } from '../simulation/engine/overall';
import { setDevelopmentPlan } from '../simulation/playerDevelopment';
import type { PlayerSeason } from '../simulation/types';
import { buildTeams, worldGamesDue } from '../worldGames/league';
import { countryOf } from '../worldGames/tournament';

export function careerTeamFit(world: CareerWorld, player: PlayerSeason, offer: Offer) {
  const balance = world.league.settings.ratingBalance;
  const rating = (p: PlayerSeason) => gameOverall(p, balance);
  const team = world.league.teams.find(row => row.teamId === offer.teamId);
  if (!team) return;
  const roster = [...team.seasons, player].sort((a, b) => rating(b) - rating(a));
  const depth = roster.indexOf(player);
  const minutes = Math.max(6, Math.min(37, 35 - Math.max(0, depth - 2) * 3 - offer.depth * 1.5));
  const usage = (p: PlayerSeason) => 25 + p.tendencies.ballDominance + p.tendencies.role.shotCreator * .5;
  const expectedShots = 90 * (minutes / 48) * usage(player) / (roster.slice(0, 8).reduce((sum, p) => sum + usage(p), 0) / Math.min(8, roster.length) * 5);
  const strength = (players: PlayerSeason[]) => {
    const core = players.map(rating).sort((a, b) => b - a).slice(0, 8);
    return core.reduce((sum, overall) => sum + overall, 0) / Math.max(1, core.length);
  };
  const weight = (players: PlayerSeason[]) => Math.exp((strength(players) - 65) / 6);
  const chance = weight(roster) / world.league.teams.reduce((sum, entry) =>
    sum + weight(entry.teamId === team.teamId ? roster : entry.seasons), 0);
  return { minutes, shots: expectedShots, chance, teammates: roster.filter(p => p !== player).slice(0, 3).map(p => p.playerId) };
}

export function eligibleCareerMentees(world: CareerWorld, meta: CareerMeta) {
  const found = findPlayer(world.league, world.extras, meta.playerId);
  if (!found?.teamId || found.player.age < 27) return [];
  return world.league.teams.find(team => team.teamId === found.teamId)?.seasons.filter(p => p.age <= Math.min(24, found.player.age - 4)) ?? [];
}

const mentorSkills = (p: PlayerSeason): Record<string, number> => ({
  'Shooting': p.attributes.offense.threePoint, 'Passing': p.attributes.offense.passingIQ,
  'Finishing': p.attributes.offense.drivingLayup, 'Perimeter defense': p.attributes.defense.perimeterDefense,
  'Interior defense': p.attributes.defense.interiorDefense,
});

export function currentMentee(world: CareerWorld, meta: CareerMeta) {
  const mentee = meta.mentee;
  if (!mentee) return;
  const player = findPlayer(world.league, world.extras, mentee.playerId)?.player;
  if (!player) return mentee;
  return { ...mentee, latest: mentorSkills(player.pendingSeasonAttributes ? { ...player, attributes: player.pendingSeasonAttributes } : player) };
}

export function chooseCareerMentee(world: CareerWorld, meta: CareerMeta, playerId: string) {
  const player = eligibleCareerMentees(world, meta).find(p => p.playerId === playerId);
  if (!player?.teamId) throw new Error('Choose an eligible young teammate.');
  const current = meta.mentee && findPlayer(world.league, world.extras, meta.mentee.playerId)?.player;
  let league = world.league;
  if (current?.teamId === player.teamId && current.playerId !== playerId && current.training?.plan.mentorId === meta.playerId) {
    league = setDevelopmentPlan(league, current.playerId, { mentorId: undefined }, player.teamId).league;
  }
  const assigned = setDevelopmentPlan(league, playerId, { mentorId: meta.playerId }, player.teamId);
  if (assigned.league === league) throw new Error(assigned.message);
  const baseline = mentorSkills(player);
  return { league: assigned.league, mentee: meta.mentee?.playerId === playerId ? meta.mentee :
    { playerId, season: league.season ?? '', baseline, latest: baseline } };
}

export function careerWorldInvitation(world: CareerWorld, meta: CareerMeta) {
  if (world.phase !== 'atDraft') return;
  const year = worldGamesDue(world.league);
  const found = findPlayer(world.league, world.extras, meta.playerId);
  if (year == null || !found) return;
  const existing = world.league.worldGames?.careerDecision;
  const league = { ...world.league, worldGames: { ...world.league.worldGames, history: world.league.worldGames?.history ?? [], careerDecision: undefined } };
  const { teams, city } = buildTeams(league, world.extras.freeAgents, year, meta.seed + (meta.years.length + 1) * 1000 + 31_337);
  const country = countryOf(found.player);
  if (!teams.get(country)?.picked.includes(meta.playerId) && !(existing?.year === year && existing.playerId === meta.playerId)) return;
  return { year, country, city, decision: existing?.year === year && existing.playerId === meta.playerId ? existing.play : undefined };
}

export function answerCareerInvitation(world: CareerWorld, meta: CareerMeta, year: number, play: boolean) {
  if (world.phase !== 'atDraft' || worldGamesDue(world.league) !== year) return world;
  return { ...world, league: { ...world.league, worldGames: { ...world.league.worldGames,
    history: world.league.worldGames?.history ?? [], careerDecision: { year, playerId: meta.playerId, play } } } };
}

export function careerInternationalResults(world: CareerWorld, meta: CareerMeta): CareerMeta['international'] {
  const rows = new Map((meta.international ?? []).map(result => [result.year, result]));
  for (const record of world.league.worldGames?.history ?? []) {
    const line = record.lines.find(player => player.id === meta.playerId);
    if (!line) continue;
    const medal = line.country === record.gold ? 'gold' : line.country === record.silver ? 'silver' : line.country === record.bronze ? 'bronze' : undefined;
    rows.set(record.year, { year: record.year, country: line.country, points: line.pts, games: line.g, medal });
  }
  return rows.size ? [...rows.values()] : undefined;
}

export function canStartCareerDuo(meta: CareerMeta, world: CareerWorld) {
  return !meta.duo && !meta.weekly && meta.status === 'active' && !meta.years.length && world.phase === 'inSeason'
    && !world.league.schedule.some(game => game.played);
}

export const DUO_BUILDS = {
  scorer: { label: 'Scoring guard', pos: 'SG', height: 77, skills: { threePoint: 86, finishing: 78 } },
  creator: { label: 'Playmaking guard', pos: 'PG', height: 75, skills: { playmaking: 90, threePoint: 71 } },
  wing: { label: 'Two-way wing', pos: 'SF', height: 80, skills: { perimeterD: 85, threePoint: 77 } },
  big: { label: 'Rim-protecting big', pos: 'C', height: 84, skills: { interiorD: 89, body: 79 } },
} as const;

export function createCareerDuo(meta: CareerMeta, world: CareerWorld, name: string, teamId: string, style: keyof typeof DUO_BUILDS, id: string) {
  if (!canStartCareerDuo(meta, world) || !name.trim() || !world.league.teams.some(team => team.teamId === teamId))
    throw new Error('Start a duo before the first rookie game and choose a team for the second rookie.');
  const base = structuredClone(world);
  const playerId = uniqueName(base.league, base.extras, name.trim().slice(0, 40));
  const build = DUO_BUILDS[style];
  const prime = primeFromRatings(build.skills, build.height);
  const partner = newCareerMeta(id, meta.seed + 13, 'universe', { name: playerId, pos: build.pos, jersey: 8 },
    prime, 'balanced', playerId, base.league.season ?? meta.startSeason, startProgress());
  const started = startOnTeam(base.league, base.extras, partner, teamId);
  const found = findPlayer(started.league, started.extras, playerId)!;
  const signed = replacePlayer(started.league, started.extras, { ...found.player, careerPlayer: undefined, highRatings: true,
    draftYear: base.league.season, draftTeamId: teamId });
  return {
    meta: { ...meta, id, mode: isSandboxCareer(meta) ? 'sandbox' as const : 'universe' as const, createdAt: Date.now(),
      autopilot: false, pendingMoment: undefined, duo: { playerId, years: [] } },
    world: { ...base, ...signed, id, league: { ...signed.league, online: undefined } },
  };
}
