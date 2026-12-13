import type { GameSettings, PlayerSeason } from '../types';
import type { PlayerStatLine } from '../boxscore';
import { gameOverall } from './overall';
import { RNG } from './rng';

interface HistoricForm {
  star: boolean;
  volume: number;
  accuracy: number;
  pursuit: number;
  extraMinutes: number;
}

export interface MilestonePerformance {
  usage: number;
  threeWeight: number;
  streak: number;
  baseUsage: number;
  historic?: HistoricForm;
}

export function createPlayerPerformance(specialist: boolean, rng: RNG): MilestonePerformance {
  const greenLight = specialist && rng.chance(0.025);
  const usage = greenLight ? 2.6 : specialist ? -0.09 : -0.025;
  const threeWeight = greenLight ? 4 : specialist ? 0.95 : 1;
  return { usage, threeWeight, streak: 0, baseUsage: usage };
}

/** Game-local form. The separate seed stream leaves the standard engine's draw order alone. */
export function createMilestonePerformance(players: PlayerSeason[], seed: number, allowsThrees: boolean, historic = false, balance?: GameSettings['ratingBalance']) {
  const rng = new RNG(seed ^ 0x3c6ef372);
  const volumeRng = historic ? new RNG(seed ^ 0x9ae16a3b) : undefined;
  const active = new Map<string, MilestonePerformance>();
  for (const player of players) {
    const tendencies = player.tendencies.shot;
    const threes = tendencies.corner3 + tendencies.aboveBreak3 + tendencies.pullUp3 + tendencies.catchAndShoot3;
    const share = threes / Math.max(1, Object.values(tendencies).reduce((sum, weight) => sum + weight, 0));
    const specialist = allowsThrees && player.attributes.offense.threePoint >= 88 && share >= 0.24;
    const form = createPlayerPerformance(specialist, rng);
    if (volumeRng) {
      const skill = player.attributes.offense;
      const star = (player.tendencies.ballDominance >= 65 || player.ballHandlerPriority >= 78) &&
        (gameOverall(player, balance) >= 76 || Math.max(skill.finishing, skill.threePoint, skill.midrange) >= 89);
      // An aggressive game plan changes shot opportunities and carries a higher workload.
      const volume = star && volumeRng.chance(.013) ? 3.5 + volumeRng.next() * 1.9 : 0;
      form.historic = { star, volume, accuracy: 0, pursuit: 0, extraMinutes: volume ? 6 : 0 };
      if (volume) form.usage = form.baseUsage = Math.max(form.baseUsage, volume);
      // The rare green lights take some opportunities from ordinary star possessions over a season.
      else if (star && form.baseUsage < 1) {
        form.baseUsage -= .14;
        form.usage = form.baseUsage;
      }
    }
    active.set(player.playerId, form);
  }
  return active;
}

/** Makes earn more opportunities. Misses cool the hand without modifying shot accuracy or ratings. */
export function recordMilestoneShot(player: MilestonePerformance, made: boolean) {
  player.streak = made ? Math.min(6, player.streak + 1) : Math.max(0, player.streak - 2);
  const hot = Math.max(0, player.streak - 2);
  player.usage = player.baseUsage + hot * 0.16;
}

const scoringMarks = [50, 60, 70, 80, 90, 100];
const threeMarks = [12, 15, 20];
function approaching(total: number, marks: number[], distance: number) {
  const next = marks.find(mark => mark > total);
  return next === undefined ? 0 : Math.max(0, 1 - (next - total - 1) / distance);
}

export function updateHistoricForm(form: MilestonePerformance, line: PlayerStatLine, gameFraction: number) {
  const historic = form.historic;
  if (!historic) return;
  const { points, fga, tpm } = line;
  const hot = Math.max(0, form.streak - 2);
  const efficient = fga >= 9 ? Math.max(0, (points - line.ftm) / fga - 1.12) : 0;
  const paceThreshold = historic.volume ? Math.max(16, 39 * gameFraction - 3) : Math.max(20, 42 * gameFraction);
  const track = Math.max(0, Math.min(1, (points - paceThreshold) / 16));
  historic.accuracy = Math.min(.027, hot * .005 + efficient * .016 * Math.min(1, fga / 17));
  historic.pursuit = Math.max(approaching(points, scoringMarks, 8), approaching(tpm, threeMarks, 3));
  const unusual = historic.volume ? 1 : Math.max(track, historic.pursuit);
  historic.extraMinutes = Math.min(15, (historic.volume ? 6 : 0) + track * 7 + historic.pursuit * 4 + hot * .65 * unusual);
  // Sustained scoring earns extra touches. Approaching a landmark makes teammates more likely to pass to him.
  form.usage = form.baseUsage + .18 * hot + .42 * track + Math.min(.14, efficient * .20);
}

/** Clock tactics use the offense's margin. Only a leading offense can be fouled to stop the clock. */
export function historicEndgame(margin: number, clock: number, allowsThrees: boolean, closingPeriod: boolean) {
  const clutch = closingPeriod && clock <= 180 && Math.abs(margin) <= 9;
  const deficit = -margin;
  const hurry = closingPeriod && clock <= 180 && deficit >= (clock <= 24 ? 1 : 2) && deficit <= (clock <= 24 ? 9 : 16);
  const canFoul = closingPeriod && margin > 0 && margin <= 9 && clock > 1
    && (clock <= 25 || (margin >= 4 && clock <= 52) || (margin >= 7 && clock <= 68));
  const threeWeight = hurry && allowsThrees && deficit >= 3 ? (clock <= 24 ? 3.4 : 1.8) : 1;
  return { clutch, hurry, canFoul, threeWeight };
}
