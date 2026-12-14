import { emptyStatLine, type GameResult } from '../boxscore';
import { applyEraRules } from '../eraRules';
import { defaultCoachTendencies } from '../league';
import type { GameEvidence } from '../playerDevelopment';
import { buildStaticOnCourt, possessionsPerQuarter, teamWithHistoricalRotation, type SimulateGameOptions, type TeamInput } from './game';
import { rollInjury } from './injuries';
import { LiveRotation } from './liveRotation';
import { createMilestonePerformance, recordMilestoneShot } from './milestonePerformance';
import { RNG } from './rng';
import { computeRuleMods } from './ruleMods';
import { applyThreePointOverride, computeMakeProbability, foulDrawingFromRecord, freeThrowMakeProbability, RIM_TYPES, THREE_POINT_TYPES, type ShotType } from './shot';
import { athleticismOf } from './superstar';
import { gameOverall } from './overall';
import { addCompetitiveSkill, competitiveRatingGain } from './ratingBalance';
import { impactSkills, usesCurrentBalance, usesMatchupBalance, usesPlayerImpact, usesSpecialistBalance } from './playerImpact';
import { teamMatchup } from './teamMatchup';
import { withSoloOpponent } from './soloDifficulty';
import { bondKey } from '../chemistryWeb';

type Form = ReturnType<typeof createMilestonePerformance>;
type Rules = ReturnType<typeof computeRuleMods>;
const bounded = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const rimFoulWeight = (rim: boolean) => rim ? 1.44 : .65;

