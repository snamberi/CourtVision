import { describe, expect, it } from 'vitest';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateGame } from '../simulation/engine/game';
import { clutchPossessions, makeCourtChallenge, playOutRest, readCourtChallenge, runClutchPossession, runDefensiveCall } from '../simulation/takeTheCourt';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import { applyClassStrength } from '../career/classStrength';
import { childName, familyStrengths, inheritPrime } from '../career/familyLegacy';
import { universeRecords, universeTimeline } from '../career/universeBook';
import type { League } from '../simulation/league';
import type { DraftProspect } from '../simulation/gm';
import type { Prime } from '../career/create';

const start = () => generateFullLeague(2026, 4, 10, 8, '2026');

describe('Update 51 Universe and Take the Court picks', () => {
  const lateGame = () => {
    const { league } = start();
    const [home, away] = league.teams;
    const game = simulateGame({ home, away, settings: { ...DEFAULT_GAME_SETTINGS, seed: 99, injuriesEnabled: false } });
    const last = game.possessionLog.length - 1;
    game.possessionLog[last - 1] = { ...game.possessionLog[last - 1], homeScoreAfter: 100, awayScoreAfter: 99 };
    game.possessionLog[last] = { ...game.possessionLog[last], clockSeconds: 40 };
    return { game, home, away, moment: clutchPossessions(game, home.seasons, away.seasons).at(-1)! };
  };

  it('lets you call the defense and play out the rest', () => {
    const { game, moment } = lateGame();
    for (const call of ['double', 'straight', 'foul'] as const) {
      const result = runDefensiveCall(game, moment, call);
      expect(result.pointsScored).toBeGreaterThanOrEqual(0);
      expect(playOutRest(game, moment, result).trips.length).toBeGreaterThan(0);
    }
    expect(runDefensiveCall(game, moment, 'foul').events.join(' ')).toContain('intentionally fouls');
  });

  it('shares a possession as a challenge code that plays the same way for a friend', () => {
    const { game, home, away, moment } = lateGame();
    const code = makeCourtChallenge(game, moment, { teamId: home.teamId, name: home.name }, { teamId: away.teamId, name: away.name });
    const back = readCourtChallenge(code);
    const handler = moment.offense.find(p => p.playerId === moment.entry.ballHandlerId)!.playerId;
    const mine = runClutchPossession(game, moment, handler, 'drive', handler);
    const theirs = runClutchPossession(back.game, back.moment, handler, 'drive', handler);
    expect(theirs.pointsScored).toBe(mine.pointsScored);
    expect(playOutRest(back.game, back.moment, theirs)).toEqual(playOutRest(game, moment, mine));
    expect(() => readCourtChallenge('nope')).toThrow();
  });

  it('makes a draft class thin or loaded without touching your own prospect', () => {
    const { extras } = start() as unknown as { extras?: { draftClass: DraftProspect[] } };
    const p = (id: string, pot: number) => ({ playerId: id, scoutedPotential: pot, scoutingAccuracy: 1,
      trueSeason: { attributes: { physical: { heightInches: 80 }, offense: { closeShot: 50 }, defense: { perimeter: 50 }, mental: { iq: 50 } }, development: { potential: pot } } }) as unknown as DraftProspect;
    void extras;
    const loaded = applyClassStrength([p('a', 60), p('me', 60)], 'loaded', 'me');
    expect((loaded[0].trueSeason.attributes as any).offense.closeShot).toBe(53);
    expect((loaded[0].trueSeason.attributes as any).physical.heightInches).toBe(80);
    expect(loaded[0].trueSeason.development.potential).toBe(65);
    expect(loaded[1].scoutedPotential).toBe(60);
    expect(applyClassStrength([p('a', 60)], 'thin')[0].scoutedPotential).toBe(55);
  });

  it('gives a Universe child the family name and a head start in the parent\'s best skills', () => {
    expect(childName('Jalen Okafor', 'Tre De Moore')).toBe('Jalen De Moore');
    const { league } = start();
    const star = league.teams[0].seasons[0];
    const best = familyStrengths(star);
    expect(best).toHaveLength(3);
    const prime = Object.fromEntries(['size', 'body', 'athleticism', 'finishing', 'midRange', 'threePoint', 'playmaking', 'perimeterD', 'interiorD', 'iq'].map(id => [id, { x: 50 }])) as unknown as Prime;
    const child = inheritPrime(prime, star);
    for (const id of best) expect(child[id].x).toBe(52);
    expect(child.size.x).toBe(50);
  });

  it('builds a timeline and record book across generations', () => {
    const league = {
      teams: [], universe: { careerId: 'b', playerId: 'Kid One', seasons: [{ season: '2030', teamId: 'T', teamName: 'Team', finish: 'Champion', awards: [{ key: 'mvp', label: 'MVP' }] }],
        past: [{ careerId: 'a', playerId: 'Old One', draft: { season: '2026', pick: 1, teamName: 'Team' }, retired: { season: '2029', hallOfFame: 'yes', legacy: 60 } }] },
      franchiseHistory: [
        { season: '2030', championTeamId: 'T', championTeamName: 'Team', championPlayerIds: ['Kid One', 'Other'], mvpPlayerId: 'Kid One', mvpTeamName: 'Team', dpoyPlayerId: null, royPlayerId: null, fmvpPlayerId: 'Kid One',
          teamSeasons: [{ roster: [{ playerId: 'Kid One', gp: 70, pts: 31.2, reb: 5, ast: 7, stl: 1, blk: 0.5 }, { playerId: 'Other', gp: 30, pts: 40, reb: 9, ast: 1, stl: 1, blk: 1 }] }] },
      ],
    } as unknown as League;
    const timeline = universeTimeline(league);
    expect(timeline.map(r => r.season)).toEqual(['2030', '2029', '2026']);
    expect(timeline[0]).toMatchObject({ champion: 'Team', mvp: 'Kid One' });
    expect(timeline[0].mine[0].text).toContain('Won the title');
    const records = universeRecords(league);
    expect(records.find(r => r.id === 'pts')).toMatchObject({ playerId: 'Kid One', value: '31.2', mine: true });
    expect(records.find(r => r.id === 'titles')?.value).toBe('1');
  });
});
