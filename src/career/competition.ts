import { RACE_LABELS, type AwardWinner, type RaceKey } from '../simulation/awards';
import type { FranchiseHistoryRecord, TeamSeasonRosterLine } from '../simulation/league';
import type { CareerYear } from './career';

export const CAREER_RACES = Object.keys(RACE_LABELS) as RaceKey[];
export type CareerContender = Pick<AwardWinner, 'playerId' | 'teamName' | 'points'>;
export type CareerTeammate = Pick<TeamSeasonRosterLine, 'playerId' | 'position' | 'overall' | 'gp' | 'min' | 'pts' | 'reb' | 'ast'>;
export interface CareerCompetition {
  races?: Partial<Record<RaceKey, CareerContender[]>>;
  rosters?: { teamId: string; teamName: string; players: CareerTeammate[] }[];
}

export function seasonCompetition(record: FranchiseHistoryRecord | undefined, playerId: string): CareerCompetition | undefined {
  if (!record || record.imported) return;
  const awards = record.fullAwards;
  const races: CareerCompetition['races'] = awards && {};
  if (awards && races) {
    for (const key of CAREER_RACES) {
      const winner = awards[key];
      const ballot = awards.ballots?.[key];
      if (ballot?.length || winner) {
        races[key] = (ballot?.length ? ballot : winner ? [winner] : [])
          .map(({ playerId, teamName, points }) => ({ playerId, teamName, points }));
      }
    }
  }
  const rosters = record.teamSeasons?.filter(team => team.roster.some(p => p.playerId === playerId)).map(team => ({
    teamId: team.teamId, teamName: team.teamName,
    players: team.roster.filter(p => p.playerId !== playerId)
      .map(({ playerId, position, overall, gp, min, pts, reb, ast }) => ({ playerId, position, overall, gp, min, pts, reb, ast })),
  }));
  return { races, rosters };
}

/** Existing saves can supply missing rows from the same league's completed seasons. */
export function saveCompetitionHistory(years: CareerYear[], history: FranchiseHistoryRecord[] | undefined, playerId: string): CareerYear[] {
  if (!history || years.every(year => year.competition)) return years;
  const records = new Map(history.filter(r => !r.imported).map(r => [r.season, r]));
  return years.map(year => year.competition ? year : { ...year, competition: seasonCompetition(records.get(year.season), playerId) });
}