/** A minutes-weighted rotation and a precomputed shot profile instead of live tactical possessions. */
function teamProfile(team: TeamInput, opponent: TeamInput, input: SimulateGameOptions, rules: Rules, duration: number, rng: RNG, form: Form | undefined) {
  const coach = team.coach ?? defaultCoachTendencies();
  const chemistry = input.settings.teamChemistryEnabled ? ((team.chemistry ?? 70) - 50) * .12 : 0;
  const { sandboxMode, ratingBalance } = input.settings;
  const modernBalance = usesCurrentBalance(ratingBalance) && !sandboxMode;
  const specialists = usesSpecialistBalance(ratingBalance) && !sandboxMode;
  const defense = opponent.seasons.map(p => ({ p, ovr: gameOverall(p, ratingBalance) })).sort((a, b) => b.ovr - a.ovr).slice(0, 8);
  const defensiveIQ = defense.reduce((sum, { p }) =>
    sum + addCompetitiveSkill(p.attributes.defense.defensiveIQ, competitiveRatingGain(p, sandboxMode, ratingBalance) * .6), 0)
    / Math.max(1, defense.length);
  const gap = (defensiveIQ - 62) / 225;
  const rotation = new LiveRotation(team.seasons, duration * 60, coach, input.rules, rng, team.rotationOrder, false, opponent.seasons, !!form, ratingBalance);
  const impact = (season: TeamInput['seasons'][number]) => usesPlayerImpact(season, ratingBalance, sandboxMode)
    ? impactSkills(season.attributes, season, season.tendencies.shot, ratingBalance) : undefined;
  const opposingImpact = modernBalance ? defense.map(({ p }) => impact(p)) : [];
  const opposingRimHelp = Math.max(0, ...opposingImpact.map(defender => defender?.rimHelp ?? 0));
  const perimeterPressure = specialists ? opposingImpact.reduce((sum, defender) => sum + (defender?.perimeterPressure ?? 0), 0)
    / Math.max(1, defense.length) : 0;
  const spacing = modernBalance && rules.shotTypeWeight.three > 0 ? team.seasons.reduce((total, player) =>
    total + (impact(player)?.spacing ?? 0) * rotation.plannedMinutes(player.playerId) / duration, 0) : 0;
  const players = team.seasons.map(season => {
    const player = buildStaticOnCourt(season, input.customBadges ?? [], sandboxMode, chemistry + (team.boost?.[season.playerId] ?? 0), ratingBalance);
    const { offense, defense } = player.attributes;
    const line = emptyStatLine(season.playerId);
    line.minutes = rotation.plannedMinutes(season.playerId);
    const overall = gameOverall(season, ratingBalance);
    const scoringAbility = player.impact && specialists
      ? (offense.finishing + offense.ballHandling + Math.max(offense.threePoint, offense.midrange, offense.closeShot)) / 3 : overall;
    const historical = player.historical;
    const target = player.driving && (player.threePointTarget ?? 0) > 0 ? player.threePointTarget : undefined;
    const shotTendencies = applyThreePointOverride(player.shotTendencies, target, 1, target != null);
    const diet = Object.entries(shotTendencies).map(([key, tendency]) => {
      const type = key as ShotType;
      const three = THREE_POINT_TYPES.includes(type);
      const rim = RIM_TYPES.includes(type);
      const weight = Math.max(0, tendency) * (three ? 1.13 * rules.shotTypeWeight.three : rim ? rules.shotTypeWeight.rim : rules.shotTypeWeight.mid);
      const context = { type, fatigueLevel: input.settings.fatigueEnabled ? .16 : 0,
        isClutch: false, isPlayoffs: false, shootingVariance: 0, defenderDefensiveIQ: defensiveIQ, ruleMods: rules.shot,
        historicalAccuracy: three ? historical?.threeAccuracy : historical?.twoAccuracy,
        historicalNeutral: three ? historical?.neutralThree : historical?.neutralTwo,
        // The fast engine's shot and contest mix ran high from three against recorded percentages.
        historicalCalibration: three && historical?.freeThrows ? -.018 : undefined };
      const open = computeMakeProbability(player.attributes, { ...context, contest: 'open' }, player.flags, .5);
      const light = computeMakeProbability(player.attributes, { ...context, contest: 'light' }, player.flags, .5);
      const contest = computeMakeProbability(player.attributes, { ...context, contest: 'contested' }, player.flags, .5);
      const lineup = player.impact ? Math.min(14, Math.max(0, spacing - player.impact.spacing)) * .0008
        - (rim ? opposingRimHelp * .0015 : perimeterPressure * .0015) : 0;
      const probability = bounded(.18 * open + .50 * light + .32 * contest - gap - (three ? .006 : .047) + lineup, .03, .99);
      return { type, weight, three, rim, probability };
    }).filter(shot => shot.weight > 0);
    if (!diet.length) diet.push({ type: 'rim', weight: 1, three: false, rim: true, probability: .45 });
    let threeWeight = diet.reduce((sum, shot) => sum + (shot.three ? shot.weight : 0), 0);
    const otherWeight = diet.reduce((sum, shot) => sum + (!shot.three ? shot.weight : 0), 0);
    if (target == null && historical?.threeShare != null && threeWeight && otherWeight) {
      const share = .90 * historical.threeShare + .10 * threeWeight / (otherWeight + threeWeight);
      const scale = share * otherWeight / ((1 - share) * threeWeight);
      for (const shot of diet) if (shot.three) shot.weight *= scale;
      threeWeight *= scale;
    }
    let foulDrawing = 1;
    if (historical?.freeThrows) {
      let attempts = 0, freeThrows = 0;
      for (const shot of diet) {
        const foul = .111 * rimFoulWeight(shot.rim);
        attempts += shot.weight * (1 - foul);
        freeThrows += shot.weight * foul * (shot.three ? 3 : 2);
      }
      foulDrawing = foulDrawingFromRecord(historical.freeThrows.attemptsPerFieldGoal, freeThrows / Math.max(.001, attempts));
    }
    const scoringOption = team.scoringOptions?.[1] === season.playerId ? 1.17 : 1;
    // Recorded attempt shares already include the extra possessions high-usage players take.
    const recordedUsage = historical?.freeThrows ? historical.shotRate * (300 * .38 ** .2)
      : historical ? 300 * historical.shotRate ** 1.2 : undefined;
    return {
      line, diet, threeWeight, otherWeight, season, player, form: form?.get(season.playerId),
      overall, foulDrawing,
      usage: line.minutes * (recordedUsage ??
        (25 + season.tendencies.ballDominance + offense.finishing * .3) * (1 + Math.max(0, scoringAbility - 65) / 23)) * scoringOption
        * (player.roleUsageWeight ?? 1),
      passing: line.minutes * (historical ? (.035 + historical.assistRate) ** 1.35 : (20 + offense.passing) * (20 + season.tendencies.passing.assistCreation) / (modernBalance ? 100000 : 1))
        * (1 + .18 * (player.impact?.playmaking ?? 0)),
      rebounding: line.minutes * reboundWeight(defense.defensiveRebounding, historical?.defensiveReboundRate, 20, player.impact?.glass),
      attackingGlass: line.minutes * reboundWeight(offense.offensiveRebounding, historical?.offensiveReboundRate, 5, player.impact?.glass),
      stealing: line.minutes * (20 + defense.steal) ** 2,
      blocking: line.minutes * (12 + defense.block) ** 2,
      foul: line.minutes,
      shots: {} as GameEvidence['shots'][string],
    };
  });
  const creation = players.reduce((sum, p) => sum + p.line.minutes * (p.player.impact?.playmaking ?? 0), 0) / (duration * 5);
  const disruption = players.reduce((sum, p) => sum + p.line.minutes * (p.player.impact?.ballPressure ?? 0), 0) / (duration * 5);
  return { players, totals: weightTotals(players), points: 0, teamId: team.teamId, coach, defensiveIQ, creation, disruption };
}

