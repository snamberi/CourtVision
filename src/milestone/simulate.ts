import { findPlayer } from '../career/career';
import { careerTable, LEADER_STATS, rankLeaders } from '../simulation/allTimeLeaders';
import { autoPlayFromDraft, finishAutoRegularToDraft, playAutoRegularSeason, playAutoRegularSeasonAsync } from '../simulation/autoPlay';
import { awardOptions, computeFinalsMVP, computeSeasonAwards, DEFAULT_AWARD_SETTINGS, type AwardBallotKey, type SeasonAwards } from '../simulation/awards';
import type { GameResult } from '../simulation/boxscore';
import { careerSummary } from '../simulation/careerStats';
import { simulateGame } from '../simulation/engine/game';
import { RNG } from '../simulation/engine/rng';
import { buildHallOfFameCase } from '../simulation/hallOfFame';
import { computeStandings, teamGameInput, type League, type ScheduledGame } from '../simulation/league';
import { getPlayerAwardsHistory } from '../simulation/leagueAnalytics';
import { autoGeneratePlayoffBracket, simulateFullPlayoffs } from '../simulation/playoffs';
import { emptySeasonStatTotals, type PlayerSeason } from '../simulation/types';
import { simulateCareerRound } from '../workers/careerRound';
import { cannotRecover, evaluate, lineFor, numbersFor, permanentCareerGoal, type Match, type Observation } from './evaluate';
import { AWARDS, DOUBLES, emptyCounts, FEATS, HIGHS, HUNT_RECORD_STATS, metricFor, type Counts, type HuntRecords, type Milestone, type Scope, type Unit } from './model';
import type { HuntWorld } from './player';

export interface Attempt {
  matches: Partial<Record<number, Match>>;
  latestMatches?: Partial<Record<number, Match>>;
  counts: Counts;
  box?: GameResult;
  records?: HuntRecords;
  comparison?: Attempt;
}
const recordKeys = Object.keys(HUNT_RECORD_STATS) as (keyof HuntRecords)[];
const gameSetups = new WeakMap<HuntWorld, { games: ScheduledGame[]; teams: Map<string, ReturnType<typeof teamGameInput>> }>();
const defenseRanks = new WeakMap<League['teams'], Set<string>>();
const milestonePlans = new WeakMap<Milestone[], ReturnType<typeof compileMilestones>>();

function compileMilestones(milestones: Milestone[]) {
  const byUnit = new Map<Unit, Milestone[]>();
  const metrics = new Map<Unit, Set<string>>();
  for (const milestone of milestones) {
    const list = byUnit.get(milestone.unit) ?? [];
    list.push(milestone);
    byUnit.set(milestone.unit, list);
    const required = metrics.get(milestone.unit) ?? new Set<string>();
    for (const group of milestone.groups) for (const condition of group) {
      required.add(condition.metric);
      const sample = metricFor(milestone.unit, condition.metric)?.sample;
      if (sample) required.add(sample);
    }
    metrics.set(milestone.unit, required);
  }
  return { units: new Set(byUnit.keys()), byUnit, metrics };
}

function awardFlags(awards: SeasonAwards, playerId: string) {
  const won: Record<string, number> = {};
  for (const [id] of AWARDS) {
    const key = id as AwardBallotKey;
    won[id] = Number(awards[key]?.playerId === playerId || (awards.coWinners?.[key]?.some(candidate => candidate.playerId === playerId) ?? false));
  }
  for (const [id, teams] of [['allLeague', awards.allNBA], ['allDefense', awards.allDefense], ['allRookie', awards.allRookie]] as const)
    won[id] = Number(teams.some(team => team.some(candidate => candidate.playerId === playerId)));
  won.allStar = Number(awards.allStars.some(candidate => candidate.playerId === playerId));
  return won;
}

