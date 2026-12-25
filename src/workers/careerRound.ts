import { simulateBackgroundGame } from '../simulation/engine/backgroundGame';
import { isCareerGod } from '../simulation/engine/godMode';
import { simulateRoundPhased, type League } from '../simulation/league';
import { runEngineJob } from './engineJob';

/** Keep the tracked player's entire team detailed, including nights the player is injured or benched. */
export function simulateCareerRound(league: League, seed: number, playerId: string | null, headless = false, compact = false, partnerId?: string) {
  const teamId = playerId == null ? undefined : league.teams.find(team => team.seasons.some(p => p.playerId === playerId))?.teamId;
  const partnerTeam = partnerId ? league.teams.find(team => team.seasons.some(p => p.playerId === partnerId))?.teamId : undefined;
  return simulateRoundPhased(league, seed, async inputs => inputs.map(input => {
    const requiresDetail = (player: (typeof input.home.seasons)[number]) => isCareerGod(player) || player.minutes.mode === 'EXACT';
    const detailed = input.home.teamId === teamId || input.away.teamId === teamId || input.home.teamId === partnerTeam || input.away.teamId === partnerTeam || input.rules?.targetScore50
      || input.rules?.fourPointLine || input.home.seasons.length < 5 || input.away.seasons.length < 5
      || input.settings.sandboxMode || input.home.seasons.some(requiresDetail) || input.away.seasons.some(requiresDetail);
    return detailed ? runEngineJob(headless ? { ...input, capture: compact ? 'simulation' : 'development' } : input, false, compact) : simulateBackgroundGame(input, compact);
  }), compact);
}
