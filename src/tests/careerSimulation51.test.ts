import { expect, it } from 'vitest';
import { developSummer, findPlayer, joinDraft, landSeason, newCareerMeta, startOnTeam, type CareerMeta } from '../career/career';
import { CATEGORIES, categoryValues } from '../career/categories';
import { primeFromSandbox, sandboxBuild, startProgress, type Prime } from '../career/create';
import { withCareerPlaystyle } from '../career/playstyle';
import { answerCareerInvitation, careerWorldInvitation, chooseCareerMentee, createCareerDuo, currentMentee } from '../career/seasonChoices';
import type { CareerWorld } from '../career/storage';
import { buildTeams } from '../worldGames/league';
import { computeMatchups } from '../simulation/engine/matchups';
import { autoPlayToDraft } from '../simulation/autoPlay';
import { DEFAULT_AWARD_SETTINGS } from '../simulation/awards';
import { careerRankReason } from '../career/modes';
import { buildHistoricalLeague, hydrateHistoricalStyles, lastDraftYear, realDraftClasses } from '../history/historicalLeague';
import { prospectsFromSeeds } from '../history/realRollover';
import { simulateBackgroundGame } from '../simulation/engine/backgroundGame';
import { buildStaticOnCourt, simulateGame } from '../simulation/engine/game';
import { blendHistoricalOverall, impactOverall } from '../simulation/engine/playerImpact';
import { computeMakeProbability } from '../simulation/engine/shot';
import { withSoloOpponent } from '../simulation/engine/soloDifficulty';
import { teamMatchup } from '../simulation/engine/teamMatchup';
import { calculateOverall, calibrateOverall, displayOverall, displayRating, gameOverall, playerCaliber } from '../simulation/engine/overall';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateRoundPhased, soloLeagueTeamId, teamGameInput } from '../simulation/league';
import { simulateCareerRound } from '../workers/careerRound';
import { runEngineJob } from '../workers/engineJob';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';

const makeLeague = () => generateFullLeague(124, 6, 11, 8, '2025', { priorSeasons: false });

it('creates a separate duo career and applies the chosen playstyle on court', () => {
  const base = makeLeague();
  const identity = { name: 'Test Rookie', pos: 'PG' as const, jersey: 3, nationality: 'Canada' };
  const meta = newCareerMeta('first', 51, 'myplayer', identity, primeFromSandbox(sandboxBuild(80)), 'exact', identity.name, '2025', startProgress());
  const started = startOnTeam(base.league, base.extras, meta, base.league.teams[0].teamId);
  const world: CareerWorld = { ...started, id: meta.id, phase: 'inSeason' };
  const partnerTeam = world.league.teams[1].teamId;
  const duo = createCareerDuo(meta, world, 'Second Rookie', partnerTeam, 'wing', 'duo');
  expect(duo.meta).toMatchObject({ id: 'duo', mode: 'universe', duo: { playerId: 'Second Rookie', years: [] } });
  expect(findPlayer(world.league, world.extras, 'Second Rookie')).toBeNull();
  expect(findPlayer(duo.world.league, duo.world.extras, 'Second Rookie')?.teamId).toBe(partnerTeam);
  const player = findPlayer(world.league, world.extras, meta.playerId)!.player;
  const assignment = withCareerPlaystyle(player, { offense: 'shooter', defense: 'creator' });
  expect(assignment.tendencies.shot.corner3).toBeGreaterThan(player.tendencies.shot.corner3);
  expect(assignment.attributes).toBe(player.attributes);
  const opposition = [{ ...player, playerId: 'Finisher', ballDominance: 30 }, { ...player, playerId: 'Creator', ballDominance: 90 }];
  expect(computeMatchups(opposition, [assignment, player])).toEqual([1, 0]);
  const end = autoPlayToDraft(duo.world.league, duo.world.extras, null, DEFAULT_AWARD_SETTINGS, 31, undefined, true);
  const landed = landSeason(duo.meta, end.league, end.extras, end.partial.season);
  expect(landed.meta.duo?.years).toHaveLength(1);
  expect(landed.meta.duo?.years[0].stats.gamesPlayed).toBeGreaterThan(0);
}, 30_000);

