import type { AwardParts } from './awardModel';

/* Award voting: a media panel casts ranked ballots, and the award goes to whoever the panel puts first.
 *
 * Voters are not all alike. Some start from the advanced numbers, some from the standings, some from points, rebounds and
 * assists, and some from the story of the season (see VOTER_TYPES). Each weighs the same case his own way and reads it with a
 * little personal noise, and the panel as a whole averages out to the fitted formula. A runaway leader gets close to every
 * first-place vote; a tight race splits, and an exact tie in points produces co-winners.
 * Everything is seeded from the season and award, so the same league always votes the same way. */

export type VoterTypeId = 'numbers' | 'winning' | 'traditional' | 'story';
export interface VoterType { id: VoterTypeId; label: string; about: string; share: number; weights: AwardParts }

/** The four kinds of voter on every media panel: their share of the panel, and what each counts more (or less) than usual. */
export const VOTER_TYPES: readonly VoterType[] = [
  { id: 'numbers', label: 'Numbers voters', about: 'start from Win Shares and shooting efficiency', share: .28, weights: { stats: .92, impact: 1.75, team: .85, story: .4 } },
  { id: 'winning', label: 'Winning voters', about: 'want the best player on a top team', share: .25, weights: { stats: .92, impact: .8, team: 1.45, story: .9 } },
  { id: 'traditional', label: 'Box score voters', about: 'go by points, rebounds, assists and stops', share: .27, weights: { stats: 1.18, impact: .5, team: .85, story: .6 } },
  { id: 'story', label: 'Story voters', about: 'like a breakthrough and are slow to repeat a name', share: .20, weights: { stats: .96, impact: .9, team: .95, story: 2.5 } },
];
const PARTS = ['stats', 'impact', 'team', 'story'] as const;
/** The panel's average weight on each part, so that together the voters agree with the formula. */
const PANEL_AVERAGE = Object.fromEntries(PARTS.map((k) => [k, VOTER_TYPES.reduce((n, t) => n + t.share * t.weights[k], 0)])) as unknown as AwardParts;

/** Which kind of voter holds seat `v` of `voters`. Seats are fixed, so every award has the same mix. */
export function voterType(v: number, voters: number): VoterType {
  let edge = 0;
  for (const type of VOTER_TYPES) { edge += type.share; if ((v + .5) / voters <= edge + 1e-9) return type; }
  return VOTER_TYPES[VOTER_TYPES.length - 1];
}

/** How one kind of voter split its first-place votes. */
export interface VoteBloc { type: VoterTypeId; voters: number; first: [id: string, votes: number][] }

export type Position3 = 'G' | 'F' | 'C';

/** Per-game line shown on the "why he won" card, saved with the vote so old seasons keep it. */
export interface StatSnapshot {
  gp: number; pts: number; reb: number; ast: number; stl: number; blk: number;
  ws?: number; dws?: number;
  /** The player's team record when the votes were cast. */
  w: number; l: number;
}

export interface VoteLine {
  /** Player id, or team id for team awards. */
  id: string;
  teamId: string | null;
  teamName: string;
  points: number;
  firstVotes: number;
  /** Votes received at each ballot place (index 0 = first place, or 1st team for team selections). */
  places: number[];
  /** Points as a share of a unanimous result (0–1). */
  share: number;
  /** The formula score voters were looking at. */
  score: number;
  position?: Position3;
  stats?: StatSnapshot;
}

export interface AwardVote {
  voters: number;
  /** Points per ballot place, e.g. [10, 7, 5, 3, 1]. */
  pointsByPlace: number[];
  /** Everyone who received a vote, most points first. */
  lines: VoteLine[];
  /** Everyone tied for the most points; more than one means co-winners. */
  winners: string[];
  /** Short, evidence-based reasons the winner won. */
  notes?: string[];
  /** Team selections (All-League, All-Defense, All-Rookie): ids per team, 1st team first. */
  teams?: string[][];
  /** Media panels: first-place votes by kind of voter. */
  blocs?: VoteBloc[];
}

export interface VoteCandidate {
  id: string;
  teamId: string | null;
  teamName: string;
  score: number;
  /** The four parts of the score. With them, each voter weighs the parts his own way (see VOTER_TYPES) and noise is in points. */
  parts?: AwardParts;
  /** -1…1: how strongly the storyline favors him (team success, a breakout, a comeback). */
  story?: number;
  /** 0…1: last year's winner — some voters want someone new. */
  fatigue?: number;
  position?: Position3;
}

