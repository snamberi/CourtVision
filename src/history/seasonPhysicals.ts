import type { SeasonObservation } from './seasonSkills';

/*
 * Athleticism, defense and handling for a real season (attribute model 'season-v4').
 *
 * These used to follow the player's overall level, so every star was an elite athlete (Nikola Jokić jumped higher than
 * Rudy Gobert) and every specialist was slow. There is no public tracking data for most seasons, so they are estimated
 * from what is recorded: height, weight, age, and the plays that need athleticism (blocks, offensive rebounds, steals,
 * free throws drawn, finishing). The weights were fitted to 66 well-known player seasons from 1985 to 2024.
 * Defense comes from the season's defensive rates and All-Defense votes, not from how good a scorer he was.
 */

export interface PhysicalInput {
  heightIn: number; weightLb: number; age: number;
  guard: boolean; big: boolean; center: boolean;
  blkPct: number; orbPct: number; stlPct: number; drbPct: number; ftRate: number; twoPct: number; threeRate: number; astPct: number; usgPct: number; dbpm: number;
  mpg: number | null;
  /** 1.8 for the All-Defensive First Team, 1 for the Second, plus 1 for Defensive Player of the Year. */
  defensiveHonors: number;
  observed?: SeasonObservation;
}

export interface SeasonEvidence {
  speed: number; agility: number; vertical: number; strength: number; stamina: number; durability: number;
  perimeter: number; interior: number; defensiveIQ: number; ballHandling: number; leadership: number; experienceIQ: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function seasonEvidence(p: PhysicalInput): SeasonEvidence {
  const guard = p.guard && !p.big, big = p.big, wing = !guard && !big;
  const end = p.observed?.end ?? 2024;
  const pick = (g: number, w: number, b: number) => (guard ? g : big ? b : w);
  // Each inch past 6'10" costs less: Hakeem Olajuwon and Victor Wembanyama still move.
  const inches = Math.min(82, p.heightIn) - 78 + .4 * Math.max(0, p.heightIn - 82);
  // Pounds over (or under) the usual build for his height: 182 at 6'0", about 6 more per inch.
  const heavy = (p.weightLb - (182 + 6.1 * (p.heightIn - 72))) / 10;
  const old = Math.max(0, p.age - 28);
  // How far each rate sits from the usual one at his position. Offensive rebounds were more common before 2006.
  const blocks = clamp((p.blkPct - pick(.5, .8, p.center ? 2.6 : 1.6)) / pick(.45, .8, 1.8), -1.5, 3);
  const boards = clamp((p.orbPct - pick(2, 3.6, p.center ? 9.5 : 6.5) * (end < 2006 ? 1.2 : 1)) / pick(1.3, 2, 3.2), -1.5, 3);
  const drives = clamp(p.ftRate - .28, -.18, .25) * 10;
  const finishes = clamp(p.twoPct - (p.observed?.leagueTwoPct ?? .5), -.06, .10) * (1 - .7 * Math.min(1, p.threeRate / .4)) * 10;
  const steals = clamp(p.stlPct - pick(1.8, 1.6, 1.2), -1, 1.5);

  // A center who runs the offense from the post and the elbow plays below the rim (Jokić, Sabonis, Marc Gasol).
  const grounded = p.center ? Math.max(0, p.astPct - 14) : 0;

  const speed = clamp(75 + pick(-2, 1.5, 0) - (p.center ? 9.3 : 0) - 2.62 * inches - .97 * heavy - .81 * old + 1.56 * blocks + 1.24 * boards + 2 * drives + 3.5 * steals - grounded * .3, 28, 98);
  const vertical = clamp(74.5 + pick(-17.8, 0, 0) - (p.center ? 5 : 0) - 2.69 * inches - 1.1 * old + 5.6 * blocks + 4.3 * boards + 3.1 * drives + 6.4 * finishes + 2.4 * steals - grounded * .8, 30, 98);
  const strength = clamp(61.3 + pick(-10.1, -5.8, 0) - .62 * inches + 4.17 * (p.weightLb - 210) / 10 + .68 * Math.min(6, old) + 3.46 * boards + 1.81 * drives, 28, 99);
  const minutes = p.mpg ?? 20;
  // A deep reserve's rates come in short stints against other reserves, so they count for less.
  const reserve = clamp((24 - (p.mpg ?? 24)) / 16, 0, 1);
  const seasons = p.observed?.experience ?? Math.max(0, p.age - 22);
  const available = p.observed?.availability;
  const honors = p.defensiveHonors;
  const dbpm = clamp(p.dbpm, -3.5, 4.5);
  // A forward under 6'9" guards the perimeter like a wing. Heavy scoring loads leave less for defense.
  const rover = big && !p.center && p.heightIn <= 81;
  const load = Math.max(0, p.usgPct - 24) * .35;
  const perimeter = clamp(55 + (guard ? 5 + (p.heightIn - 76) * .9 : rover || wing ? 5 : p.center ? -7 : -2)
    + (p.stlPct - pick(1.65, 1.45, 1.2)) * 4 + dbpm * 2.6 + honors * 8.5 + (speed - 72) * .16 - load - 7 * reserve, 25, 99);
  const interior = clamp(45 + (p.center ? 21 : big ? 15 : guard ? -5 : 5) + (p.heightIn - 78) * 1.2 + (p.blkPct - (p.center ? 2.6 : big ? 1.6 : .65)) * 3.2
    + (p.drbPct - (big ? 20 : guard ? 11 : 15)) * .35 + dbpm * 2.6 + honors * (big ? 6 : 3) + (strength - 65) * .1 - 7 * reserve, 25, 99);
  const defensiveIQ = clamp(60 + dbpm * 3 + honors * 7 + Math.min(8, seasons) * .7 - load * .5 - 9 * reserve, 30, 99);
  // Guards bring it up; bigs who run the offense handle it well for their size, not like a guard.
  const ballHandling = clamp(44 + p.astPct * .92 + pick(18, 11, p.center ? 1 : 7) + Math.max(0, p.usgPct - 20) * .55 - Math.max(0, inches - 2) * .8, 24, 99);
  return {
    speed, agility: clamp(speed * .82 + vertical * .12 + 6 - Math.max(0, heavy) * 1.2, 26, 98), vertical, strength,
    stamina: clamp(48 + minutes * 1.18, 50, 97),
    durability: available == null ? 78 : clamp(48 + available * 47, 45, 96),
    perimeter, interior, defensiveIQ, ballHandling,
    leadership: clamp(44 + Math.min(14, seasons) * 1.9 + Math.max(0, minutes - 20) * .55 + Math.min(4, p.observed?.allStars ?? 0) * 3, 40, 97),
    experienceIQ: Math.min(10, seasons) * .6,
  };
}