function reboundWeight(skill: number, historicalRate: number | undefined, average: number, glass = 0): number {
  const base = (20 + skill) ** 2;
  return historicalRate == null ? base * (1 + .24 * glass) : .18 * base + .82 * 6400 * (historicalRate / average) ** 1.2;
}

type Profile = ReturnType<typeof teamProfile>;
type Participant = Profile['players'][number];
type Weight = 'usage' | 'passing' | 'rebounding' | 'attackingGlass' | 'stealing' | 'blocking' | 'foul';

function foulChance(rim: boolean, settings: SimulateGameOptions['settings'], rules: Rules, foulDrawing: number): number {
  return bounded(.111 * settings.foulFrequency * rules.freeThrowFrequency * rimFoulWeight(rim) * foulDrawing, 0, .7);
}

function turnoverChance(shooter: Participant, opponent: Profile, settings: SimulateGameOptions['settings'], rules: Rules): number {
  return bounded(.127 * settings.turnoverFrequencyMultiplier * rules.turnover.stealFrequency
    * (1 + (opponent.defensiveIQ - shooter.player.attributes.offense.ballHandling) / 220)
    * (1 - .065 * (shooter.player.impact?.playmaking ?? 0)) * (1 + .12 * opponent.disruption), 0, .6);
}

function freeThrowChance(shooter: Participant, rules: Rules): number {
  const historical = shooter.player.historical?.freeThrows;
  if (historical) return freeThrowMakeProbability(shooter.player.attributes.offense.freeThrow, rules.shot.freeThrowDifficulty, shooter.player.flags, historical);
  return bounded((.46 + shooter.player.attributes.offense.freeThrow * .004) / Math.max(.1, rules.shot.freeThrowDifficulty), .05, .99);
}

