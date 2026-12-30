import type { TeamBoxScore, PlayerStatLine } from '../boxscore';
import type { LiveCoachingCommand, LiveDefense } from './game';

/*
 * The coach on the other bench. A few times a game he reads the box score, finds what is hurting his team most, and
 * changes something about it: a second defender on your star, a tighter line, more help in the paint, his own hot hand.
 * He also undoes what isn't working. A sharp coach reads the game more often. He uses the same switches you have when
 * you coach a game yourself, and no dice are rolled, so a game replays exactly the same.
 */
export type RivalKind = 'double' | 'single' | 'line' | 'paint' | 'press' | 'back' | 'hot' | 'slow' | 'fast';
/** Saved with the game: what he did, about whom, in which period, at which possession. */
export interface RivalMove { k: RivalKind; who?: string; q: number; at: number }

/** Shares of the game at which he takes stock, by how good he is at adjusting (0 to 100). */
export const readsFor = (skill: number): number[] => (skill >= 65 ? [0.2, 0.38, 0.5, 0.65, 0.78, 0.88] : skill >= 40 ? [0.27, 0.5, 0.75, 0.88] : [0.5, 0.8]);

interface Bench { defense: LiveDefense; base: LiveDefense; double?: string; hot?: string; pace: 'slow' | 'normal' | 'fast'; /** What the scheme answers right now. */ why?: 'line' | 'paint' }
export const benchOf = (scheme: LiveDefense | undefined, double?: string): Bench => ({ defense: scheme ?? 'man', base: scheme ?? 'man', pace: 'normal', ...(double && double !== 'none' && double !== 'hot' ? { double } : {}) });

const add = (lines: PlayerStatLine[], k: 'points' | 'fgm' | 'fga' | 'tpm' | 'tpa' | 'ast') => lines.reduce((n, l) => n + l[k], 0);
/** One look at the game. `mine` is his team's box, `yours` the other's; `share` how much of the game is gone. */
export function rivalRead(bench: Bench, mine: TeamBoxScore, yours: TeamBoxScore, share: number, since: { yours: number; star: number } | null): { moves: Omit<RivalMove, 'q' | 'at'>[]; next: Bench; star: number } {
  const moves: Omit<RivalMove, 'q' | 'at'>[] = [], next = { ...bench }, lines = Object.values(yours.players), own = Object.values(mine.players);
  const lead = mine.points - yours.points, star = [...lines].sort((a, b) => b.points - a.points)[0], minutesLeft = 1 - share;
  const threes = add(lines, 'tpm'), tries = add(lines, 'tpa'), twos = add(lines, 'fgm') - threes, twoTries = add(lines, 'fga') - tries;
  // Is the second defender paying off? Once the others punish it, he goes back to one.
  if (bench.double && since) {
    const l = yours.players[bench.double], got = yours.points - since.yours, his = (l?.points ?? 0) - since.star;
    if (got - his > 100 * 0.24 * 1.12 && his < got * 0.25 || star.playerId !== bench.double && star.points >= (l?.points ?? 0) + 8) { moves.push({ k: 'single', who: bench.double }); next.double = undefined; }
  }
  // One player is beating them.
  if (!next.double && moves.length === 0 && star && star.points >= 9 && star.points / share >= 33 && star.points >= yours.points * 0.27) { moves.push({ k: 'double', who: star.playerId }); next.double = star.playerId; }
  // The line, or the paint: whichever hurts more.
  const line = tries >= 8 && threes / share >= 15 && threes / tries >= 0.4 ? threes / tries - 0.36 : 0, paint = twoTries >= 14 && twos / twoTries >= 0.6 ? twos / twoTries - 0.54 : 0;
  if (lead <= 6 && (line || paint)) {
    const want: LiveDefense = line >= paint ? 'switch' : 'drop';
    if (next.defense !== want) { moves.push({ k: line >= paint ? 'line' : 'paint' }); next.defense = want; }
    next.why = line >= paint ? 'line' : 'paint';
  } else if (share >= 0.7 && lead <= -10 && next.defense !== 'pressure') { moves.push({ k: 'press' }); next.defense = 'pressure'; next.why = undefined; }
  else if (next.defense !== bench.base && lead > 6) { moves.push({ k: 'back' }); next.defense = bench.base; next.why = undefined; }
  // His own hot hand, and the clock.
  const hot = [...own].filter(l => l.fga >= 6 && l.points >= 10 && l.points / share >= 28 && l.fgm / l.fga >= 0.55).sort((a, b) => b.points - a.points)[0];
  if (hot && moves.length < 2 && next.hot !== hot.playerId) { moves.push({ k: 'hot', who: hot.playerId }); next.hot = hot.playerId; }
  if (minutesLeft <= 0.13 && moves.length < 2) {
    const pace = lead >= 7 ? 'slow' as const : lead <= -7 ? 'fast' as const : 'normal' as const;
    if (pace !== next.pace && pace !== 'normal') { moves.push({ k: pace }); next.pace = pace; }
  }
  return { moves: moves.slice(0, 2), next, star: next.double ? yours.players[next.double]?.points ?? 0 : 0 };
}

/** The same switches a person coaching the game has. */
export function commandsFor(teamId: string, at: number, was: Bench, now: Bench): LiveCoachingCommand[] {
  const out: LiveCoachingCommand[] = [];
  if (now.defense !== was.defense) out.push({ kind: 'defense', atPossession: at, teamId, defense: now.defense });
  if (now.double !== was.double) out.push({ kind: 'double', atPossession: at, teamId, target: now.double ?? 'none' });
  if (now.pace !== was.pace) out.push({ kind: 'pace', atPossession: at, teamId, pace: now.pace });
  return out;
}

/** A change made for a reason works a little better than the scheme alone: tighter on your threes, or more bodies at the rim. */
export function readEdge(bench: Bench, skill: number): { closeout: number; rim: number } | null {
  const by = 0.1 + 0.12 * Math.max(0, Math.min(1, skill / 100));
  return bench.why === 'line' ? { closeout: 1 + by, rim: 1 } : bench.why === 'paint' ? { closeout: 1, rim: 1 + by } : null;
}

/** What you're told about it. `team` is the other team's short name. */
export function rivalText(m: RivalMove, team: string): string {
  switch (m.k) {
    case 'double': return `${team} send a second defender at ${m.who}`;
    case 'single': return `${team} stop doubling ${m.who}: the others made them pay`;
    case 'line': return `${team} switch everything to take away your threes`;
    case 'paint': return `${team} pack the paint to stop your drives`;
    case 'press': return `${team} press the whole floor to get back in it`;
    case 'back': return `${team} go back to their usual defense`;
    case 'hot': return `${team} run everything through ${m.who}`;
    case 'slow': return `${team} slow it down to protect the lead`;
    case 'fast': return `${team} speed it up to catch you`;
  }
}
