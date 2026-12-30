import type { PlayerSeason } from './types';
import type { LeagueTeam } from './league';

/*
 * Where a player is from, and the team closest to home. Nothing is saved: a made-up player's town comes from his name,
 * a real one's from the short list below (only towns that are on record; everyone else has none, and no pull).
 */
export interface Home { place: string; /** The team closest to home, when there is one. */ teamId?: string }

const TOWNS: [place: string, teamId: string | null, weight?: number][] = [
  ['Atlanta, Georgia', 'ATL', 3], ['Savannah, Georgia', 'ATL'], ['Birmingham, Alabama', 'ATL'], ['Boston, Massachusetts', 'BOS', 2], ['Hartford, Connecticut', 'BOS'], ['Portland, Maine', 'BOS'],
  ['Brooklyn, New York', 'BRK', 3], ['Newark, New Jersey', 'BRK', 2], ['Charlotte, North Carolina', 'CHO', 2], ['Raleigh, North Carolina', 'CHO', 2], ['Columbia, South Carolina', 'CHO'],
  ['Chicago, Illinois', 'CHI', 4], ['Peoria, Illinois', 'CHI'], ['Cleveland, Ohio', 'CLE', 2], ['Akron, Ohio', 'CLE'], ['Columbus, Ohio', 'CLE'], ['Dallas, Texas', 'DAL', 3], ['Fort Worth, Texas', 'DAL'],
  ['Denver, Colorado', 'DEN'], ['Colorado Springs, Colorado', 'DEN'], ['Detroit, Michigan', 'DET', 3], ['Flint, Michigan', 'DET', 2], ['Oakland, California', 'GSW', 3], ['San Francisco, California', 'GSW'],
  ['Houston, Texas', 'HOU', 4], ['Beaumont, Texas', 'HOU'], ['Indianapolis, Indiana', 'IND', 3], ['Fort Wayne, Indiana', 'IND'], ['Louisville, Kentucky', 'IND'], ['Compton, California', 'LAC', 2], ['Long Beach, California', 'LAC', 2],
  ['Los Angeles, California', 'LAL', 3], ['Inglewood, California', 'LAL', 2], ['Memphis, Tennessee', 'MEM', 3], ['Little Rock, Arkansas', 'MEM'], ['Jackson, Mississippi', 'MEM'], ['Miami, Florida', 'MIA', 3], ['Fort Lauderdale, Florida', 'MIA'],
  ['Milwaukee, Wisconsin', 'MIL', 2], ['Madison, Wisconsin', 'MIL'], ['Minneapolis, Minnesota', 'MIN', 2], ['Rochester, Minnesota', 'MIN'], ['New Orleans, Louisiana', 'NOP', 2], ['Baton Rouge, Louisiana', 'NOP', 2],
  ['New York, New York', 'NYK', 3], ['The Bronx, New York', 'NYK', 2], ['Oklahoma City, Oklahoma', 'OKC'], ['Tulsa, Oklahoma', 'OKC'], ['Orlando, Florida', 'ORL', 2], ['Tampa, Florida', 'ORL'], ['Philadelphia, Pennsylvania', 'PHI', 3], ['Camden, New Jersey', 'PHI'],
  ['Phoenix, Arizona', 'PHO', 2], ['Tucson, Arizona', 'PHO'], ['Portland, Oregon', 'POR', 2], ['Sacramento, California', 'SAC', 2], ['Stockton, California', 'SAC'], ['San Antonio, Texas', 'SAS', 2], ['Austin, Texas', 'SAS'],
  ['Salt Lake City, Utah', 'UTA'], ['Washington, D.C.', 'WAS', 3], ['Baltimore, Maryland', 'WAS', 3], ['Richmond, Virginia', 'WAS'],
  ['Seattle, Washington', null, 2], ['St. Louis, Missouri', null, 2], ['Kansas City, Missouri', null], ['Pittsburgh, Pennsylvania', null], ['Las Vegas, Nevada', null], ['Omaha, Nebraska', null], ['Honolulu, Hawaii', null], ['Cincinnati, Ohio', null, 2],
];
const DRAW = TOWNS.flatMap(t => Array.from({ length: t[2] ?? 1 }, () => t));

