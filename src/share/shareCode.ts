import { Gunzip, gzipSync, strFromU8, strToU8 } from 'fflate';
import type { League, LeagueTeam } from '../simulation/league';
import { assignConferencesAndDivisions, assignMarketSizes, defaultCoachTendencies, generateSeasonSchedule } from '../simulation/league';
import { computeAskingSalary, DEFAULT_CAP_SETTINGS, DEFAULT_GM_FLAGS, DEFAULT_TRADE_SETTINGS, generateDraftClass, generateFutureDraftPicks, pickDraftClassSize, type Contract, type DraftProspect, type GMLeagueExtras } from '../simulation/gm';
import type { PlayerSeason } from '../simulation/types';
import { makeDefaultSeason } from '../simulation/presets/samplePlayers';
import { ALL_BUILTIN_BADGES } from '../simulation/badges';
import { BEARD_STYLES, EXPRESSIONS, EYE_STYLES, HAIR_STYLES, HAT_STYLES, type Appearance } from '../visuals/playerSprite';
import { resolveTeamIdentity, type TeamIdentity } from '../simulation/teamIdentity';
import { allowedCap, applyCap, capConfigOf, type CapConfig } from '../simulation/capConfig';
import { DEFAULT_LEAGUE_RULES, type LeagueRulesSettings } from '../simulation/leagueRules';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import { calculateOverall } from '../simulation/engine/overall';
import { collectPlayerIds, withUniquePlayerId } from '../simulation/playerIds';
import { generateCoachIdentity } from '../simulation/coaching';
import { assignGMPersonalities } from '../simulation/aiGM';
import { seasonStartDate } from '../simulation/calendar';
import { ensureFrontOffice } from '../simulation/frontOffice';
import { upcomingDraftLabel } from '../simulation/draftSeason';
import { RNG } from '../simulation/engine/rng';

/*
 * Sharing what you made: one player, a draft class or a whole custom league, as a code to paste or a small file.
 *
 * Nothing goes through a server, so it costs no storage. A code holds only what can't be made again: names, looks,
 * ratings (two characters each), contracts, team colors and rules. Stats and history stay home. Everything read from a
 * code is checked, held to normal limits and laid over a fresh player, so a broken or edited code can't break a save.
 * What comes from a code never counts on the boards.
 */
const PREFIX = 'CVX1.', MAX_CODE = 1_500_000, MAX_BYTES = 6 * 1024 * 1024;
export type ShareKind = 'player' | 'class' | 'league';
interface Row { i: string; a: number; v: string; f?: string; l?: string; c?: string; n?: string; t?: string; tl?: string; j?: number; g?: string[]; s?: Appearance; d?: (string | number | null)[] }
type Deal = [salary: number, years: number, playerOption: number, teamOption: number];
interface TeamRow { id: string; n: string; b: TeamIdentity; c?: string; d?: string; p: Row[]; k: (Deal | 0)[] }
export interface Shared {
  v: 1; k: ShareKind; n: string; /** Which number is which. */ q: string[];
  p?: Row; r?: { p: Row; u: number; w: number }[];
  t?: TeamRow[]; y?: number; o?: CapConfig; e?: Partial<LeagueRulesSettings>; z?: number; m?: Row[];
}

/* ---- Numbers ---- */
const GROUPS = ['attributes', 'positions', 'tendencies', 'development'] as const;
type Tree = Record<string, unknown>;
function leaves(tree: unknown, path = ''): string[] {
  return Object.entries((tree ?? {}) as Tree).flatMap(([k, v]) => typeof v === 'number' ? [`${path}${k}`] : v && typeof v === 'object' ? leaves(v, `${path}${k}.`) : []);
}
const at = (tree: unknown, path: string) => path.split('.').reduce<unknown>((o, k) => (o as Tree | undefined)?.[k], tree);
const template = () => makeDefaultSeason('x', '2026');
const pathsOf = (p: PlayerSeason) => GROUPS.flatMap(g => leaves(p[g], `${g}.`));
const LIMITS: Record<string, [number, number]> = { 'development.potential': [25, 99], 'development.peakAge': [20, 36], 'development.primeLengthYears': [1, 15],
  'attributes.physical.heightInches': [60, 96], 'attributes.physical.wingspanInches': [60, 108], 'attributes.physical.standingReachInches': [75, 130], 'attributes.physical.weightLbs': [120, 400] };