/** Estimate the matchup's neutral scoring margin from the same shot diet and turnover rules used below. */
function expectedRating(team: Profile, opponent: Profile, settings: SimulateGameOptions['settings'], rules: Rules): number {
  let points = 0, usage = 0;
  for (const shooter of team.players) {
    if (!shooter.usage) continue;
    const ft = freeThrowChance(shooter, rules);
    let shotPoints = 0, weight = 0, miss = 0;
    for (const shot of shooter.diet) {
      const foul = foulChance(shot.rim, settings, rules, shooter.foulDrawing);
      const made = bounded(shot.probability + team.creation * .020, 0, 1) * (shot.rim ? .922 : .968);
      shotPoints += shot.weight * (foul * ft + (1 - foul) * made) * (shot.three ? 3 : 2);
      miss += shot.weight * (1 - foul) * (1 - made);
      weight += shot.weight;
    }
    const attempts = weight - miss * bounded(.206 * rules.reboundOffense / Math.max(.1, rules.reboundDefense), 0, .65);
    points += shooter.usage * (1 - turnoverChance(shooter, opponent, settings, rules)) * shotPoints / Math.max(.001, attempts);
    usage += shooter.usage;
  }
  return 100 * points / Math.max(1, usage);
}

function weightTotals(players: ReadonlyArray<{ rebounding: number; attackingGlass: number; stealing: number; blocking: number; foul: number }>) {
  const totals = { rebounding: 0, attackingGlass: 0, stealing: 0, blocking: 0, foul: 0 };
  for (const p of players) {
    totals.rebounding += p.rebounding; totals.attackingGlass += p.attackingGlass;
    totals.stealing += p.stealing; totals.blocking += p.blocking; totals.foul += p.foul;
  }
  return totals;
}

function pick(team: Profile, key: Weight, rng: RNG, excluded?: Participant): Participant {
  const players = team.players;
  let total = 0;
  if (key === 'usage') for (const p of players) total += p.usage * (1 + (p.form?.usage ?? 0));
  else if (key === 'passing') for (const p of players) { if (p !== excluded) total += p.passing; }
  else total = team.totals[key];
  let ticket = rng.next() * total;
  for (const p of players) if (p !== excluded) {
    ticket -= p[key] * (key === 'usage' ? 1 + (p.form?.usage ?? 0) : 1);
    if (ticket < 0) return p;
  }
  return players.find(p => p !== excluded && p.line.minutes > 0) ?? players[0];
}

function pickShot(player: Participant, rng: RNG) {
  const factor = player.form?.threeWeight ?? 1;
  let ticket = rng.next() * (player.otherWeight + player.threeWeight * factor);
  for (const shot of player.diet) {
    ticket -= shot.weight * (shot.three ? factor : 1);
    if (ticket < 0) return shot;
  }
  return player.diet[player.diet.length - 1];
}

function extendStarMinutes(team: Profile, duration: number) {
  const stars = team.players.filter(p => p.line.minutes > 0 && p.overall >= 84 && p.season.minutes.mode !== 'EXACT')
    .sort((a, b) => b.overall - a.overall).slice(0, 2);
  const bench = team.players.filter(p => !stars.includes(p) && p.line.minutes > 0 && p.season.minutes.mode === 'AI');
  const available = bench.reduce((total, p) => total + p.line.minutes, 0);
  if (!stars.length || !available) return;
  let extra = 0;
  const update = (p: Participant, change: number) => {
    const ratio = (p.line.minutes + change) / p.line.minutes;
    p.line.minutes += change;
    p.usage *= ratio; p.passing *= ratio; p.rebounding *= ratio; p.attackingGlass *= ratio;
    p.stealing *= ratio; p.blocking *= ratio; p.foul *= ratio;
  };
  for (const p of stars) {
    const more = Math.min(duration - p.line.minutes, 1.8 * duration / 48, available * .12);
    update(p, more);
    extra += more;
  }
  for (const p of bench) update(p, -p.line.minutes * extra / available);
  team.totals = weightTotals(team.players);
}

