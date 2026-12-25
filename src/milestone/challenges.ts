import { makeDefaultSeason } from '../simulation/presets/samplePlayers';
import { CARD_HISTORICAL_ATTRIBUTES, CURRENT_HISTORICAL_ATTRIBUTES } from '../history/datasetInfo';
import { checkMilestone, HUNT_ROTATIONS, type Condition, type HuntConfig, type Unit } from './model';

const threshold = (metric: string, value: number, minimum = 1): Condition => ({ metric, op: '>=', value, minimum });
export const RECORD_CHALLENGES: { label: string; unit: Unit; conditions: Condition[] }[] = [
  { label: 'Wilt Chamberlain · 100 points', unit: 'game', conditions: [threshold('points', 100)] },
  { label: 'Klay Thompson · 14 threes', unit: 'game', conditions: [threshold('tpm', 14)] },
  { label: 'Michael Jordan · MVP and DPOY', unit: 'season', conditions: [threshold('mvp', 1), threshold('dpoy', 1)] },
  { label: 'Russell Westbrook · Triple-double season', unit: 'season',
    conditions: [threshold('avg.points', 10, 58), threshold('avg.rebounds', 10, 58), threshold('avg.ast', 10, 58)] },
  { label: 'Hakeem Olajuwon · Quadruple-double', unit: 'game', conditions: [threshold('quadrupleDoubles', 1)] },
];

const prefix = 'CVH1.';
const maxLength = 48_000;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown, min: number, max: number) => Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max;
const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const oneOf = (value: unknown, ...values: (string | undefined)[]) => values.some(option => value === option);
const boolean = (value: unknown) => value === undefined || typeof value === 'boolean';
const defaultBuild = makeDefaultSeason('', '', null);
function numericShape(value: unknown, defaults: object): boolean {
  return object(value) && Object.entries(defaults).every(([key, example]) => typeof example === 'number' ? finite(value[key])
    : typeof example === 'object' && example !== null ? numericShape(value[key], example) : true);
}

function validScenario(value: unknown): boolean {
  if (!object(value) || !text(value.player, 200) || !integer(value.endYear, 0, 2200)
    || !oneOf(value.playerSource, 'career', undefined)) return false;
  const player = value.careerPlayer;
  if (value.playerSource === 'career' && !player) return false;
  if (player !== undefined) {
    if (!object(player) || !text(player.name, 200) || !text(player.season, 20) || (player.teamId !== null && !text(player.teamId, 25))
      || !object(player.build)) return false;
    const p = player.build;
    if (!text(p.playerId, 200) || !integer(p.age, 1, 3000) || !numericShape(p.attributes, defaultBuild.attributes)
      || !numericShape(p.positions, defaultBuild.positions) || !numericShape(p.tendencies, defaultBuild.tendencies)
      || !numericShape(p.development, defaultBuild.development) || !numericShape(p.minutes, defaultBuild.minutes)
      || !object(p.overall) || !oneOf(p.overall.mode, 'AUTO', 'MANUAL') || !finite(p.ballHandlerPriority)
      || !Array.isArray(p.badges) || p.badges.length > 100 || !p.badges.every(b => text(b, 100))
      || !oneOf(p.careerGodMode, 'regular', 'ultra', 'cosmic', 'growth', undefined) && p.careerGodMode !== true) return false;
  }
  const start = value.careerStart;
  if (start !== undefined && (!object(start) || start.age !== undefined && !integer(start.age, 18, 45)
    || start.seasonYear !== undefined && !integer(start.seasonYear, 1946, 2200) || start.teamId !== undefined && !text(start.teamId, 25)
    || !oneOf(start.progression, 'normal', 'slow', 'fast', 'fixed', undefined))) return false;
  const tune = value.playerTuning;
  return tune === undefined || object(tune) && (tune.rotation === undefined || typeof tune.rotation === 'string' && Object.hasOwn(HUNT_ROTATIONS, tune.rotation))
    && [tune.customMinutes, tune.usage, tune.threePointVolume].every(n => n === undefined || finite(n)) && boolean(tune.ignoreFatigue);
}

function validHunt(value: unknown): value is HuntConfig {
  if (!object(value) || !validScenario(value) || !oneOf(value.mode, 'independent', 'combined') || !oneOf(value.sample, 'first', 'fixed')
    || !integer(value.seed, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER) || !integer(value.attempts, 1, 10_000_000)
    || !(value.minutes === 'unlimited' || integer(value.minutes, 1, 1440)) || !integer(value.resources, 1, 16)
    || typeof value.continuous !== 'boolean' || typeof value.injuries !== 'boolean' || !boolean(value.lightweight) || !boolean(value.recordBook)
    || !oneOf(value.pace, 'realistic', 'balanced', 'arcade') || !oneOf(value.difficulty, 'easy', 'normal', 'hard')
    || !oneOf(value.simulationDetail, 'fast', 'full', undefined) || !integer(value.seasonGames, 0, 100)
    || !oneOf(value.performance, 'streaks-v1', 'historic-v2', undefined)
    || !oneOf(value.ratingBalance, 'classic', 'calibrated-v1', 'impact-v2', 'role-v3', 'role-v4', 'role-v5', undefined)
    || !oneOf(value.attributeModel, 'legacy', 'season-v1', 'season-v2', CARD_HISTORICAL_ATTRIBUTES, CURRENT_HISTORICAL_ATTRIBUTES, undefined)
    || value.comparison !== undefined && !validScenario(value.comparison)
    || !Array.isArray(value.milestones) || value.milestones.length < 1 || value.milestones.length > 10) return false;
  const ids = new Set<number>();
  for (const goal of value.milestones) {
    if (!object(goal) || !integer(goal.id, 1, 1_000_000) || ids.has(Number(goal.id))
      || !Array.isArray(goal.groups) || goal.groups.length > 10
      || !goal.groups.every(group => Array.isArray(group) && group.length <= 20 && group.every(object))
      || goal.opponent !== undefined && (!object(goal.opponent) || !boolean(goal.opponent.away) || !boolean(goal.opponent.topFiveDefense) || !boolean(goal.opponent.homeCourtAdvantage)
        || goal.opponent.player !== undefined && !text(goal.opponent.player, 120))
      || checkMilestone(goal as unknown as HuntConfig['milestones'][number], Number(value.seasonGames)).error) return false;
    ids.add(Number(goal.id));
  }
  return true;
}

export function encodeHuntChallenge(config: HuntConfig) {
  if (!validHunt(config)) throw new Error('Choose a player and complete the hunt settings first.');
  const bytes = new TextEncoder().encode(JSON.stringify(config));
  const code = prefix + btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
  if (code.length > maxLength) throw new Error('This hunt is too large for a share code.');
  return code;
}

export function decodeHuntChallenge(input: string): HuntConfig {
  const code = input.trim();
  try {
    if (!code.startsWith(prefix) || code.length > maxLength) throw new Error();
    const data = Uint8Array.from(atob(code.slice(prefix.length)), char => char.charCodeAt(0));
    const config: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
    if (validHunt(config)) return config;
  } catch { /* All malformed codes use the same message. */ }
  throw new Error('Enter a valid Milestone Hunt challenge code.');
}
