import { describe, it, expect } from 'vitest';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { runBatchSimulation } from '../simulation/engine/batchSimulate';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';

describe('team chemistry', () => {
  it('a high-chemistry team produces fewer turnovers for its focus player than an identical low-chemistry team', { tags: 'long' }, () => {
    const homeHighChem = { ...buildDemoTeam('HOME', 'Home'), chemistry: 95 };
    const homeLowChem = { ...buildDemoTeam('HOME', 'Home'), chemistry: 10 };
    const away = buildDemoTeam('AWAY', 'Away');

    const highResult = runBatchSimulation({
      home: homeHighChem, away, settings: { ...DEFAULT_GAME_SETTINGS, teamChemistryEnabled: true },
      games: 400, focusPlayerId: homeHighChem.seasons[0].playerId, seedBase: 1,
    });
    const lowResult = runBatchSimulation({
      home: homeLowChem, away, settings: { ...DEFAULT_GAME_SETTINGS, teamChemistryEnabled: true },
      games: 400, focusPlayerId: homeLowChem.seasons[0].playerId, seedBase: 1,
    });

    // The effect is small next to game-to-game noise, so it needs a large sample.
    expect(highResult.tov).toBeLessThan(lowResult.tov);
  });

  it('disabling team chemistry makes high vs low chemistry produce identical results', () => {
    const homeHighChem = { ...buildDemoTeam('HOME', 'Home'), chemistry: 95 };
    const homeLowChem = { ...buildDemoTeam('HOME', 'Home'), chemistry: 10 };
    const away = buildDemoTeam('AWAY', 'Away');

    const highResult = runBatchSimulation({
      home: homeHighChem, away, settings: { ...DEFAULT_GAME_SETTINGS, teamChemistryEnabled: false },
      games: 10, focusPlayerId: homeHighChem.seasons[0].playerId, seedBase: 5,
    });
    const lowResult = runBatchSimulation({
      home: homeLowChem, away, settings: { ...DEFAULT_GAME_SETTINGS, teamChemistryEnabled: false },
      games: 10, focusPlayerId: homeLowChem.seasons[0].playerId, seedBase: 5,
    });

    expect(highResult.tov).toBe(lowResult.tov);
  });
});
