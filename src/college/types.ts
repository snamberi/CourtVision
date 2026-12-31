/*
 * College Coach: you run one of the sixteen programs of the College Conference. A season is 30 conference games and a
 * one-game-a-round tournament; all year long you recruit next year's class; every June your best players are drafted.
 *
 * Everything is seeded and pure (no React, no storage, no clock): the same choices always replay the same run. A run is
 * plain data and stays small, because it travels with the player's account: a player is a seed and three numbers, and
 * his name, home town, position, look and skills are worked out again from the seed (people.ts).
 */

export type Level = 'rookie' | 'pro' | 'legend';
export type ClassYear = 1 | 2 | 3 | 4;
export const YEAR_NAME = ['', 'Freshman', 'Sophomore', 'Junior', 'Senior'] as const;
export const YEAR_SHORT = ['', 'FR', 'SO', 'JR', 'SR'] as const;

/** gp, starts, minutes, points, rebounds, assists, steals, blocks, fgm, fga, tpm, tpa, ftm, fta. */
export type Line = number[];
export const LINE_SIZE = 14;

export interface CollegePlayer {
  /** Who he is (people.ts). */ s: number;
  /** Overall now, in tenths, on the game's own scale (shown 20 lower, as everywhere). */ o: number;
  /** Potential. */ p: number;
  y: ClassYear;
  /** This season. */ l?: Line;
  /** Seasons before this one, added up (your own players only). */ t?: Line;
  /** You promised him a starting job. */ pr?: 1;
}

export type Want = 'play' | 'win' | 'grow' | 'home' | 'name' | 'style';
export type Offense = 'balanced' | 'space' | 'motion' | 'pick' | 'inside';
export type Defense = 'man' | 'switch' | 'zone' | 'press' | 'rim';
export type Minutes = 'starters' | 'balanced' | 'deep';
export type Focus = 'skills' | 'defense' | 'fitness' | 'chemistry';
export interface Plan { /** Your five by hand, or none for the best five. */ start?: number[]; mins: Minutes; off: Offense; def: Defense; focus: Focus }
export interface Meters { chem: number; fit: number; def: number }

/** What you did for one recruit. */
export interface Pitch {
  /** Work put in. */ e: number;
  /** How well you know him, 0 to 3. */ k?: number;
  offer?: 1; promise?: 1; home?: 1; campus?: 1;
  /** Weeks you last called and last sent an assistant (so once a week each). */ c?: number; a?: number;
}

export interface Goal { kind: 'finish' | 'round' | 'class' | 'draft' | 'wins'; n: number; main?: 1; done?: boolean }
export interface Job { /** The athletic director's patience, 0 to 100. */ sec: number; /** Season of a four-season contract, 1 to 4. */ yr: number; /** How many contracts you have finished. */ no: number; goals: Goal[]; /** Tournament titles in this contract. */ won: number }

/** One of your games: who, your points, theirs, home (1), road (0) or neutral (2). */
export type MyGame = [opponent: number, us: number, them: number, where: 0 | 1 | 2];
export interface Tournament { /** Schools still in, in bracket order. */ alive: number[]; /** Every round played: pairs of [school, points]. */ rounds: [number, number, number, number][][]; seeds: number[]; champion?: number }

export interface Leaver { s: number; /** 'draft' or 'portal' */ to: 'draft' | 'portal'; /** Chance he stays, in percent, before any talk. */ stay: number; /** Projected pick (draft) */ pick?: number; talk?: Talk; left?: boolean }
export type Talk = 'truth' | 'role' | 'title';

export interface PortalPlayer { p: CollegePlayer; from: number; /** Your chance, in percent. */ odds: number; tried?: 1; got?: 1 }

/** One name of a draft class: player, school (-1 = a club overseas), pick (0 = not picked) and his last season. */
export interface DraftEntry { s: number; o: number; p: number; y: ClassYear; from: number; pick: number; l?: Line; /** Coached by you. */ me?: 1 }

export interface SeasonRow { y: number; at: number; w: number; l: number; place: number; round: number; champ: number; cls: number; picks: number; fired?: 1 }
/** One of your pros: player, pick, year, the school he played for with you. */
export type Pro = [seed: number, pick: number, year: number, school: number];
/** One of your best players ever: seed, school, last season, class year, overall, career line, honors won with you. */
export interface HallPlayer { s: number; at: number; y: number; n: number; o: number; t: Line; mvp?: number; all?: number; pick?: number }

export type Stage = 'season' | 'tournament' | 'leaving' | 'signing' | 'portal' | 'draft' | 'review';
export interface CollegeRun {
  v: 1; id: string; seed: number;
  /** Grows with everything that moves the run on: two copies of a run are compared by it. */ n: number;
  coach: string; level: Level; me: number;
  /** The year this season started, and how many you have coached before it. */ year: number; season: number;
  stage: Stage;
  /** Conference rounds played, 0 to 30. Two a week. */ round: number;
  /** Actions left this week. */ pts: number;
  rosters: CollegePlayer[][];
  /** Program prestige, 0 to 100, in tenths. */ prestige: number[];
  /** Wins last season, and picks in recent drafts (a fading count). */ last: number[]; made: number[];
  /** Conference record: wins, losses, point difference. */ rec: [number, number, number][];
  games: MyGame[];
  plan: Plan; meters: Meters; /** Weeks of skills practice this season. */ skill: number;
  /** Whether recruits believe your promises, 0 to 100. */ trust: number;
  job: Job;
  /** This year's 60 high-school recruits, best first, and where each committed (-1 = not yet). */
  board: number[]; commits: number[]; pitches: Record<number, Pitch>;
  cup?: Tournament; leaving?: Leaver[]; portal?: PortalPlayer[]; /** Players signed from the portal, by school. */ signed?: [number, CollegePlayer][];
  /** The last draft class, kept until the next one. */ draft?: DraftEntry[]; draftYear?: number; /** Seasons and leagues it was sent to. */ sent?: string[];
  /** What the review shows: prestige before, class rank, offers from other schools. */ review?: { was: number; cls: number; place: number; fired?: 1; offers: number[]; kept?: number };
  history: SeasonRow[]; pros: Pro[]; hall: HallPlayer[];
  /** What happened since you last acted. */ news: string[];
}
