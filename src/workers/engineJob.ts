import { simulateGame } from '../simulation/engine/game';
import { gameEvidence } from '../simulation/playerDevelopment';
import { packLog } from '../simulation/logPacking';
import { gameFeatsRecord } from '../simulation/gameFeats';
import type { PreparedGame, SimulatedGame } from '../simulation/league';
import { gameAssistPairs } from '../simulation/leagueStories50';

/**
 * One game as the engine workers run it: the game itself, its development evidence and game feats, and (when `pack`) the replay
 * log packed for storage. The full log never travels back, which keeps the hand-off small.
 */
export function runEngineJob(input: PreparedGame['input'], pack: boolean, compact = false): SimulatedGame {
  const full = simulateGame(input);
  const evidence = gameEvidence(full);
  const feats = gameFeatsRecord(full);
  const result = { ...full, possessionLog: [], ...(pack && full.possessionLog.length ? { packedLog: packLog(full.possessionLog) } : {}),
    ...(!pack && !compact ? { assistPairs: gameAssistPairs(full) } : {}) };
  return { result, evidence, feats };
}
