/* What award voters look at, as plain numbers.
 *
 * The weights were fitted to the real votes in the game's NBA record book. With them the panel picks the real winner in 36
 * of 48 MVP races since 1978 (75%; the old weights got 58%), 20 of 43 for Defensive Player since 1983 (47%, was 35%), 43 of
 * 48 for Rookie of the Year (90%, was 84%), 26 of 42 for Sixth Man (62%, was 50%) and 12 of 39 for Most Improved (31%, was
 * 15%). In fits that never saw the season they predicted, the numbers were about the same.
 *
 * Every score splits into four parts, because voters disagree about what matters: what he did (stats), what it was worth
 * (impact), how his team did (team) and how it reads (story). One point is worth one point per game. */

export interface AwardParts { stats: number; impact: number; team: number; story: number }

/** One player's season as the panel sees it. Rates are per game; `ws` and `dws` are on an 82-game schedule. */
export interface AwardFacts {
  ppg: number; rpg: number; apg: number; spg: number; bpg: number; tovPg: number; mpg: number;
  /** EFF rating per game, for leagues that weigh it. */
  efficiency?: number;
  /** Share of his team's games he played (0-1). */
  games: number;
  /** Win Shares for the season so far, and at the pace of a full season for the games he played. */
  ws: number; ws82: number; dws82: number;
  /** True shooting (0-1). */
  ts: number;
  winPct: number;
  /** Team wins per 82 against last season; 0 when unknown. */
  winJump: number;
  /** Points per 100 possessions his team allowed below the league average. */
  teamDefense: number;
  /** Won this award last season / two seasons ago. */
  wonLast?: boolean; wonBefore?: boolean;
  /** All-Defensive selection last season: 1 for the First Team, .5 for the Second. */
  allDefense?: number;
  /** On an All-League team last season. */
  allLeague?: boolean;
  defensiveIQ?: number;
  age?: number;
  /** This season minus last season. */
  jump?: { ppg: number; rpg: number; apg: number; ws82: number };
}

export interface MVPFormulaWeights {
  ppg: number;
  apg: number;
  rpg: number;
  spg: number;
  bpg: number;
  tov: number; // usually negative
  teamWinPct: number; // multiplier applied to the player's team winPct (0-1), rewarding star players on winning teams
  efficiency: number;
  /** Per Win Share, projected to an 82-game schedule so mid-season races stay comparable. */
  winShares?: number;
}

export interface DPOYFormulaWeights {
  spg: number;
  bpg: number;
  rpg: number;
  defensiveIQ: number;
  /** Per Defensive Win Share, projected to an 82-game pace. */
  defensiveWinShares?: number;
  /** Per point his team allowed below the league average, per 100 possessions. */
  teamDefense?: number;
}

export const DEFAULT_MVP_WEIGHTS: MVPFormulaWeights = {
  ppg: 1, apg: 1.5, rpg: 1.15, spg: 0.35, bpg: 0.35, tov: 0, teamWinPct: 47, efficiency: 0, winShares: 0.9,
};

export const DEFAULT_DPOY_WEIGHTS: DPOYFormulaWeights = {
  spg: 1, bpg: 1.05, rpg: 0, defensiveIQ: 0.05, defensiveWinShares: 0.7, teamDefense: 0.155,
};