it('assigns a veteran to the selected teammate and honors a World Games decision', () => {
  const base = makeLeague();
  const identity = { name: 'Test Veteran', pos: 'PG' as const, jersey: 10, nationality: 'USA' };
  const meta = newCareerMeta('veteran', 54, 'myplayer', identity, primeFromSandbox(sandboxBuild(115)), 'exact', identity.name, '2025', startProgress());
  const teamId = base.league.teams[0].teamId;
  meta.setup = { age: 29, teamId, seasonYear: 2025, progression: 'normal' };
  const started = startOnTeam(base.league, base.extras, meta, teamId);
  const team = started.league.teams[0];
  const prospect = team.seasons.find(p => p.playerId !== meta.playerId)!;
  prospect.age = 21;
  const world: CareerWorld = { ...started, id: meta.id, phase: 'atDraft',
    league: { ...started.league, calendarDate: '2028-06-25' } };
  const assigned = chooseCareerMentee(world, meta, prospect.playerId);
  expect(findPlayer(assigned.league, started.extras, prospect.playerId)?.player.training?.plan.mentorId).toBe(meta.playerId);
  expect(currentMentee({ ...world, league: assigned.league }, { ...meta, mentee: assigned.mentee })).toMatchObject({
    playerId: prospect.playerId, baseline: { Shooting: prospect.attributes.offense.threePoint },
  });
  expect(careerWorldInvitation(world, meta)).toMatchObject({ year: 2028, country: 'USA' });
  const accepted = answerCareerInvitation(world, meta, 2028, true);
  const rested = answerCareerInvitation(world, meta, 2028, false);
  expect(buildTeams(accepted.league, world.extras.freeAgents, 2028, 33).teams.get('USA')?.picked).toContain(meta.playerId);
  expect(buildTeams(rested.league, world.extras.freeAgents, 2028, 33).teams.get('USA')?.picked).not.toContain(meta.playerId);
});

it('adds shot quality only to the CPU in a solo game, and plays the very same game with god mode on', () => {
  const { league } = makeLeague();
  const [home, away] = league.teams;
  const input = { home, away, settings: { ...league.settings, seed: 42 }, capture: 'box' as const };
  const matchup = { home: .01, away: -.01, pace: 1 };
  const homeSolo = withSoloOpponent(matchup, { ...input, soloTeamId: home.teamId });
  const awaySolo = withSoloOpponent(matchup, { ...input, soloTeamId: away.teamId });
  expect(homeSolo.home).toBe(matchup.home);
  expect(homeSolo.away).toBeGreaterThan(matchup.away);
  expect(awaySolo.away).toBe(matchup.away);
  expect(awaySolo.home).toBeGreaterThan(matchup.home);
  expect(homeSolo.pace).toBe(matchup.pace);

  const sandbox = { ...input, settings: { ...input.settings, sandboxMode: true } };
  for (const sim of [simulateGame, simulateBackgroundGame]) {
    expect(sim({ ...input, soloTeamId: 'absent-team' })).toEqual(sim(input));
    expect(sim({ ...sandbox, soloTeamId: home.teamId })).toEqual(sim({ ...input, soloTeamId: home.teamId }));
    expect(sim(sandbox)).toEqual(sim(input));
  }
});

it('resolves the human team from the current roster and leaves CPU and online matchups neutral', () => {
  const { league } = makeLeague();
  const [home, away, other] = league.teams;
  const player = home.seasons[0];
  const career = { ...league, soloPlayerId: player.playerId };
  expect(soloLeagueTeamId(career, home.teamId, away.teamId)).toBe(home.teamId);
  expect(soloLeagueTeamId(career, other.teamId, away.teamId)).toBeUndefined();

  const teams = [{ ...home, seasons: home.seasons.slice(1) }, { ...away, seasons: [...away.seasons, player] }, other];
  expect(soloLeagueTeamId({ ...career, teams }, home.teamId, away.teamId)).toBe(away.teamId);

  const franchise = { ...league, coachingUserTeamId: home.teamId };
  expect(soloLeagueTeamId(franchise, home.teamId, away.teamId)).toBe(home.teamId);
  const online = { leagueId: 'test', code: 'test', humans: [home.teamId, away.teamId] };
  expect(soloLeagueTeamId({ ...franchise, online }, home.teamId, away.teamId)).toBeUndefined();
});