/** Produces real scoring totals and weighted player lines without pretending to have a replay. */
export function simulateBackgroundGame(input: SimulateGameOptions, compact = false): { result: GameResult; evidence: GameEvidence } {
  const { settings } = input;
  const rng = new RNG(settings.seed);
  const rules = applyEraRules(computeRuleMods(input.rules), settings);
  const { numberOfQuarters, quarterLengthMinutes, overtimeLengthMinutes } = settings.era;
  const duration = numberOfQuarters * quarterLengthMinutes;
  const form = settings.milestonePerformance === 'classic' ? undefined
    : createMilestonePerformance([...input.home.seasons, ...input.away.seasons], settings.seed ?? 1, settings.era.threePointLineDistance > 0, false, settings.ratingBalance);
  const homeTeam = teamWithHistoricalRotation(input.home, settings);
  const awayTeam = teamWithHistoricalRotation(input.away, settings);
  const home = teamProfile(homeTeam, awayTeam, input, rules, duration, rng, form);
  const away = teamProfile(awayTeam, homeTeam, input, rules, duration, rng, form);
  const projection = usesMatchupBalance(settings.ratingBalance) && !settings.sandboxMode && homeTeam.historicalStyle && awayTeam.historicalStyle
    ? expectedRating(home, away, settings, rules) - expectedRating(away, home, settings, rules) : undefined;
  const matchup = withSoloOpponent(teamMatchup(homeTeam, awayTeam, settings, projection), input);
  const records: GameEvidence = { shots: {}, defense: {}, handling: {} };
  const assistPairs: Record<string, number> = {};
  const injuries: GameResult['injuries'] = [];
  const pace = (home.coach.paceTendency + away.coach.paceTendency) / 2;
  const paceMultiplier = rules.paceMultiplier * (settings.eraPace ?? 1) * matchup.pace;
  const changes = (team: Profile, foe: Profile, homeCourt: number, clutch: boolean) => {
    const shooter = pick(team, 'usage', rng);
    const line = shooter.line;
    line.touches++;
    line.possessionsUsed++;
    if (rng.chance(turnoverChance(shooter, foe, settings, rules))) {
      line.tov++;
      if (rng.chance(.57)) { pick(foe, 'stealing', rng).line.stl++; if (!compact) line.turnoverBreakdown.steal = (line.turnoverBreakdown.steal ?? 0) + 1; }
      return;
    }
    for (let rebound = 0; rebound < 5; rebound++) {
      const owner = rebound ? pick(team, 'attackingGlass', rng) : shooter;
      if (rebound) { owner.line.touches++; owner.line.possessionsUsed++; }
      const stats = owner.line;
      const shot = pickShot(owner, rng);
      let points = 0;
      if (rng.chance(foulChance(shot.rim, settings, rules, owner.foulDrawing))) {
        pick(foe, 'foul', rng).line.pf++;
        const attempts = shot.three ? 3 : 2;
        stats.fta += attempts;
        const chance = freeThrowChance(owner, rules);
        for (let i = 0; i < attempts; i++) if (owner.player.flags.perfectShooter || rng.chance(chance)) { stats.ftm++; points++; }
      } else {
        stats.fga++;
        if (shot.three) stats.tpa++;
        else if (shot.rim) stats.rimAttempts++;
        else stats.midrangeAttempts++;
        const bucket = owner.shots[shot.type] ??= { attempts: 0, makes: 0 };
        bucket.attempts++;
        const blocker = pick(foe, 'blocking', rng);
        blocker.line.blkAtt++;
        const blocked = rng.chance(bounded((shot.rim ? .078 : .032) * rules.blockFrequency * rules.blockSuccess
          * (1 + (blocker.player.attributes.defense.block - 55) / 110), 0, .5));
        const made = !blocked && (owner.player.flags.perfectShooter || rng.chance(shot.probability + homeCourt + team.creation * .020
          + (clutch ? (owner.player.attributes.mental.clutch - 50) * .001 : 0)));
        if (owner.form) recordMilestoneShot(owner.form, made);
        if (made) {
          stats.fgm++;
          bucket.makes++;
          if (shot.three) stats.tpm++;
          else if (shot.rim) stats.rimMakes++;
          else stats.midrangeMakes++;
          points = shot.three ? 3 : 2;
          if (team.players.length > 1 && rng.chance(bounded(((shot.three ? .69 : .48) + team.creation * .06) * rules.assistFrequency, 0, 1))) {
            const assist = pick(team, 'passing', rng, owner).line;
            assist.ast++;
            if (!compact) {
              const pair = bondKey(assist.playerId, stats.playerId);
              assistPairs[pair] = (assistPairs[pair] ?? 0) + 1;
            }
          }
        } else {
          if (blocked) { blocker.line.blk++; stats.ba++; }
          if (rebound < 4 && rng.chance(bounded(.206 * rules.reboundOffense / Math.max(.1, rules.reboundDefense), 0, .65))) {
            pick(team, 'attackingGlass', rng).line.oreb++;
            continue;
          }
          if (rng.chance(.905)) pick(foe, 'rebounding', rng).line.dreb++;
        }
      }
      stats.points += points;
      if (clutch) stats.clutchPoints += points;
      team.points += points;
      break;
    }
  };
  let trips = 0, overtime = 0;
  const court = settings.homeCourtAdvantage * .38;
  const playPeriod = (minutes: number, closing: boolean) => {
    const count = possessionsPerQuarter(minutes, settings.pacePreset, pace, paceMultiplier);
    trips += count;
    for (let i = 0; i < count; i++) {
      const clutch = closing && i >= count * .68 && Math.abs(home.points - away.points) <= 5;
      changes(home, away, court + matchup.home, clutch);
      changes(away, home, matchup.away, clutch);
    }
  };
  for (let q = 0; q < numberOfQuarters; q++) {
    const closing = q === numberOfQuarters - 1;
    if (form && closing && Math.abs(home.points - away.points) <= 10) {
      extendStarMinutes(home, duration);
      extendStarMinutes(away, duration);
    }
    playPeriod(quarterLengthMinutes, closing);
  }
  while (home.points === away.points && overtime < 8) { playPeriod(overtimeLengthMinutes || 5, true); overtime++; }
  if (home.points === away.points) {
    const winner = rng.chance(.5) ? home : away;
    const line = pick(winner, 'usage', rng).line;
    line.fta++; line.ftm++; line.points++; line.clutchPoints++; winner.points++;
  }
  const overtimeMinutes = overtime * (overtimeLengthMinutes || 5);
  for (const team of [home, away]) for (const p of team.players) {
    const { line, player, season } = p;
    if (line.minutes <= 0) continue;
    const fraction = line.minutes / duration;
    line.minutes += fraction * overtimeMinutes;
    records.handling[line.playerId] = line.touches;
    records.defense[line.playerId] = Math.round(trips * fraction);
    records.shots[line.playerId] = p.shots;
    if (!settings.injuriesEnabled) continue;
    const physical = player.attributes.physical;
    const risk = settings.injuryFrequencyMultiplier * (1 - .6 * Math.min(1, Math.max(0, (athleticismOf(season.attributes) - 99) / 11)));
    const injury = rollInjury(.22, physical.durability, season.development.injuryRisk, risk, player.flags, rng, Math.max(1, Math.round(trips * 2 * fraction)));
    if (injury.occurred) injuries.push({ playerId: line.playerId, severity: injury.severity!, recoveryGamesEstimate: injury.recoveryGamesEstimate!, quarter: 1 + rng.nextInt(numberOfQuarters + overtime) });
  }
  const box = (team: Profile) => ({ teamId: team.teamId, points: team.points, players: Object.fromEntries(team.players.map(p => [p.line.playerId, p.line])) });
  return {
    evidence: records,
    result: {
      simulationDetail: 'background', homeTeamId: home.teamId, awayTeamId: away.teamId,
      homeScore: home.points, awayScore: away.points, homeBox: box(home), awayBox: box(away),
      possessionLog: [], ...(!compact ? { assistPairs } : {}), seed: settings.seed ?? 1, injuries, regulationPeriods: numberOfQuarters,
    },
  };
}