/** What the weights were before Update 51. Leagues that never changed them move to the new ones. */
export const OLD_MVP_WEIGHTS: MVPFormulaWeights = { ppg: 1, apg: 1.5, rpg: 1.2, spg: 1.5, bpg: 1.5, tov: -0.5, teamWinPct: 10, efficiency: 0, winShares: 1.2 };
export const OLD_DPOY_WEIGHTS: DPOYFormulaWeights = { spg: 3, bpg: 3, rpg: 0.3, defensiveIQ: 0.1, defensiveWinShares: 1.8 };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function mvpParts(f: AwardFacts, w: MVPFormulaWeights = DEFAULT_MVP_WEIGHTS): AwardParts {
  return {
    stats: w.ppg * f.ppg + w.apg * f.apg + w.rpg * f.rpg + w.spg * f.spg + w.bpg * f.bpg + w.tov * f.tovPg + w.efficiency * (f.efficiency ?? 0),
    impact: (w.winShares ?? DEFAULT_MVP_WEIGHTS.winShares!) * f.ws + 10.6 * f.ts,
    team: w.teamWinPct * f.winPct,
    // A team that jumped 20 wins has an MVP story; last year's winner has to be clearly better to win again.
    story: .10 * clamp(f.winJump, -10, 25) - (f.wonLast ? 1.1 : 0) - (f.wonBefore ? .45 : 0),
  };
}

/** All-League teams and All-Stars: the same case with the standings counting for less. */
export function allLeagueParts(f: AwardFacts, w: MVPFormulaWeights = DEFAULT_MVP_WEIGHTS): AwardParts {
  const p = mvpParts(f, w);
  return { ...p, team: p.team * .65, story: 0 };
}

/** All-Defensive teams: a stopper's name counts for more than his team's record. */
export function allDefenseParts(f: AwardFacts, w: DPOYFormulaWeights = DEFAULT_DPOY_WEIGHTS): AwardParts {
  const p = dpoyParts(f, w);
  return { ...p, team: p.team * .5, story: p.story * 1.5 };
}

export function dpoyParts(f: AwardFacts, w: DPOYFormulaWeights = DEFAULT_DPOY_WEIGHTS): AwardParts {
  return {
    stats: w.spg * f.spg + w.bpg * f.bpg + w.rpg * f.rpg + .033 * f.mpg + 5 * f.games,
    impact: (w.defensiveWinShares ?? DEFAULT_DPOY_WEIGHTS.defensiveWinShares!) * f.dws82,
    team: (w.teamDefense ?? DEFAULT_DPOY_WEIGHTS.teamDefense!) * f.teamDefense + 4.2 * f.winPct,
    // Defensive reputation carries over: voters start from the men they already know as stoppers.
    story: 2 * (f.allDefense ?? 0) + (f.wonLast ? .6 : 0) + w.defensiveIQ * (f.defensiveIQ ?? 60),
  };
}

export function royParts(f: AwardFacts): AwardParts {
  return { stats: f.ppg + .7 * f.rpg + 1.28 * f.apg, impact: .9 * f.ws82, team: 0, story: 0 };
}

export function smoyParts(f: AwardFacts): AwardParts {
  return { stats: f.ppg + .55 * f.rpg + .65 * f.apg + 5 * f.games, impact: .57 * f.ws82, team: 15.7 * f.winPct, story: 0 };
}

export function mipParts(f: AwardFacts): AwardParts {
  const j = f.jump ?? { ppg: 0, rpg: 0, apg: 0, ws82: 0 };
  return {
    // The jump first, then how good he is now: 8 to 20 a game wins it, 2 to 8 does not.
    stats: j.ppg + .5 * j.rpg + .7 * j.apg + .2 * f.ppg + .23 * f.rpg + .14 * f.apg + 6.5 * f.games,
    impact: .22 * j.ws82,
    team: 4 * f.winPct,
    // An established star getting better, or a veteran's hot year, is not what the award is for.
    story: (f.allLeague ? -5.2 : 0) - .45 * Math.max(0, (f.age ?? 24) - 24),
  };
}

export const partsTotal = (p: AwardParts) => p.stats + p.impact + p.team + p.story;

/** How far apart two voters read the same case, in points. Fitted so first-place votes split the way the real ones did. */
export const VOTER_NOISE = { mvp: 4, dpoy: 1.4, roy: 2.8, smoy: 2.2, mip: 2.3, allNBA: 4, allDefense: 1.4, allRookie: 2.8 } as const;