it('keeps detailed results for an injured Career player’s team and counts every game once', async () => {
  const { league } = makeLeague();
  const { teamId, seasons: [player] } = league.teams[0];
  league.soloPlayerId = player.playerId;
  league.injuries = { [player.playerId]: { playerId: player.playerId, teamId, gamesRemaining: 2, totalGames: 2, severity: 'minor' } };
  const detailed = await simulateRoundPhased(league, 55, async inputs => inputs.map(input => runEngineJob(input, false)));
  const fast = await simulateCareerRound(league, 55, player.playerId);
  const played = fast.schedule.filter(g => g.played);
  const playerGame = played.find(g => g.homeTeamId === teamId || g.awayTeamId === teamId)!;
  expect(playerGame.result).toEqual(detailed.schedule.find(g => g.id === playerGame.id)?.result);
  expect(played.filter(g => g.result?.simulationDetail === 'background')).toHaveLength(played.length - 1);
  expect(new Set(played.map(g => g.id)).size).toBe(played.length);
  expect(league.schedule.some(g => g.played)).toBe(false);
});

it('creates reproducible and internally consistent background box scores', () => {
  const { league } = makeLeague();
  for (let seed = 0; seed < 24; seed++) {
    const input = { home: league.teams[0], away: league.teams[1], settings: { ...league.settings, seed,
      era: { ...league.settings.era, threePointLineDistance: seed % 2 ? 0 : 23.75 }, injuriesEnabled: true } };
    const game = simulateBackgroundGame(input);
    expect(simulateBackgroundGame(input)).toEqual(game);
    expect(game.result.homeScore).not.toBe(game.result.awayScore);
    expect(game.result.possessionLog).toHaveLength(0);
    for (const box of [game.result.homeBox, game.result.awayBox]) {
      const lines = Object.values(box.players);
      expect(box.points).toBe(lines.reduce((total, line) => total + line.points, 0));
      for (const line of lines) {
        expect(line.points).toBe(2 * line.fgm + line.tpm + line.ftm);
        expect(line.fgm).toBeLessThanOrEqual(line.fga);
        expect(line.ftm).toBeLessThanOrEqual(line.fta);
        expect(line.tpm).toBeLessThanOrEqual(line.tpa);
        if (seed % 2) expect(line.tpa).toBe(0);
      }
    }
  }
});

it('retains manual custom OVR and identifies the recalibrated NBA bands', () => {
  const { league } = makeLeague();
  const player = league.teams[0].seasons[0];
  expect(calibrateOverall(35)).toBe(40);
  expect(calibrateOverall(45)).toBe(50);
  expect(calibrateOverall(65)).toBe(68);
  expect(calibrateOverall(95)).toBe(95);
  expect([40, 60, 80, 100, 120].map(displayRating)).toEqual([20, 40, 60, 80, 100]);
  expect(playerCaliber(19)).toBe('Below NBA caliber');
  expect(playerCaliber(20)).toBe('Fringe NBA player');
  expect(playerCaliber(40)).toBe('Average starter / elite sixth man');
  expect(playerCaliber(75)).toBe('Generational peak');
  expect(playerCaliber(80)).toBe('Beyond historical NBA limits');
  const manual = { ...player, overall: { ...player.overall, mode: 'MANUAL' as const, manualOverall: 135 } };
  expect(calculateOverall(manual)).toBe(135);
  expect(displayOverall(manual)).toBe(135);
  expect(buildStaticOnCourt(manual, [], false, 0)).toEqual(buildStaticOnCourt(player, [], false, 0));
});