function countAwards(league: League, player: PlayerSeason, start: number) {
  const won: Record<string, number> = Object.fromEntries(AWARDS.map(([id]) => [id, 0]));
  for (const { key, season } of getPlayerAwardsHistory(league, player.playerId, player)) {
    if (parseInt(season, 10) < start) continue;
    const group = key.replace(/^(allLeague|allDefense|allRookie)[123]$/, '$1');
    if (Object.hasOwn(won, group)) won[group]++;
  }
  return won;
}

function addGame(total: ReturnType<typeof emptySeasonStatTotals>, line: NonNullable<ReturnType<typeof lineFor>>['line']) {
  total.gamesPlayed++;
  for (const key of Object.keys(total) as (keyof typeof total)[]) if (key !== 'gamesPlayed') total[key] += line[key];
}

export async function simulateHuntAttempt(world: HuntWorld, scope: Scope, seed: number, milestones: Milestone[],
  opts: { detailed?: boolean; inspect?: string; records?: boolean; onProgress?: (counts: Counts) => void } = {}): Promise<Attempt> {
  const { playerId, teamId } = world;
  const matches: Record<number, Match> = {};
  const latestMatches: Record<number, Match> | undefined = scope === 'game' ? undefined : {};
  const counts = emptyCounts();
  const records: HuntRecords | undefined = opts.records ? {} : undefined;
  const streaks = new Map<number, number>();
  const needsPlayers = milestones.some(m => m.opponent?.player);
  const needsDefense = milestones.some(m => m.opponent?.topFiveDefense);
  const needsOpponent = milestones.some(m => m.opponent);
  let ratingLeague = world.league;
  const headless = !opts.detailed && !opts.inspect;
  const compact = headless && world.lightweight !== false;
  let plan = milestonePlans.get(milestones);
  if (!plan) {
    plan = compileMilestones(milestones);
    milestonePlans.set(milestones, plan);
  }
  const { units, byUnit, metrics } = plan;
  const wants = (unit: Unit, key: string) => !compact || metrics.get(unit)?.has(key);
  const selectStats = (unit: Unit) => world.lightweight === false ? undefined : metrics.get(unit);
  const checked = (unit: Unit) => (byUnit.get(unit) ?? []).every(m => matches[m.id]?.success);
  let box: GameResult | undefined;
  const hit = (observation: Observation) => {
    for (const milestone of byUnit.get(observation.unit) ?? []) {
      if (matches[milestone.id]?.success) continue;
      let result = evaluate(milestone, observation);
      const goal = milestone.streak ?? 1;
      if (goal > 1) {
        const streak = result?.success ? (streaks.get(milestone.id) ?? 0) + 1 : 0;
        streaks.set(milestone.id, streak);
        if (result) result = { ...result, streak, success: streak >= goal, distance: Math.max(0, goal - streak) + Math.min(0.99, result.distance) };
      }
      if (!result) continue;
      if (latestMatches) latestMatches[milestone.id] = result;
      if (!matches[milestone.id] || result.distance < matches[milestone.id].distance) matches[milestone.id] = result;
    }
  };
  const game = (result: GameResult, unit: 'game' | 'playoffGame', season: string, id: string, league: League, advantage?: string | null) => {
    const key = `${season}:${unit}:${id}`;
    if (key === opts.inspect) box = result;
    if (checked(unit) && !records) return;
    const side = lineFor(result, playerId);
    if (!side) return;
    const detail = `${result.awayTeamId} ${result.awayScore} · ${result.homeTeamId} ${result.homeScore}`;
    if (records) for (const stat of recordKeys) {
      const value = stat === 'rebounds' ? side.line.oreb + side.line.dreb : side.line[stat];
      if (value > (records[stat]?.value ?? -1)) records[stat] = { value, season, detail, playoff: unit === 'playoffGame' };
    }
    if (checked(unit)) return;
    const away = side.team === result.awayTeamId;
    const opponentBox = away ? result.homeBox : result.awayBox;
    let topFiveDefense = false;
    if (needsDefense) {
      let ranks = defenseRanks.get(ratingLeague.teams);
      if (!ranks) {
        ranks = new Set(ratingLeague.teams.map(t => ({ id: t.teamId, defense: t.seasons.map(p => {
          const d = p.attributes.defense;
          return (d.perimeterDefense + d.interiorDefense + d.helpDefense + d.defensiveAwareness) / 4;
        }).sort((a, b) => b - a).slice(0, 8) })).map(({ id, defense }) =>
          ({ id, rating: defense.reduce((sum, rating) => sum + rating, 0) / Math.max(1, defense.length) }))
          .sort((a, b) => b.rating - a.rating).slice(0, 5).map(t => t.id));
        defenseRanks.set(ratingLeague.teams, ranks);
      }
      topFiveDefense = ranks.has(opponentBox.teamId);
    }
    const team = league.teams.find(t => t.teamId === side.team)?.name ?? side.team;
    hit({ unit, key, season, team, detail, ...(needsOpponent ? { opponent: { away, topFiveDefense,
      homeCourtAdvantage: advantage === opponentBox.teamId, players: needsPlayers
        ? Object.values(opponentBox.players).filter(p => p.minutes > 0).map(p => p.playerId) : [] } } : {}),
      stats: { ...numbersFor(side.line, undefined, selectStats(unit)),
        win: Number(side.team === (result.homeScore > result.awayScore ? result.homeTeamId : result.awayTeamId)), margin: side.margin } });
  };
  if (scope === 'game') {
    const league = world.league;
    let setup = gameSetups.get(world);
    if (!setup) {
      setup = { games: league.schedule.filter(g => g.homeTeamId === teamId || g.awayTeamId === teamId), teams: new Map() };
      gameSetups.set(world, setup);
    }
    const picked = setup.games[new RNG(seed).nextInt(setup.games.length)];
    if (!picked) throw new Error('The selected team has no scheduled opponents.');
    const teamInput = (id: string) => {
      const cached = setup.teams.get(id) ?? teamGameInput(league, id);
      setup.teams.set(id, cached);
      return cached;
    };
    const result = simulateGame({
      home: teamInput(picked.homeTeamId), away: teamInput(picked.awayTeamId),
      settings: { ...league.settings, seed }, rules: league.rulesSettings,
      ...(opts.detailed || opts.inspect ? {} : { capture: 'box' as const }),
    });
    counts.games++;
    game(result, 'game', league.season ?? String(world.start), picked.id, league);
    return { matches, counts, box, ...(records ? { records } : {}) };
  }

  const summarizeSeason = (league: League, awards?: SeasonAwards) => {
    const season = league.season ?? String(world.start);
    const playerTeam = league.teams.find(t => t.seasons.some(p => p.playerId === playerId));
    const player = playerTeam?.seasons.find(p => p.playerId === playerId);
    const team = playerTeam?.name ?? 'Free agent';
    const bracket = league.playoffBracket;
    const postseason = bracket?.rounds.flat() ?? [];
    const playIn = bracket?.playIn ?? [];
    counts.seasons++;
    counts.games += league.schedule.filter(g => g.played).length + postseason.reduce((n, series) => n + series.games.length, 0)
      + playIn.filter(g => g.result).length;
    streaks.clear();
    if (!checked('game') || opts.inspect || records) for (const g of league.schedule) {
      if (g.result) game(g.result, 'game', season, g.id, league);
    }
    const champion = Number(!!bracket?.championTeamId && bracket.championTeamId === playerTeam?.teamId);
    const finals = bracket?.rounds.at(-1)?.[0];
    const fmvp = Number(!!finals && (!checked('season') && wants('season', 'fmvp') || !checked('playoffs') && wants('playoffs', 'fmvp'))
      && computeFinalsMVP(finals, league)?.playerId === playerId);
    if (!checked('season')) {
      const standings = ['wins', 'losses', 'margin'].some(key => wants('season', key))
        ? computeStandings(league).find(row => row.teamId === playerTeam?.teamId) : undefined;
      const stats = player?.seasonStats ?? emptySeasonStatTotals();
      const milestones = player?.seasonMilestones;
      hit({ unit: 'season', key: `${season}:season`, season, team, detail: 'Regular season and eligible awards', stats: {
        ...numbersFor(stats, stats.gamesPlayed, selectStats('season')), ...Object.fromEntries([...DOUBLES, ...HIGHS, ...FEATS].map(([key]) => [key, milestones?.[key] ?? 0])),
        ...(standings ? { wins: standings.wins, losses: standings.losses, margin: standings.pointDiff } : {}),
        ...(awards ? awardFlags(awards, playerId) : {}), champion, fmvp,
      } });
    }
    if (!playerTeam || (checked('playoffs') && checked('series') && checked('playoffGame') && !opts.inspect && !records)) return;
    const teamPostseason = postseason.filter(s => s.teamAId === playerTeam.teamId || s.teamBId === playerTeam.teamId);
    const teamPlayIn = playIn.filter(g => g.result && (g.teamAId === playerTeam.teamId || g.teamBId === playerTeam.teamId));
    let wins = 0, losses = 0, margin = 0, seriesWins = 0;
    for (const entry of teamPlayIn) game(entry.result!, 'playoffGame', season, entry.id, league, entry.teamAId);
    for (const series of teamPostseason) {
      if (!series.games.length || !series.winnerTeamId) continue;
      const a = series.teamAId === playerTeam.teamId;
      const won = a ? series.teamAWins : series.teamBWins;
      const lost = a ? series.teamBWins : series.teamAWins;
      const total = emptySeasonStatTotals();
      let seriesMargin = 0;
      series.games.forEach((result, i) => {
        game(result, 'playoffGame', season, `${series.id}:${i}`, league, series.teamAId);
        if (!checked('series')) {
          const side = lineFor(result, playerId);
          if (side) addGame(total, side.line);
        }
        seriesMargin += (result.homeScore - result.awayScore) * (result.homeTeamId === playerTeam.teamId ? 1 : -1);
      });
      const win = Number(series.winnerTeamId === playerTeam.teamId);
      wins += won; losses += lost; margin += seriesMargin; seriesWins += win;
      if (!checked('series')) hit({ unit: 'series', key: `${season}:series:${series.id}`, season, team,
        detail: `Round ${series.round + 1} · ${won}–${lost}`, stats: {
          ...numbersFor(total, total.gamesPlayed, selectStats('series')), wins: won, losses: lost, win, sweep: Number(!!win && lost === 0), margin: seriesMargin,
        } });
    }
    if (!checked('playoffs') && wins + losses > 0) {
      const totals = player?.playoffStats ?? emptySeasonStatTotals();
      // The engine accumulates play-in boxes with postseason stats. Remove them for a bracket-only playoff sample.
      const playInTotals = emptySeasonStatTotals();
      for (const entry of teamPlayIn) {
        const side = lineFor(entry.result!, playerId);
        if (side) addGame(playInTotals, side.line);
      }
      const stats = { ...totals };
      for (const key of Object.keys(stats) as (keyof typeof stats)[]) stats[key] -= playInTotals[key];
      hit({ unit: 'playoffs', key: `${season}:playoffs`, season, team, detail: `${wins}–${losses} in the bracket`, stats: {
        ...numbersFor(stats, stats.gamesPlayed, selectStats('playoffs')), wins, losses, margin, seriesWins, champion, fmvp, undefeated: Number(!!champion && losses === 0),
      } });
    }
  };

  const fastRound = (l: League, base: number) => simulateCareerRound(l, base, playerId, headless, compact);
  const regularSeason = (league: League, seed: number, stop?: (league: League) => boolean) => world.simulationDetail === 'fast'
    ? playAutoRegularSeasonAsync(league, DEFAULT_AWARD_SETTINGS, seed, fastRound, stop, compact)
    : playAutoRegularSeason(league, DEFAULT_AWARD_SETTINGS, seed, headless, compact, stop);
  if (scope !== 'career') {
    const regular = (await regularSeason(world.league, seed)).league;
    const needsPostseason = scope === 'playoffs' || milestones.some(m => m.groups.some(g => g.some(c => c.metric === 'champion' || c.metric === 'fmvp')));
    const result = needsPostseason
      ? simulateFullPlayoffs(autoGeneratePlayoffBracket(regular), regular, seed + 1000, headless, compact).league : regular;
    summarizeSeason(result, units.has('season') && AWARDS.some(([id]) => wants('season', id)) ? computeSeasonAwards(result, awardOptions(undefined)) : undefined);
    return { matches, latestMatches, counts, box, ...(records ? { records } : {}) };
  }

  let { league, extras } = world;
  const stableGoals = compact ? (byUnit.get('career') ?? []).map(permanentCareerGoal) : [];
  const canFinishEarly = !milestones.some(m => (m.streak ?? 1) > 1) && stableGoals.length > 0 && stableGoals.every(m => m.groups.length > 0);
  const awardGoals = canFinishEarly && stableGoals.some(m => m.groups.some(group =>
    group.some(condition => AWARDS.some(([id]) => id === condition.metric))));
  const careerToDate = (player: PlayerSeason) => careerSummary({
    ...player, careerHistory: player.careerHistory?.filter(record => parseInt(record.season, 10) >= world.start),
  });
  const testEarlyFinish = (current: League, player: PlayerSeason, awards: Record<string, number>) => {
    if ([...units].some(unit => unit !== 'career' && !checked(unit))) return false;
    const summary = careerToDate(player);
    const stats = { ...numbersFor(summary.totals, summary.totals.gamesPlayed, selectStats('career')), ...awards,
      ...Object.fromEntries([...DOUBLES, ...HIGHS, ...FEATS].map(([id]) => [id, summary.milestones[id] ?? 0])),
      seasons: summary.seasonsPlayed };
    const season = current.season ?? String(world.start);
    const observation: Observation = { unit: 'career', key: `${season}:career-in-progress`, season,
      team: current.teams.find(t => t.teamId === player.teamId)?.name ?? 'Free agent',
      detail: 'Milestones reached during the career', stats };
    if (!stableGoals.every(goal => evaluate(goal, observation)?.success)) return false;
    hit(observation);
    return true;
  };
  // The cap protects the browser from custom rules or an exceptionally long non-retiring career.
  for (let year = 0; year < 55; year++) {
    const yearSeed = seed + year * 101_111;
    ratingLeague = league;
    const openingPlayer = canFinishEarly ? findPlayer(league, extras, playerId)?.player : undefined;
    const awardsSoFar = awardGoals && openingPlayer ? countAwards(league, openingPlayer, world.start) : {};
    let stoppedEarly = false;
    let scanned = 0;
    const observeRegular = canFinishEarly ? (current: League) => {
      if (stoppedEarly) return true;
      let playedByTarget = false;
      while (current.schedule[scanned]?.played) {
        const g = current.schedule[scanned++];
        if (!g.result || !lineFor(g.result, playerId)) continue;
        playedByTarget = true;
        if (!checked('game') || records) game(g.result, 'game', current.season ?? String(world.start), g.id, current);
      }
      if (playedByTarget) {
        const p = findPlayer(current, extras, playerId)?.player;
        stoppedEarly = !!p && testEarlyFinish(current, p, awardsSoFar);
      }
      return stoppedEarly;
    } : undefined;
    const regular = await regularSeason(league, yearSeed, observeRegular);
    if (stoppedEarly) {
      counts.games += scanned;
      break;
    }
    let played: League | undefined;
    const half = finishAutoRegularToDraft(regular, extras, null, DEFAULT_AWARD_SETTINGS, yearSeed,
      snapshot => { played = snapshot; }, headless, compact);
    const archive = half.league.franchiseHistory?.at(-1);
    if (played) summarizeSeason(played, units.has('season') ? archive?.fullAwards : undefined);
    opts.onProgress?.({ ...counts });
    if (box) break;
    const retired = half.league.retiredPlayers?.find(p => p.playerId === playerId);
    if (retired?.finalSeasonData) {
      counts.careers++;
      const player = retired.finalSeasonData;
      const summary = careerToDate(player);
      const stats = { ...numbersFor(summary.totals, summary.totals.gamesPlayed, selectStats('career')),
        ...(AWARDS.some(([id]) => wants('career', id)) ? countAwards(half.league, player, world.start) : {}),
        ...Object.fromEntries([...DOUBLES, ...HIGHS, ...FEATS].map(([key]) => [key, summary.milestones[key] ?? 0])),
        seasons: summary.seasonsPlayed, age: retired.finalAge };
      const caseMetrics = milestones.some(m => m.groups.some(g => g.some(c => c.metric === 'hof' || c.metric === 'hofScore')));
      if (caseMetrics) {
        const hof = buildHallOfFameCase(player, retired, half.league);
        Object.assign(stats, { hof: Number(hof.inducted), hofScore: hof.score });
      }
      const rankKeys = new Set(milestones.flatMap(m => m.groups.flatMap(g => g.map(c => c.metric))).filter(id => id.startsWith('rank.')));
      if (rankKeys.size) {
        const table = careerTable(half.league, half.extras);
        const publicId: Record<string, string> = { points: 'pts', rebounds: 'reb', assists: 'ast', steals: 'stl', blocks: 'blk', threes: 'tpm' };
        for (const key of rankKeys) {
          const stat = LEADER_STATS.find(s => s.id === publicId[key.slice(5)]);
          const rank = stat && rankLeaders(table, stat).find(row => row.playerId === playerId)?.rank;
          if (rank) (stats as Record<string, number>)[key] = rank;
        }
      }
      hit({ unit: 'career', key: `${retired.finalSeason}:career`, season: retired.finalSeason, team: retired.finalTeamName,
        detail: `Retired at ${retired.finalAge} · ${summary.seasonsPlayed} simulated seasons`, stats });
      break;
    }
    if (canFinishEarly) {
      const p = findPlayer(half.league, half.extras, playerId)?.player;
      if (p && testEarlyFinish(half.league, p, awardGoals ? countAwards(half.league, p, world.start) : {})) break;
    }
    if (units.size === 1 && units.has('career') && !opts.inspect && milestones.length) {
      const current = findPlayer(half.league, half.extras, playerId)?.player;
      if (current) {
        const summary = careerSummary({ ...current, careerHistory: current.careerHistory?.filter(record => parseInt(record.season, 10) >= world.start) });
        const stats = { ...numbersFor(summary.totals, summary.totals.gamesPlayed), seasons: summary.seasonsPlayed,
          ...Object.fromEntries(DOUBLES.map(([id]) => [id, summary.milestones[id]])) };
        if (milestones.every(item => cannotRecover(item, stats))) {
          hit({ unit: 'career', key: `${half.partial.season}:career-bound`, season: half.partial.season, team: current.teamId ?? 'Free agent',
            detail: 'Counting stats exceeded the requested upper bounds before retirement', stats });
          break;
        }
      }
    }
    const next = autoPlayFromDraft(half.league, half.extras, null, yearSeed, half.partial);
    ({ league, extras } = next);
    if (!findPlayer(league, extras, playerId)) break;
  }
  return { matches, latestMatches, counts, box, ...(records ? { records } : {}) };
}
