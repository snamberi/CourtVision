import { WORLD_LEAGUES } from '../simulation/worldLeagues';
import type { Offense } from './types';

/*
 * The sixteen programs, straight from the College Conference (simulation/worldLeagues.ts): names, colors and rules live
 * there. Added here: where each school is, how strong its program starts and how it likes to play.
 */
export const LEAGUE = WORLD_LEAGUES.college;
interface More { short: string; state: string; at: [number, number]; prestige: number; style: Offense }
const MORE: Record<string, More> = {
  DUKE: { short: 'Duke', state: 'NC', at: [36, -79], prestige: 92, style: 'space' }, UNC: { short: 'North Carolina', state: 'NC', at: [36, -79], prestige: 87, style: 'space' },
  UK: { short: 'Kentucky', state: 'KY', at: [38, -84.5], prestige: 90, style: 'balanced' }, KU: { short: 'Kansas', state: 'KS', at: [39, -95], prestige: 88, style: 'inside' },
  UCLA: { short: 'UCLA', state: 'CA', at: [34, -118.4], prestige: 78, style: 'motion' }, GONZ: { short: 'Gonzaga', state: 'WA', at: [47.7, -117.4], prestige: 74, style: 'pick' },
  MSU: { short: 'Michigan State', state: 'MI', at: [42.7, -84.5], prestige: 71, style: 'inside' }, NOVA: { short: 'Villanova', state: 'PA', at: [40, -75.3], prestige: 62, style: 'space' },
  ARIZ: { short: 'Arizona', state: 'AZ', at: [32.2, -111], prestige: 76, style: 'pick' }, CONN: { short: 'UConn', state: 'CT', at: [41.8, -72.2], prestige: 82, style: 'motion' },
  HOU: { short: 'Houston', state: 'TX', at: [29.7, -95.3], prestige: 67, style: 'balanced' }, PUR: { short: 'Purdue', state: 'IN', at: [40.4, -86.9], prestige: 56, style: 'inside' },
  BAY: { short: 'Baylor', state: 'TX', at: [31.5, -97.1], prestige: 59, style: 'space' }, IND: { short: 'Indiana', state: 'IN', at: [39.2, -86.5], prestige: 50, style: 'motion' },
  SYR: { short: 'Syracuse', state: 'NY', at: [43, -76.1], prestige: 44, style: 'balanced' }, LOU: { short: 'Louisville', state: 'KY', at: [38.2, -85.8], prestige: 40, style: 'pick' },
};
export interface School extends More { id: number; abbr: string; name: string; primary: string; secondary: string; teamId: string }
export const SCHOOLS: School[] = LEAGUE.clubs.map((c, id) => ({ ...MORE[c.abbr], id, abbr: c.abbr, name: c.name, primary: c.primary, secondary: c.secondary, teamId: `W-${c.abbr}` }));
export const school = (id: number): School => SCHOOLS[id] ?? SCHOOLS[0];

/** One to five stars for a program. */
export const programStars = (prestige: number) => (prestige >= 84 ? 5 : prestige >= 69 ? 4 : prestige >= 54 ? 3 : prestige >= 38 ? 2 : 1);

/** Where recruits come from: the states of the towns in simulation/hometown.ts. */
const STATES: Record<string, [string, number, number]> = {
  Georgia: ['GA', 33, -84], Alabama: ['AL', 33.5, -87], Massachusetts: ['MA', 42.3, -71], Connecticut: ['CT', 41.7, -72.7], Maine: ['ME', 43.7, -70.3], 'New York': ['NY', 40.8, -74], 'New Jersey': ['NJ', 40.2, -74.6],
  'North Carolina': ['NC', 35.6, -79.5], 'South Carolina': ['SC', 34, -81], Illinois: ['IL', 41.5, -88.3], Ohio: ['OH', 40.5, -82.5], Texas: ['TX', 31, -96.8], Colorado: ['CO', 39.4, -104.9], Michigan: ['MI', 42.6, -83.4],
  California: ['CA', 35.5, -119.5], Indiana: ['IN', 40, -86], Kentucky: ['KY', 38.2, -85.7], Tennessee: ['TN', 35.2, -90], Arkansas: ['AR', 34.7, -92.3], Mississippi: ['MS', 32.3, -90.2], Florida: ['FL', 27.5, -81.3],
  Wisconsin: ['WI', 43, -88.6], Minnesota: ['MN', 44.6, -93], Louisiana: ['LA', 30.2, -90.6], Oklahoma: ['OK', 35.8, -96.8], Pennsylvania: ['PA', 40.2, -76.8], Arizona: ['AZ', 33, -111.6], Oregon: ['OR', 45.5, -122.6],
  Utah: ['UT', 40.7, -111.9], 'D.C.': ['DC', 38.9, -77], Maryland: ['MD', 39.3, -76.6], Virginia: ['VA', 37.5, -77.4], Washington: ['WA', 47.6, -122.3], Missouri: ['MO', 38.8, -92.4], Nevada: ['NV', 36.2, -115.1],
  Nebraska: ['NE', 41.3, -96], Hawaii: ['HI', 21.3, -157.9],
};
/** "Detroit, Michigan" as "Detroit, MI"; a country stays as it is. */
export function shortPlace(place: string): string {
  const at = place.lastIndexOf(', '), abbr = at > 0 ? STATES[place.slice(at + 2)]?.[0] : undefined;
  return abbr ? `${place.slice(0, at)}, ${abbr}` : place;
}
/** Miles from a home town to a campus (far for anyone from abroad). */
export function milesFrom(place: string, s: School): number {
  const at = STATES[place.slice(place.lastIndexOf(', ') + 2)];
  if (!at) return place === 'Canada' ? 900 : 4000;
  const rad = Math.PI / 180, [, lat, lon] = at, [lat2, lon2] = s.at;
  const a = Math.sin((lat2 - lat) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon) * rad / 2) ** 2;
  return Math.round(3959 * 2 * Math.asin(Math.sqrt(a)));
}