it('translates the recalibrated rating gap into effective skills and usage for a historic role player', async () => {
  const history = await loadHistoryForTests();
  const { league } = buildHistoricalLeague(history, 2015, { realDevelopment: false, difficulty: 'normal', attributeModel: 'season-v1' });
  const warriors = league.teams.find(team => team.teamId === 'GSW')!;
  const starter = warriors.seasons.find(player => player.real?.id === 'curryst01')!;
  const reserve = warriors.seasons.find(player => player.real?.id === 'livinsh01')!;
  const original = structuredClone(reserve.attributes);
  const classic = buildStaticOnCourt(reserve, [], false, 0, 'classic');
  const adjusted = buildStaticOnCourt(reserve, [], false, 0, 'calibrated-v1');
  expect(adjusted.attributes.offense.ballSecurity).toBeGreaterThan(classic.attributes.offense.ballSecurity);
  expect(adjusted.attributes.defense.defensiveIQ).toBeGreaterThan(classic.attributes.defense.defensiveIQ);
  expect(adjusted.attributes.defense.defensiveRebounding).toBeGreaterThan(classic.attributes.defense.defensiveRebounding);
  expect(adjusted.roleUsageWeight).toBeGreaterThan(1);
  const shot = { type: 'layup', contest: 'light', fatigueLevel: .2, isClutch: false, isPlayoffs: false, shootingVariance: 0 } as const;
  expect(computeMakeProbability(adjusted.attributes, shot, adjusted.flags, .5)).toBeGreaterThan(computeMakeProbability(classic.attributes, shot, classic.flags, .5));
  expect(adjusted.attributes.physical).toEqual(classic.attributes.physical);
  expect(adjusted.shotTendencies).toEqual(classic.shotTendencies);
  expect(reserve.attributes).toEqual(original);
  expect(buildStaticOnCourt(starter, [], false, 0, 'calibrated-v1')).toEqual(buildStaticOnCourt(starter, [], false, 0, 'classic'));
  expect(buildStaticOnCourt(reserve, [], true, 0)).toEqual(buildStaticOnCourt(reserve, [], false, 0));
});

it('applies the current model to every generated roster and respects sandbox and previous balance versions', () => {
  const { league } = makeLeague();
  const home = league.teams[0], away = league.teams[1];
  const player = home.seasons[0];
  const original = structuredClone(player);
  const standard = buildStaticOnCourt(player, [], false, 0, 'classic');
  const current = buildStaticOnCourt(player, [], false, 0, 'impact-v2');
  for (const p of league.teams.flatMap(team => team.seasons)) {
    expect(buildStaticOnCourt(p, [], false, 0).impact).toBeDefined();
    expect(Number.isFinite(calculateOverall(p))).toBe(true);
  }
  expect(current.attributes).toEqual(standard.attributes);
  expect(current.shotTendencies).toEqual(standard.shotTendencies);
  expect(current.roleUsageWeight).toBeUndefined();
  const legacyPlayer = { ...player, attributes: { ...player.attributes, physical: { ...player.attributes.physical, balance: NaN } } };
  expect(calculateOverall(legacyPlayer)).toBeGreaterThan(25);
  expect(buildStaticOnCourt(legacyPlayer, [], false, 0).impact!.screening).toBe(0);
  expect(buildStaticOnCourt({ ...player, highRatings: true }, [], false, 0).impact).toBeUndefined();
  const game = { home, away, settings: { ...league.settings, seed: 522 }, capture: 'box' as const };
  expect(simulateGame(game)).toEqual(simulateGame({ ...game, settings: { ...game.settings, ratingBalance: 'role-v5' } }));
  expect(simulateGame(game)).not.toEqual(simulateGame({ ...game, settings: { ...game.settings, ratingBalance: 'role-v4' } }));
  const specialist = { ...player, attributes: { ...player.attributes, defense: {
    ...player.attributes.defense, perimeterDefense: 95, contest: 95, closeout: 95, defensiveAwareness: 95,
  }, physical: { ...player.attributes.physical, agility: 95 } } };
  expect(gameOverall(specialist, 'role-v3')).toBeGreaterThan(gameOverall(specialist, 'impact-v2'));
  expect(buildStaticOnCourt(specialist, [], false, 0).impact!.perimeterPressure).toBeGreaterThan(0);
  expect(buildStaticOnCourt(specialist, [], false, 0, 'impact-v2').impact?.perimeterPressure).toBeUndefined();
  expect(buildStaticOnCourt(specialist, [], false, 0, 'role-v3').impact?.playmaking).toBeUndefined();
  expect(buildStaticOnCourt(specialist, [], false, 0, 'role-v4').impact?.playmaking).toBeDefined();
  // God mode changes nothing for a player inside the normal limits; past them his own numbers take over.
  expect(buildStaticOnCourt(player, [], true, 0)).toEqual(buildStaticOnCourt(player, [], false, 0));
  const past = { ...player, attributes: { ...player.attributes, offense: { ...player.attributes.offense, threePoint: 140 } } };
  expect(buildStaticOnCourt(past, [], true, 0).impact).toBeUndefined();
  expect(buildStaticOnCourt(past, [], true, 0).attributes.offense.threePoint).toBe(140);
  expect(buildStaticOnCourt(past, [], false, 0).attributes.offense.threePoint).toBe(99);
  expect(player).toEqual(original);
  expect([0, 4, 8, 15, 22].map(impactOverall)).toEqual([40, 65, 82, 99, 99]);
  const profile = { bpm: 5, minutes: 2_400, games: 70, starts: 65, evidence: 0 };
  expect(blendHistoricalOverall(70, profile)).toBeGreaterThan(blendHistoricalOverall(70, { ...profile, minutes: 150 }));
});