const pack = (p: PlayerSeason, keys: string[]) => keys.map(k => { const n = Number(at(p, k)); return Math.max(0, Math.min(1295, Number.isFinite(n) ? Math.round(n) : 0)).toString(36).padStart(2, '0'); }).join('');

/* ---- Players ---- */
const text = (s: unknown, max: number) => typeof s === 'string' ? [...s].filter(c => c >= ' ' && !'<>'.includes(c)).join('').trim().slice(0, max) : '';
const BADGES = new Set(ALL_BUILTIN_BADGES.map(b => b.id));
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => list.includes(v as T) ? v as T : undefined;
function look(s: unknown): Appearance | undefined {
  if (!s || typeof s !== 'object') return undefined;
  const a = s as Tree, num = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 100 ? v : undefined, hex = (v: unknown) => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v) ? v : undefined;
  const out: Appearance = { skin: num(a.skin), hairColor: num(a.hairColor), hatColor: num(a.hatColor), eyeColor: num(a.eyeColor), skinHex: hex(a.skinHex), hairHex: hex(a.hairHex), hatHex: hex(a.hatHex),
    hairStyle: oneOf(HAIR_STYLES, a.hairStyle), beardStyle: oneOf(BEARD_STYLES, a.beardStyle), hatStyle: a.hatStyle === 'none' ? 'none' : oneOf(HAT_STYLES, a.hatStyle), eyeStyle: oneOf(EYE_STYLES, a.eyeStyle),
    expression: oneOf(EXPRESSIONS, a.expression), goggles: a.goggles === true || undefined, sleeve: a.sleeve === true || undefined };
  const kept = Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as Appearance;
  return Object.keys(kept).length ? kept : undefined;
}
function rowOf(p: PlayerSeason, keys: string[]): Row {
  return { i: p.playerId, a: Math.round(p.age), v: pack(p, keys), ...(p.firstName ? { f: p.firstName } : {}), ...(p.lastName ? { l: p.lastName } : {}), ...(p.college ? { c: p.college } : {}), ...(p.nationality ? { n: p.nationality } : {}),
    ...(p.archetype ? { t: p.archetype, tl: p.archetypeLabel } : {}), ...(p.jerseyNumber != null ? { j: p.jerseyNumber } : {}), ...(p.badges.length ? { g: p.badges } : {}), ...(look(p.appearance) ? { s: look(p.appearance) } : {}),
    ...(p.draftYear ? { d: [p.draftYear, p.draftRound ?? null, p.draftPick ?? null] } : {}) };
}
function playerOf(row: Row, keys: string[], season: string, teamId: string | null, taken: Set<string>): PlayerSeason {
  const name = text(row?.i, 40), age = Math.round(Number(row?.a));
  if (!name || typeof row.v !== 'string' || row.v.length !== keys.length * 2 || !(age >= 15 && age <= 50)) throw new Error('bad player');
  const p = makeDefaultSeason(name, season, teamId, age), known = new Set(pathsOf(p));
  known.add('development.primeLengthYears');
  keys.forEach((key, i) => {
    if (!known.has(key)) return;
    const n = parseInt(row.v.slice(i * 2, i * 2 + 2), 36), [low, high] = LIMITS[key] ?? [0, 99], names = key.split('.'), last = names.pop()!;
    if (Number.isFinite(n)) (names.reduce<unknown>((o, k) => (o as Tree)[k], p) as Tree)[last] = Math.max(low, Math.min(high, n));
  });
  const jersey = Number(row.j), [year, round, pick] = Array.isArray(row.d) ? row.d : [];
  const whole = (n: unknown, max: number) => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= max ? n : null;
  const done: PlayerSeason = { ...p, source: 'user', firstName: text(row.f, 30) || undefined, lastName: text(row.l, 30) || undefined, college: text(row.c, 50) || undefined, nationality: text(row.n, 40) || undefined,
    archetype: text(row.t, 40) || undefined, archetypeLabel: text(row.tl, 40) || undefined, appearance: look(row.s), badges: (Array.isArray(row.g) ? row.g : []).filter(b => BADGES.has(b)).slice(0, 12),
    ...(row.j != null && Number.isInteger(jersey) && jersey >= 0 && jersey <= 99 ? { jerseyNumber: jersey } : {}), ...(year ? { draftYear: text(year, 9), draftRound: whole(round, 2), draftPick: whole(pick, 120) } : {}) };
  const unique = withUniquePlayerId(done, taken);
  taken.add(unique.playerId);
  unique.development.potential = Math.max(Math.min(99, Math.round(calculateOverall(unique))), unique.development.potential);
  return unique;
}

