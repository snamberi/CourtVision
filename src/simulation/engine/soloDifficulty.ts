import type { SimulateGameOptions } from './game';

// An opponent's extra shot quality, calibrated against seeded solo matchups.
const OPPONENT_SHOT_BONUS = .012;

export function withSoloOpponent(matchup: { home: number; away: number; pace: number }, input: SimulateGameOptions) {
  if (!input.soloTeamId || input.settings.sandboxMode || input.home.teamId === input.away.teamId) return matchup;
  if (input.soloTeamId === input.home.teamId) return { ...matchup, away: matchup.away + OPPONENT_SHOT_BONUS };
  if (input.soloTeamId === input.away.teamId) return { ...matchup, home: matchup.home + OPPONENT_SHOT_BONUS };
  return matchup;
}