const REAL: Record<string, [string, string | null]> = Object.fromEntries(([
  ['Akron, Ohio', 'CLE', 'LeBron James'], ['Charlotte, North Carolina', 'CHO', 'Stephen Curry|Seth Curry'], ['Chicago, Illinois', 'CHI', 'Derrick Rose|Anthony Davis|Dwyane Wade|Isiah Thomas|Patrick Beverley|Tim Hardaway|Mark Aguirre'],
  ['Prince George\'s County, Maryland', 'WAS', 'Kevin Durant'], ['Baltimore, Maryland', 'WAS', 'Carmelo Anthony|Rudy Gay'], ['Los Angeles, California', 'LAL', 'James Harden|Jrue Holiday|Russell Westbrook|Paul Pierce'], ['Compton, California', 'LAL', 'DeMar DeRozan'],
  ['Moreno Valley, California', 'LAC', 'Kawhi Leonard'], ['Palmdale, California', 'LAC', 'Paul George'], ['Chino Hills, California', 'LAL', 'LaMelo Ball|Lonzo Ball'], ['Riverside, California', 'LAL', 'Reggie Miller'], ['Oakland, California', 'GSW', 'Damian Lillard|Gary Payton|Bill Russell|Jason Kidd'],
  ['San Jose, California', 'GSW', 'Aaron Gordon'], ['Tomball, Texas', 'HOU', 'Jimmy Butler'], ['Houston, Texas', 'HOU', 'Clyde Drexler|De\'Aaron Fox'], ['Dallas, Texas', 'DAL', 'Tyrese Maxey|Julius Randle|Marcus Smart|Myles Turner|Chris Bosh'], ['Arlington, Texas', 'DAL', 'Cade Cunningham'],
  ['Austin, Texas', 'SAS', 'Jarrett Allen'], ['San Antonio, Texas', 'SAS', 'Shaquille O\'Neal'], ['Winston-Salem, North Carolina', 'CHO', 'Chris Paul'], ['Wilmington, North Carolina', 'CHO', 'Michael Jordan'], ['Kinston, North Carolina', 'CHO', 'Brandon Ingram|Jerry Stackhouse'], ['Raleigh, North Carolina', 'CHO', 'John Wall'],
  ['Spartanburg, South Carolina', 'CHO', 'Zion Williamson'], ['Dalzell, South Carolina', 'CHO', 'Ja Morant|Ray Allen'], ['Charleston, South Carolina', 'CHO', 'Khris Middleton'], ['Mauldin, South Carolina', 'CHO', 'Kevin Garnett'], ['Atlanta, Georgia', 'ATL', 'Anthony Edwards|Dwight Howard|Malcolm Brogdon'], ['Marietta, Georgia', 'ATL', 'Jaylen Brown'],
  ['Leeds, Alabama', 'ATL', 'Charles Barkley'], ['Richmond, Indiana', 'IND', 'Desmond Bane'], ['French Lick, Indiana', 'IND', 'Larry Bird'], ['Milwaukee, Wisconsin', 'MIL', 'Tyler Herro|Jordan Poole'], ['Minneapolis, Minnesota', 'MIN', 'Chet Holmgren'], ['Saint Paul, Minnesota', 'MIN', 'Jalen Suggs'], ['Apple Valley, Minnesota', 'MIN', 'Tyus Jones|Tre Jones'],
  ['Toronto, Ontario', 'TOR', 'Andrew Wiggins|Cory Joseph'], ['Hamilton, Ontario', 'TOR', 'Shai Gilgeous-Alexander'], ['Kitchener, Ontario', 'TOR', 'Jamal Murray'], ['Mississauga, Ontario', 'TOR', 'RJ Barrett|Dillon Brooks'], ['Brampton, Ontario', 'TOR', 'Tristan Thompson'],
  ['Norman, Oklahoma', 'OKC', 'Trae Young'], ['Oklahoma City, Oklahoma', 'OKC', 'Blake Griffin'], ['Saginaw, Michigan', 'DET', 'Draymond Green'], ['Flint, Michigan', 'DET', 'Kyle Kuzma|Miles Bridges'], ['Lansing, Michigan', 'DET', 'Magic Johnson'], ['Detroit, Michigan', 'DET', 'George Gervin|Chris Webber|Jalen Rose|Dave Bing'],
  ['Philadelphia, Pennsylvania', 'PHI', 'Wilt Chamberlain|Kyle Lowry|Rasheed Wallace|Earl Monroe'], ['Lower Merion, Pennsylvania', 'PHI', 'Kobe Bryant'], ['New York, New York', 'NYK', 'Kareem Abdul-Jabbar|Kemba Walker'], ['Brooklyn, New York', 'BRK', 'Bernard King|Chris Mullin|Stephon Marbury|Lenny Wilkens'], ['West Orange, New Jersey', 'BRK', 'Kyrie Irving'],
  ['Denver, Colorado', 'DEN', 'Chauncey Billups'], ['Parker, Colorado', 'DEN', 'Derrick White'], ['Lake Oswego, Oregon', 'POR', 'Kevin Love'], ['West Linn, Oregon', 'POR', 'Payton Pritchard'], ['Daytona Beach, Florida', 'ORL', 'Vince Carter'], ['Auburndale, Florida', 'ORL', 'Tracy McGrady'], ['West Palm Beach, Florida', 'MIA', 'Scottie Barnes'],
  ['Seattle, Washington', null, 'Dejounte Murray|Paolo Banchero|Jamal Crawford|Brandon Roy|Isaiah Thomas'], ['St. Louis, Missouri', null, 'Jayson Tatum|Bradley Beal|David Lee'], ['Newport, Maine', 'BOS', 'Cooper Flagg'],
] as [string, string | null, string][]).flatMap(([place, team, names]) => names.split('|').map(n => [n, [place, team]])));

