import { cleanNights } from '../relics/nightPasses';
import { spendCoins, type RelicState } from '../relics/relics';

/*
 * Arena nights: dress your building up for a home game you watch. 100 coins for one game, or 800 for every home game of
 * that team's season. Only the picture changes: attendance, tickets, noise and results stay as they were.
 */
export const NIGHT_PRICE = 100, NIGHT_SEASON_PRICE = 800;
export type NightCostume = 'none' | 'astronaut' | 'wizard' | 'cowboy' | 'hero';
export const NIGHT_COSTUMES: { id: NightCostume; name: string }[] = [
  { id: 'none', name: 'No costume' }, { id: 'astronaut', name: 'Astronaut' }, { id: 'wizard', name: 'Wizard' }, { id: 'cowboy', name: 'Cowboy' }, { id: 'hero', name: 'Superhero' },
];
export interface NightLook { lights: boolean; crowd: boolean; costume: NightCostume }
/** Which home game this is, and which season it belongs to. */
export interface NightKeys { game: string; season: string }
export const nightKeys = (seed: string | number | undefined, teamId: string, season: string, game: string | number): NightKeys => ({ season: `${seed ?? ''}|${teamId}|${season}`, game: `${seed ?? ''}|${teamId}|${season}|${game}` });

const KEY = 'cv-arena-night', KEEP = 20;
export const NIGHT_EVENT = 'cv-arena-night-changed';
const DEFAULT: NightLook = { lights: true, crowd: true, costume: 'astronaut' };
/** The look you last picked and the single games you paid for (this device). */
export function readNight(): { look: NightLook; games: string[] } {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { look?: Partial<NightLook>; games?: unknown } | null;
    return { look: { lights: x?.look?.lights !== false, crowd: x?.look?.crowd !== false, costume: NIGHT_COSTUMES.find(c => c.id === x?.look?.costume)?.id ?? DEFAULT.costume },
      games: Array.isArray(x?.games) ? x.games.filter((g): g is string => typeof g === 'string').slice(0, KEEP) : [] };
  } catch { return { look: DEFAULT, games: [] }; }
}
function writeNight(patch: Partial<ReturnType<typeof readNight>>): void {
  try { localStorage.setItem(KEY, JSON.stringify({ ...readNight(), ...patch })); window.dispatchEvent(new Event(NIGHT_EVENT)); } catch { /* storage blocked */ }
}
export const pickNight = (look: NightLook) => writeNight({ look });
export const rememberNight = (game: string) => writeNight({ games: [game, ...readNight().games.filter(g => g !== game)].slice(0, KEEP) });

export const seasonPaid = (s: Pick<RelicState, 'nights'>, keys: NightKeys) => (s.nights ?? []).includes(keys.season);
export const nightPaid = (s: Pick<RelicState, 'nights'>, keys: NightKeys, games = readNight().games) => seasonPaid(s, keys) || games.includes(keys.game);
export const buyNight = (s: RelicState, team: string) => spendCoins(s, NIGHT_PRICE, `Arena night: ${team}`);
/** The season's pass is kept with your coins, so it follows you to your other devices. */
export function buyNightSeason(s: RelicState, keys: NightKeys, team: string): RelicState | null {
  if (seasonPaid(s, keys)) return null;
  const paid = spendCoins(s, NIGHT_SEASON_PRICE, `Arena nights, a season: ${team}`);
  return paid && { ...paid, nights: cleanNights([...(paid.nights ?? []), keys.season]) };
}