it('uses archived roles across a full league and falls back to attributes when no profile exists', async () => {
  const history = await loadHistoryForTests();
  const { league } = buildHistoricalLeague(history, 2015, { realDevelopment: false, difficulty: 'normal' });
  const roster = league.teams.flatMap(t => t.seasons);
  const profiled = roster.filter(p => buildStaticOnCourt(p, [], false, 0).historical);
  expect(profiled.length).toBeGreaterThan(roster.length * .75);
  const changed = roster.filter(p => gameOverall(p, 'calibrated-v1') !== calculateOverall(p));
  expect(changed.length).toBeGreaterThan(roster.length * .6);
  const player = profiled.find(p => p.real?.id === 'greendr01')!;
  expect(buildStaticOnCourt(player, [], false, 0).historical!.neutralTwo).toBeGreaterThan(0);
  expect(buildStaticOnCourt(player, [], false, 0, 'calibrated-v1').historical).toBeUndefined();
  const evolved = { ...player, season: '2030' };
  // His role carries on after the recorded season, except on the engines saved Milestone Hunts keep.
  expect(buildStaticOnCourt(evolved, [], false, 0).historical!.shotRate).toBeCloseTo(buildStaticOnCourt(player, [], false, 0).historical!.shotRate, 0);
  expect(buildStaticOnCourt(evolved, [], false, 0, 'role-v4').historical).toBeUndefined();
  expect(buildStaticOnCourt(evolved, [], false, 0).impact).toBeDefined();
  const home = teamGameInput(league, 'GSW'), away = teamGameInput(league, 'PHI');
  const settings = { ...league.settings, ratingBalance: 'role-v4' as const, seed: 173, injuriesEnabled: false };
  expect(teamMatchup(home, away, settings).home).toBeGreaterThan(0);
  expect(teamMatchup(home, away, settings).away).toBeLessThan(0);
  expect(teamMatchup(home, away, settings, 20).home).toBeLessThan(teamMatchup(home, away, settings, 5).home);
  const previousSave = { ...league, teams: league.teams.map(team => ({ ...team, historicalStyle: undefined })) };
  expect(hydrateHistoricalStyles(history, previousSave).teams.find(team => team.teamId === 'GSW')?.historicalStyle).toEqual(home.historicalStyle);
  const moved = { ...home, seasons: home.seasons.map(p => ({ ...p, season: '2030' })) };
  expect(teamMatchup(moved, moved, settings)).toEqual({ home: 0, away: 0, pace: 1 });
  const oldSettings = { ...settings, ratingBalance: 'role-v3' as const };
  expect(teamMatchup(home, away, oldSettings)).toEqual({ home: 0, away: 0, pace: 1 });
  const game = { home, away, settings, capture: 'box' as const };
  const neutral = { ...game, home: { ...home, historicalStyle: undefined }, away: { ...away, historicalStyle: undefined } };
  for (const simulate of [simulateGame, (game: Parameters<typeof simulateGame>[0]) => simulateBackgroundGame(game).result]) {
    const changed = Array.from({ length: 12 }, (_, i) => settings.seed + i).some(seed => {
      const seeded = { ...settings, seed };
      const withStyle = simulate({ ...neutral, home, away, settings: seeded });
      const without = simulate({ ...neutral, settings: seeded });
      return withStyle.homeScore !== without.homeScore || withStyle.awayScore !== without.awayScore;
    });
    expect(changed).toBe(true);
  }
  expect(simulateGame({ ...game, settings: oldSettings })).toEqual(simulateGame({ ...neutral, settings: oldSettings }));
});