export const hashOf = (key: string): number => { let h = 2166136261; for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; };

/** A made-up league has its own cities: the same towns, by its own teams. */
const CITIES = ['ATL', 'BOS', 'BRK', 'CHI', 'CHO', 'CLE', 'DAL', 'DEN', 'DET', 'GSW', 'HOU', 'IND', 'LAC', 'LAL', 'MEM', 'MIA', 'MIL', 'MIN', 'NOP', 'NYK', 'OKC', 'ORL', 'PHI', 'PHO', 'POR', 'SAC', 'SAS', 'TOR', 'UTA', 'WAS'];
const madeUp = (teams: LeagueTeam[] | undefined) => !!teams?.length && teams.every(t => /^GEN\d+$/.test(t.teamId));

export function homeOf(p: PlayerSeason, teams?: LeagueTeam[]): Home | null {
  const abroad = p.nationality && p.nationality !== 'USA' ? p.nationality : null;
  if (p.real || p.importedFrom) {
    const known = REAL[p.playerId.replace(/\s*\(?'?\d{2,4}\)?$/, '')];
    return known ? { place: known[0], ...(known[1] ? { teamId: known[1] } : {}) } : abroad ? { place: abroad, ...(abroad === 'Canada' ? { teamId: 'TOR' } : {}) } : null;
  }
  if (abroad) return { place: abroad, ...(abroad === 'Canada' ? { teamId: 'TOR' } : {}) };
  if (p.source !== 'generated') return null;
  const [place, teamId] = DRAW[hashOf(`${p.playerId}|home`) % DRAW.length];
  if (teamId && madeUp(teams)) { const team = teams!.find(t => t.teamId === `GEN${String(CITIES.indexOf(teamId)).padStart(2, '0')}`); return team ? { place: team.name.split(' ').slice(0, -1).join(' ') || team.name, teamId: team.teamId } : null; }
  return { place, ...(teamId ? { teamId } : {}) };
}
export const isHome = (p: PlayerSeason, teamId: string, teams?: LeagueTeam[]) => homeOf(p, teams)?.teamId === teamId;

/** How much less (as a share) he asks to play at home: up to a tenth at the normal setting, more for a loyal player. */
export const homePull = (p: PlayerSeason, teamId: string, loyalty: number, setting = 50, teams?: LeagueTeam[]) => setting > 0 && isHome(p, teamId, teams) ? setting / 50 * (0.05 + loyalty / 2000) : 0;