/* ---- Codes ---- */
function write(shared: Shared): string {
  const bytes = gzipSync(strToU8(JSON.stringify(shared)), { level: 9 });
  let binary = '';
  for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const isShareCode = (code: string) => code.trim().startsWith(PREFIX);
/** Reads a code. Throws one plain sentence when it can't. */
export function readShare(input: string): Shared {
  const code = input.replace(/\s+/g, '');
  if (!code.startsWith(PREFIX)) throw new Error('That is not a Court Vision share code.');
  if (code.length > MAX_CODE || !/^[\w-]+$/.test(code.slice(PREFIX.length))) throw new Error('This code looks cut off. Ask for the whole code, or for the file.');
  try {
    const bytes = Uint8Array.from(atob(code.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), parts: Uint8Array[] = [];
    let size = 0;
    const unzip = new Gunzip(part => { size += part.length; if (size > MAX_BYTES) throw new Error('too big'); parts.push(part); });
    for (let i = 0; i < bytes.length; i += 4096) unzip.push(bytes.subarray(i, i + 4096), i + 4096 >= bytes.length);
    const all = new Uint8Array(size); let to = 0;
    for (const part of parts) { all.set(part, to); to += part.length; }
    const shared = JSON.parse(strFromU8(all)) as Shared;
    if (shared.v !== 1 || !Array.isArray(shared.q) || shared.q.length > 400 || shared.q.some(k => typeof k !== 'string')) throw new Error('bad');
    shared.n = text(shared.n, 60) || 'Shared';
    // Build it once now, so a bad code is caught here and not halfway into a league.
    if (shared.k === 'player') playerOf(shared.p!, shared.q, '2026', null, new Set());
    else if (shared.k === 'class') { if (!shared.r?.length || shared.r.length > 120) throw new Error('bad'); shared.r.forEach(r => playerOf(r.p, shared.q, '2026', null, new Set())); }
    else if (shared.k === 'league') openLeague(shared, null, 1);
    else throw new Error('bad');
    return shared;
  } catch { throw new Error('This code can’t be opened. Ask for the whole code, or for the file.'); }
}

/* ---- Making codes ---- */
const start = (k: ShareKind, n: string): Shared => ({ v: 1, k, n, q: pathsOf(template()).concat('development.primeLengthYears') });
export function sharePlayer(p: PlayerSeason): string { const s = start('player', p.playerId); return write({ ...s, p: rowOf(p, s.q) }); }
export function shareClass(list: DraftProspect[], name: string): string {
  const s = start('class', name);
  return write({ ...s, r: list.slice(0, 120).map(d => ({ p: rowOf(d.trueSeason, s.q), u: Math.round(d.scoutedPotential), w: Math.round(d.scoutingAccuracy * 100) })) });
}
const plainRules = (rules: LeagueRulesSettings | undefined) => {
  const base = DEFAULT_LEAGUE_RULES as unknown as Tree;
  return Object.fromEntries(Object.entries(rules ?? {}).filter(([k, v]) => (typeof v === 'boolean' || typeof v === 'number') && v !== base[k]));
};
/** The league as it stands today: teams, players, contracts and rules, without its games and history. */
export function shareLeague(league: League, extras: GMLeagueExtras, name: string): string {
  const s = start('league', name), games = Math.round(league.schedule.length * 2 / Math.max(1, league.teams.length));
  return write({ ...s, y: Number.parseInt(league.season ?? '2026', 10), o: capConfigOf(extras.capSettings), e: plainRules(league.rulesSettings) as Partial<LeagueRulesSettings>, z: games,
    t: league.teams.map(t => ({ id: t.teamId, n: t.name, b: resolveTeamIdentity(t), c: t.conferenceId, d: t.divisionId, p: t.seasons.map(p => rowOf(p, s.q)),
      k: t.seasons.map(p => { const c = extras.contracts[p.playerId]; return c ? [Math.round(c.annualSalary / 1000), c.yearsRemaining, c.playerOption ? 1 : 0, c.teamOption ? 1 : 0] as Deal : 0; }) })),
    m: [...extras.freeAgents].sort((a, b) => calculateOverall(b) - calculateOverall(a)).slice(0, 60).map(p => rowOf(p, s.q)) });
}

/* ---- Opening codes ---- */
const offBoards = (league: League, teamId: string | null): League => { const l = ensureFrontOffice(league, teamId); return { ...l, frontOffice: { ...l.frontOffice!, sandboxUsed: true } }; };
/** Whether a player or a draft class from a code may come into this league: only god mode ones, which never count on the boards. */
export const canBringIn = (league: League) => !!league.settings.sandboxMode && !league.online;

export function addSharedPlayer(league: League, extras: GMLeagueExtras, shared: Shared, teamId: string | null): { league: League; extras: GMLeagueExtras; name: string } {
  const season = league.season ?? '2026', team = league.teams.find(t => t.teamId === teamId);
  const p = playerOf(shared.p!, shared.q, season, team?.teamId ?? null, collectPlayerIds(league, extras)), name = p.playerId;
  if (!team) return { league, extras: { ...extras, freeAgents: [...extras.freeAgents, p] }, name };
  const contract: Contract = { playerId: name, teamId: team.teamId, annualSalary: computeAskingSalary(calculateOverall(p), extras.capSettings), yearsRemaining: 3, playerOption: false, teamOption: false };
  return { league: { ...league, teams: league.teams.map(t => t === team ? { ...t, seasons: [...t.seasons, p] } : t) }, extras: { ...extras, contracts: { ...extras.contracts, [name]: contract } }, name };
}
export const canUseClass = (league: League, extras: GMLeagueExtras) => canBringIn(league) && !extras.draftDayOpen && ['regular_season', 'preseason'].includes(league.seasonPhase ?? 'regular_season');
/** The code's class takes the place of this year's. */
export function takeSharedClass(league: League, extras: GMLeagueExtras, shared: Shared): GMLeagueExtras {
  const taken = collectPlayerIds(league, { ...extras, draftClass: [] }), label = upcomingDraftLabel(league);
  return { ...extras, draftClass: prospects(shared, label, taken), draftWorkouts: {}, draftQueue: undefined };
}
const prospects = (shared: Shared, label: string, taken: Set<string>): DraftProspect[] => (shared.r ?? []).map(r => {
  const trueSeason = playerOf(r.p, shared.q, label, null, taken);
  return { playerId: trueSeason.playerId, trueSeason, scoutedPotential: Math.max(25, Math.min(99, Math.round(Number(r.u)) || trueSeason.development.potential)), scoutingAccuracy: Math.max(0.3, Math.min(1, (Number(r.w) || 70) / 100)) };
});

export function openLeague(shared: Shared, teamId: string | null, seed = 1): { league: League; extras: GMLeagueExtras } {
  const rows = shared.t ?? [], year = Math.round(Number(shared.y));
  if (rows.length < 2 || rows.length > 60 || !(year >= 1946 && year <= 2200)) throw new Error('bad league');
  const season = `${year}`, rng = new RNG(seed), taken = new Set<string>(), ids = new Set<string>(), coaches = new Set<string>(), contracts: Record<string, Contract> = {};
  let extras: GMLeagueExtras = { contracts, freeAgents: [], capSettings: { ...DEFAULT_CAP_SETTINGS }, draftClass: [], tradeSettings: { ...DEFAULT_TRADE_SETTINGS }, ...DEFAULT_GM_FLAGS, freeAgencyOpen: true };
  extras = applyCap(extras, { ...allowedCap(shared.o ?? capConfigOf(DEFAULT_CAP_SETTINGS), true), scaleContracts: false });
  let teams = rows.map((row, i): LeagueTeam => {
    const id = /^[A-Za-z0-9-]{2,12}$/.test(row.id) && !ids.has(row.id) ? row.id : `T${String(i).padStart(2, '0')}`, name = text(row.n, 40) || `Team ${i + 1}`;
    ids.add(id);
    if (!Array.isArray(row.p) || row.p.length > 40) throw new Error('bad team');
    const seasons = row.p.map((r, j) => {
      const p = playerOf(r, shared.q, season, id, taken), deal = Array.isArray(row.k?.[j]) ? row.k[j] as Deal : null, pay = Number(deal?.[0]) * 1000;
      contracts[p.playerId] = { playerId: p.playerId, teamId: id, annualSalary: pay >= 0 && pay <= 200_000_000 ? pay : computeAskingSalary(calculateOverall(p), extras.capSettings), yearsRemaining: Math.max(1, Math.min(6, Math.round(Number(deal?.[1])) || 1)), playerOption: !!deal?.[2], teamOption: !!deal?.[3] };
      return p;
    });
    const identity = resolveTeamIdentity({ teamId: id, name, identity: row.b && typeof row.b === 'object' ? { ...row.b, championshipYears: undefined } : undefined });
    return { teamId: id, name, identity, seasons, coach: defaultCoachTendencies(), chemistry: 65, coachIdentity: generateCoachIdentity(rng, season, coaches), ...(row.c === 'east' || row.c === 'west' ? { conferenceId: row.c } : {}), ...(row.d ? { divisionId: text(row.d, 20) } : {}) };
  });
  if (teams.some(t => !t.conferenceId)) teams = assignConferencesAndDivisions(teams);
  const all = teams.map(t => t.teamId), games = Math.max(10, Math.min(82, Math.round(Number(shared.z)) || 82));
  const league: League = { teams: assignMarketSizes(teams, rng), schedule: generateSeasonSchedule(all, games), settings: { ...DEFAULT_GAME_SETTINGS }, season, calendarDate: seasonStartDate(season), calendarRound: -1,
    rulesSettings: { ...DEFAULT_LEAGUE_RULES, ...plainRules(sameKinds(shared.e)) } };
  extras = { ...extras, freeAgents: (shared.m ?? []).slice(0, 60).map(r => playerOf(r, shared.q, season, null, taken)), teamPersonalities: assignGMPersonalities(all, seed + 42424), futurePicks: generateFutureDraftPicks(all, year + 1),
    draftClass: shared.r?.length ? prospects(shared, `${year + 1}`, taken) : generateDraftClass(pickDraftClassSize(teams.length, rng), seed + 9999, `${year + 1}`, taken) };
  return { league: offBoards(league, teamId), extras };
}
/** Only rules this version knows, each of the right kind. */
function sameKinds(rules: unknown): LeagueRulesSettings {
  const base = DEFAULT_LEAGUE_RULES as unknown as Tree;
  return Object.fromEntries(Object.entries((rules ?? {}) as Tree).filter(([k, v]) => typeof v === typeof base[k] && (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1000)))) as unknown as LeagueRulesSettings;
}