it('uses the chosen age, season, team and progression in a customized Career', () => {
  const { league, extras } = makeLeague();
  const team = league.teams[0];
  const prime = Object.fromEntries(CATEGORIES.map(category => [category.id, categoryValues(team.seasons[0], category.id)])) as Prime;
  const setup: CareerMeta['setup'] = { age: 24, seasonYear: 2025, teamId: team.teamId, progression: 'fixed' };
  const meta: CareerMeta = { ...newCareerMeta('custom-start', 7, 'sandbox', { name: 'Test Rookie', pos: 'SG', jersey: 0 },
    prime, 'balanced', 'Test Rookie', '2025', startProgress()), setup };
  expect(joinDraft(league, extras, meta).extras.draftClass[0].trueSeason.age).toBe(24);
  const started = startOnTeam(league, extras, meta, team.teamId);
  expect(findPlayer(started.league, started.extras, meta.playerId)).toMatchObject({ teamId: team.teamId, player: { age: 24, season: '2025', careerPlayer: true } });
  expect(started.extras.contracts[meta.playerId].teamId).toBe(team.teamId);
  expect(started.extras.freeAgencyOpen).toBe(extras.freeAgencyOpen);
  expect(developSummer(meta, 24)).toEqual(meta.progress);
  expect(developSummer({ ...meta, setup: { ...setup, progression: 'fast' } }, 24)).not.toEqual(meta.progress);
  expect(careerRankReason({ ...meta, mode: 'wheel' })).toMatch(/Custom career starts/);
});

it('loads all verified 2026 picks with measured bodies while keeping the playable history limit', async () => {
  const history = await loadHistoryForTests();
  expect(lastDraftYear(history)).toBe(2026);
  expect(history.manifest.coverage.supportedStartYears[1]).toBe(2025);
  const seeds = realDraftClasses(history, 2026, 2026, new Set())['2026'];
  expect(seeds).toHaveLength(60);
  expect(seeds.every(seed => seed.heightIn && seed.weightLb && seed.pos && seed.prospectAge)).toBe(true);
  expect(seeds[0]).toMatchObject({ name: 'AJ Dybantsa', heightIn: 81, weightLb: 217, draft: { team: 'WAS', pick: 1 } });
  expect(seeds[30]).toMatchObject({ name: 'Bruce Thornton', draft: { team: 'HOU', pick: 31 } });
  const prospects = prospectsFromSeeds(seeds, '2026', 2026);
  expect(prospects[0].trueSeason.age).toBe(seeds[0].prospectAge);
  expect(prospects[0].trueSeason.development.potential).toBeGreaterThan(prospects[59].trueSeason.development.potential);
});