export interface PanelOptions {
  voters: number;
  points: number[];
  /** Candidates considered (the leaders by score). */
  field?: number;
  /** Average weight a voter gives the storyline, in standard deviations of the field. */
  storyWeight?: number;
  /** How differently voters read the numbers: in standard deviations of the field, or in points when candidates have parts. */
  noise?: number;
  /** False when voter `v` may not vote for candidate `c` (executives can't vote for their own team). */
  canVote?: (v: number, c: VoteCandidate) => boolean;
}

function hash32(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}

/** A small seeded generator (mulberry32). */
export function seededRandom(key: string): () => number {
  let a = hash32(key) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u = Math.max(1e-12, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/** Field scores as standard scores, so the noise means the same thing for every award's scale. */
function standardize(field: VoteCandidate[]): number[] {
  const n = field.length;
  const mean = field.reduce((s, c) => s + c.score, 0) / n;
  const sd = Math.sqrt(field.reduce((s, c) => s + (c.score - mean) ** 2, 0) / n);
  const floor = Math.max(sd, Math.abs(mean) * 0.05, 1e-6);
  return field.map((c) => (c.score - mean) / floor);
}

function rankLines(lines: VoteLine[]): VoteLine[] {
  return lines.sort((a, b) => b.points - a.points || b.firstVotes - a.firstVotes || b.score - a.score || a.id.localeCompare(b.id));
}

function topField(candidates: VoteCandidate[], size: number): VoteCandidate[] {
  return [...candidates].filter((c) => Number.isFinite(c.score)).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, size);
}

/** Perceived scores for one voter: the numbers, his read of the storyline, and a little noise. */
function perceive(field: VoteCandidate[], z: number[], rng: () => number, storyWeight: number, noise: number): number[] {
  const storyW = storyWeight * (0.3 + rng() * 1.4);
  const fatigueW = rng() < 0.55 ? 0.15 + rng() * 0.4 : 0;
  return field.map((c, i) => z[i] + storyW * (c.story ?? 0) - fatigueW * (c.fatigue ?? 0) + gaussian(rng) * noise);
}

/** Every candidate's parts against the field's average, or null when the award has none. */
function partsField(field: VoteCandidate[]): AwardParts[] | null {
  if (!field.every((c) => c.parts)) return null;
  const mean = Object.fromEntries(PARTS.map((k) => [k, field.reduce((n, c) => n + c.parts![k], 0) / field.length])) as unknown as AwardParts;
  return field.map((c) => Object.fromEntries(PARTS.map((k) => [k, c.parts![k] - mean[k]])) as unknown as AwardParts);
}

/** One media voter's view: his kind's weights, bent a little to his own taste. */
function perceiveParts(parts: AwardParts[], type: VoterType, rng: () => number, noise: number): number[] {
  const taste = PARTS.map((k) => type.weights[k] / PANEL_AVERAGE[k] * (1 + .18 * (rng() - .5)));
  return parts.map((p) => PARTS.reduce((n, k, i) => n + taste[i] * p[k], 0) + gaussian(rng) * noise);
}

/** Ranked single-winner ballot (MVP 10-7-5-3-1, most others 5-3-1). */
export function panelVote(seedKey: string, candidates: VoteCandidate[], opts: PanelOptions): AwardVote {
  const field = topField(candidates, opts.field ?? 15);
  const places = opts.points.length;
  const empty: AwardVote = { voters: opts.voters, pointsByPlace: opts.points, lines: [], winners: [] };
  if (!field.length) return empty;
  const z = standardize(field), parts = partsField(field);
  const tally = field.map((c) => ({ c, points: 0, places: new Array<number>(places).fill(0) }));
  const blocs = new Map<VoterTypeId, { voters: number; first: Map<string, number> }>();
  for (let v = 0; v < opts.voters; v++) {
    const rng = seededRandom(`${seedKey}|voter${v}`);
    const type = voterType(v, opts.voters);
    const seen = parts ? perceiveParts(parts, type, rng, opts.noise ?? 2.5) : perceive(field, z, rng, opts.storyWeight ?? 0, opts.noise ?? 0.35);
    const order = field.map((_, i) => i).filter((i) => !opts.canVote || opts.canVote(v, field[i])).sort((a, b) => seen[b] - seen[a]);
    order.slice(0, places).forEach((i, place) => { tally[i].points += opts.points[place]; tally[i].places[place]++; });
    if (parts && order.length) {
      const bloc = blocs.get(type.id) ?? { voters: 0, first: new Map<string, number>() }, pick = field[order[0]].id;
      bloc.voters++; bloc.first.set(pick, (bloc.first.get(pick) ?? 0) + 1); blocs.set(type.id, bloc);
    }
  }
  const max = opts.voters * opts.points[0];
  const lines = rankLines(tally.filter((t) => t.points > 0).map((t) => ({
    id: t.c.id, teamId: t.c.teamId, teamName: t.c.teamName, points: t.points, firstVotes: t.places[0], places: t.places,
    share: Math.round((t.points / max) * 1000) / 1000, score: Math.round(t.c.score * 10) / 10, ...(t.c.position ? { position: t.c.position } : {}),
  })));
  const top = lines[0]?.points ?? 0;
  return { voters: opts.voters, pointsByPlace: opts.points, lines, winners: lines.filter((l) => l.points === top).map((l) => l.id),
    ...(blocs.size ? { blocs: [...blocs].map(([type, b]) => ({ type, voters: b.voters, first: [...b.first].sort((a, c) => c[1] - a[1] || a[0].localeCompare(c[0])).slice(0, 3) as VoteBloc['first'] })) } : {}) };
}

export type SlotPlan = Partial<Record<Position3 | 'any', number>>;

/** Fill `teams` teams from ranked ids: each position's slots first, then any open spot from whoever's left. */
function assemble(ranked: VoteCandidate[], slots: SlotPlan, teams: number): string[][] {
  const out: string[][] = [];
  const used = new Set<string>();
  const perTeam = Object.values(slots).reduce((s, n) => s + (n ?? 0), 0);
  for (let t = 0; t < teams; t++) {
    const team: string[] = [];
    for (const pos of ['G', 'F', 'C', 'any'] as const) {
      const need = slots[pos] ?? 0;
      const pick = ranked.filter((c) => !used.has(c.id) && (pos === 'any' || c.position === pos)).slice(0, need);
      for (const c of pick) { used.add(c.id); team.push(c.id); }
    }
    // A thin position (a league with few centers) doesn't leave a hole: the next best player fills it.
    for (const c of ranked) { if (team.length >= perTeam) break; if (!used.has(c.id)) { used.add(c.id); team.push(c.id); } }
    out.push(team);
  }
  return out;
}

/**
 * Team selections (All-League, All-Defense, All-Rookie). Each voter fills every team by position
 * (e.g. 2 guards, 2 forwards, 1 center); a 1st-team spot is worth the most points. The final teams
 * are the leaders in points at each position.
 */
export function selectionVote(seedKey: string, candidates: VoteCandidate[], opts: PanelOptions & { slots: SlotPlan; teams: number }): AwardVote {
  const perTeam = Object.values(opts.slots).reduce((s, n) => s + (n ?? 0), 0);
  const field = topField(candidates, opts.field ?? Math.max(perTeam * opts.teams * 2, 20));
  const empty: AwardVote = { voters: opts.voters, pointsByPlace: opts.points, lines: [], winners: [], teams: [] };
  if (!field.length) return empty;
  const z = standardize(field), parts = partsField(field);
  const tally = field.map((c) => ({ c, points: 0, places: new Array<number>(opts.teams).fill(0) }));
  const index = new Map(field.map((c, i) => [c.id, i]));
  for (let v = 0; v < opts.voters; v++) {
    const rng = seededRandom(`${seedKey}|voter${v}`);
    const seen = parts ? perceiveParts(parts, voterType(v, opts.voters), rng, opts.noise ?? 2.5) : perceive(field, z, rng, opts.storyWeight ?? 0, opts.noise ?? 0.35);
    const ranked = field.map((c, i) => ({ c, s: seen[i] })).sort((a, b) => b.s - a.s).map((x) => x.c);
    assemble(ranked, opts.slots, opts.teams).forEach((team, t) => {
      for (const id of team) { const row = tally[index.get(id)!]; row.points += opts.points[t] ?? 0; row.places[t]++; }
    });
  }
  const max = opts.voters * opts.points[0];
  const lines = rankLines(tally.filter((t) => t.points > 0).map((t) => ({
    id: t.c.id, teamId: t.c.teamId, teamName: t.c.teamName, points: t.points, firstVotes: t.places[0], places: t.places,
    share: Math.round((t.points / max) * 1000) / 1000, score: Math.round(t.c.score * 10) / 10, ...(t.c.position ? { position: t.c.position } : {}),
  })));
  const byId = new Map(field.map((c) => [c.id, c]));
  const teams = assemble(lines.map((l) => byId.get(l.id)!), opts.slots, opts.teams).filter((t) => t.length > 0);
  const top = lines[0]?.points ?? 0;
  return { voters: opts.voters, pointsByPlace: opts.points, lines, winners: lines.filter((l) => l.points === top).map((l) => l.id), teams };
}
