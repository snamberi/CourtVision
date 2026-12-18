import { Gunzip, gzipSync, strFromU8, strToU8 } from 'fflate';
import type { GMLeagueExtras } from '../simulation/gm';
import type { League } from '../simulation/league';
import { buildSnapshot, parseUniverseFile, type UniverseSnapshot } from '../storage/universeIO';

export type ScenarioGoal = 'playoffs' | 'title';
export interface ScenarioChallenge {
  name: string;
  goal: ScenarioGoal;
  seasons: number;
  teamId: string;
  startSeason: string;
  historyCount: number;
}

const PREFIX = 'CVS1.';
const MAX_BYTES = 24 * 1024 * 1024;
const MAX_CODE_LENGTH = 6 * 1024 * 1024;

export const SCENARIO_GOALS: Record<ScenarioGoal, string> = { playoffs: 'Make the playoffs', title: 'Win a championship' };

export function canShareScenario(league: League, teamId: string | null): boolean {
  const phase = league.seasonPhase ?? 'regular_season';
  return !!league.season && !league.scenarioChallenge && !league.rebuildChallenge && !league.universe && !league.owner && !league.online
    && (phase === 'regular_season' || phase === 'preseason')
    && league.teams.some(team => team.teamId === teamId)
    && !league.schedule.some(game => game.played);
}

export function makeScenarioCode(league: League, extras: GMLeagueExtras, teamId: string, form: Pick<ScenarioChallenge, 'name' | 'goal' | 'seasons'>): string {
  if (!canShareScenario(league, teamId) || !validForm(form)) throw new Error('Choose a team, a challenge name, a goal and a season limit in a starting league.');
  const scenarioChallenge: ScenarioChallenge = {
    ...form, name: form.name.trim(), teamId, startSeason: league.season!,
    historyCount: (league.franchiseHistory ?? []).filter(r => !r.imported).length,
  };
  const snapshot = buildSnapshot({ ...league, origin: undefined, filmRoom: undefined, filmGames: undefined, sharedFilm: undefined, scenarioChallenge }, extras);
  const bytes = strToU8(JSON.stringify(snapshot));
  if (bytes.length > MAX_BYTES) throw new Error('This league is too large to share as a scenario code.');
  const compressed = gzipSync(bytes);
  let binary = '';
  for (let offset = 0; offset < compressed.length; offset += 16384) binary += String.fromCharCode(...compressed.subarray(offset, offset + 16384));
  const code = PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  if (code.length > MAX_CODE_LENGTH) throw new Error('This league is too large to share as a scenario code.');
  return code;
}

function validForm(form: Pick<ScenarioChallenge, 'name' | 'goal' | 'seasons'>): boolean {
  return typeof form.name === 'string' && form.name.trim().length > 0 && form.name.length <= 70
    && (form.goal === 'playoffs' || form.goal === 'title')
    && Number.isInteger(form.seasons) && form.seasons >= 1 && form.seasons <= 5;
}

export function readScenarioCode(input: string): UniverseSnapshot & { league: League & { scenarioChallenge: ScenarioChallenge }; controlledTeamId: string } {
  const code = input.trim();
  if (!code.startsWith(PREFIX) || code.length > MAX_CODE_LENGTH) throw new Error('Enter a valid CourtVision scenario code.');
  const payload = code.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(payload)) throw new Error('The scenario code looks incomplete.');
  try {
    const bytes = Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
    const chunks: Uint8Array[] = [];
    let size = 0;
    const unzip = new Gunzip(chunk => {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error('Scenario is too large.');
      chunks.push(chunk);
    });
    for (let offset = 0; offset < bytes.length; offset += 4096) unzip.push(bytes.subarray(offset, offset + 4096), offset + 4096 >= bytes.length);
    const data = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
    const snapshot = parseUniverseFile(strFromU8(data));
    const { league } = snapshot;
    const challenge = league.scenarioChallenge;
    const historyCount = (league.franchiseHistory ?? []).filter(r => !r.imported).length;
    if (!challenge || !validForm(challenge) || !canShareScenario({ ...league, scenarioChallenge: undefined }, challenge.teamId)
        || challenge.startSeason !== league.season || challenge.historyCount !== historyCount) throw new Error('Invalid scenario.');
    return { ...snapshot, league: { ...league, origin: undefined, scenarioChallenge: challenge }, controlledTeamId: challenge.teamId };
  } catch {
    throw new Error('Could not open this scenario code. Ask the sender for the full code.');
  }
}

export function scenarioProgress(league: League) {
  const challenge = league.scenarioChallenge;
  if (!challenge) return null;
  const history = (league.franchiseHistory ?? []).filter(r => !r.imported).slice(challenge.historyCount, challenge.historyCount + challenge.seasons);
  const succeeded = history.some(record => {
    if (record.championTeamId === challenge.teamId) return true;
    if (challenge.goal === 'title') return false;
    const finish = record.teamSeasons?.find(team => team.teamId === challenge.teamId)?.playoffFinish;
    return !!finish && finish !== 'Missed Playoffs' && finish !== 'Play-In';
  });
  return { challenge, completed: history.length, status: succeeded ? 'won' : history.length >= challenge.seasons ? 'lost' : 'active' } as const;
}
