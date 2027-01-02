import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseNbaHistory } from '../history/nbaHistoryData';
import { buildHistoricalLeague } from '../history/historicalLeague';
import { applyTimeMachine } from '../history/timeMachine';
import { allCoaches, benchOf, coachCareer, coachesBetweenJobs, coachRecord, coachTraits, headCoachOf, realCoachIdentity } from '../history/realCoaches';
import { initializeCoaching, staffMembers } from '../simulation/staffManagement';
import { midseasonCarousel, offseasonCarousel } from '../simulation/coachingCarousel';
import { autoPlayOneSeason } from '../simulation/autoPlay';
import { DEFAULT_AWARD_SETTINGS } from '../components/LeagueSettingsPage';
import { shortSeason } from './helpers/shortSeason';

const h = parseNbaHistory(readFileSync('public/data/nba-history.v2.bin'));
const NBA = new Set(['NBA', 'BAA']);
const headOf = (l: { teams: { teamId: string; coachIdentity?: { coachId: string } }[] }, id: string) => l.teams.find(t => t.teamId === id)?.coachIdentity?.coachId;

describe('the real head coaches', () => {
  it('has a head coach for every team of every season, and their wins add up to the team’s own', () => {
    let seasons = 0;
    for (const t of h.teams) {
      if (!NBA.has(t.league)) continue;
      expect(headCoachOf(t.abbr, t.season), `${t.abbr} ${t.season}`).toBeTruthy();
      if (t.w == null) continue;
      const bench = benchOf(t.abbr, t.season);
      expect([bench.reduce((n, b) => n + b.w, 0), bench.reduce((n, b) => n + b.l, 0)], `${t.abbr} ${t.season}`).toEqual([t.w, t.l]);
      seasons++;
    }
    expect(seasons).toBe(1723);
  });

  it('agrees with every Coach of the Year and every champion on record', () => {
    for (const c of h.coachOfYear) { expect(headCoachOf(c.team, c.season), `${c.season}`).toBe(c.coach === 'John Lucas' ? 'John Lucas II' : c.coach); expect(benchOf(c.team, c.season).some(b => b.coy)).toBe(true); }
    for (const c of h.champions) expect(benchOf(c.champion, c.season).at(-1)!.title, `${c.season}`).toBe(true);
    expect(coachRecord('Phil Jackson').titles).toBe(11);
    expect(coachRecord('Red Auerbach').titles).toBe(9);
    expect(coachRecord('Gregg Popovich')).toMatchObject({ w: 1390, titles: 5, coy: 3 });
  });

  it('settles a season with two coaches by games, then by who finished it', () => {
    expect(headCoachOf('GSW', 2016)).toBe('Steve Kerr');
    expect(headCoachOf('CLE', 2016)).toBe('Tyronn Lue'); // 41 games each
    expect(headCoachOf('LAL', 1982)).toBe('Pat Riley');
    expect(headCoachOf('HOU', 2016)).toBe('J.B. Bickerstaff');
    expect(headCoachOf('SEA', 1996)).toBe('George Karl');
    expect(headCoachOf('OKC', 1996)).toBe('George Karl');
    expect(headCoachOf('GSW', 2027)).toBe('Steve Kerr');
    expect(headCoachOf('CHO', 2004)).toBeNull();
  });

  it('knows a coach’s record before a season, and never his future', () => {
    expect(coachRecord('Steve Kerr', 2016)).toEqual({ w: 67, l: 15, titles: 1, coy: 0 });
    const kerr = realCoachIdentity('Steve Kerr', 2016, 'GSW');
    expect(kerr).toMatchObject({ coachId: 'Steve Kerr', age: 50, careerWins: 67, careerLosses: 15, championships: 1, hiredSeason: '2014', real: true });
    expect(coachCareer('Pat Riley').map(j => j.franchise)).toEqual(['LAL', 'NYK', 'MIA', 'MIA']);
  });

  it('rates coaches around the same middle as made-up ones, with the great ones on top', () => {
    const avg = (n: string) => Object.values(coachTraits(n)).reduce((a, b) => a + b, 0) / 6;
    const all = allCoaches().map(avg);
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    expect(mean).toBeGreaterThan(50); expect(mean).toBeLessThan(58);
    expect(Math.min(...all)).toBeGreaterThan(40); expect(Math.max(...all)).toBeLessThan(86);
    for (const n of ['Phil Jackson', 'Gregg Popovich', 'Red Auerbach', 'Steve Kerr', 'Pat Riley']) expect(avg(n), n).toBeGreaterThan(68);
    expect(coachTraits("Mike D'Antoni").offense).toBeGreaterThan(coachTraits("Mike D'Antoni").defense);
  });

  it('puts them on the bench of every league that starts from real history', { tags: 'long' }, () => {
    for (const start of [1946, 1961, 1985, 2015, 2025]) {
      const { league, summary } = buildHistoricalLeague(h, start, { realDevelopment: true, difficulty: 'normal', forceRosters: true });
      for (const t of league.teams) expect(t.coachIdentity?.coachId, `${t.teamId} ${start}`).toBe(headCoachOf(t.teamId, start + 1));
      expect(summary.notes.some(n => n.startsWith('Head coaches are real'))).toBe(true);
    }
  });

  it('adds next to nothing to a save', () => {
    const { league } = buildHistoricalLeague(h, 2015, { realDevelopment: true, difficulty: 'normal' });
    const letters = league.teams.reduce((n, t) => n + JSON.stringify(t.coachIdentity).length, 0) / league.teams.length;
    expect(letters).toBeLessThan(420); // a made-up coach takes about 330
  });

  it('offers real coaches between jobs on the market, and none who is on a bench', () => {
    const l = initializeCoaching(buildHistoricalLeague(h, 2015, { realDevelopment: true, difficulty: 'normal' }).league, 'GSW');
    const heads = new Set(l.teams.map(t => t.coachIdentity!.coachId));
    const real = l.staffMarket!.filter(c => c.real).map(c => c.coachId);
    expect(real).toContain('Tom Thibodeau'); // let go by Chicago that summer
    expect(real).toContain('Mike D\'Antoni');
    expect(real.some(n => heads.has(n))).toBe(false);
    expect(new Set(l.staffMarket!.map(c => c.coachId)).size).toBe(l.staffMarket!.length);
    expect(coachesBetweenJobs(2016, heads)).toHaveLength(10);
  });

  it('historical rosters: every summer the AI teams get the coach they really had, yours stays', () => {
    const start = initializeCoaching(buildHistoricalLeague(h, 2013, { realDevelopment: true, difficulty: 'normal', forceRosters: true }).league, 'LAL');
    expect(headOf(start, 'GSW')).toBe('Mark Jackson');
    const moved = offseasonCarousel({ ...start, season: '2014' }, '2013', 'LAL', new Map(start.teams.map(t => [t.teamId, t.coachIdentity?.coachId])));
    for (const t of moved.teams) if (t.teamId !== 'LAL') expect(t.coachIdentity?.coachId, t.teamId).toBe(headCoachOf(t.teamId, 2015));
    expect(headOf(moved, 'LAL')).toBe("Mike D'Antoni"); // your team: your decision, whatever Los Angeles really did
    expect(headOf(moved, 'GSW')).toBe('Steve Kerr');
    expect(moved.staffMarket!.some(c => c.coachId === 'Mark Jackson')).toBe(true);
    const everyone = moved.teams.flatMap(t => staffMembers(t).map(s => s.coach.coachId)).concat(moved.staffMarket!.map(c => c.coachId));
    expect(new Set(everyone).size).toBe(everyone.length); // nobody is in two places
    expect(moved.coachingCarousel!.events.find(e => e.teamId === 'GSW')?.detail).toMatch(/Mark Jackson/);
    // Jason Kidd moved from Brooklyn to Milwaukee that summer and takes this league's record with him.
    const kidd = { ...start, season: '2014', teams: start.teams.map(t => (t.coachIdentity?.coachId === 'Jason Kidd' ? { ...t, coachIdentity: { ...t.coachIdentity, careerWins: 44 } } : t)) };
    expect(offseasonCarousel(kidd, '2013', 'LAL').teams.find(t => t.teamId === 'MIL')!.coachIdentity).toMatchObject({ coachId: 'Jason Kidd', careerWins: 44 });
    expect(midseasonCarousel(start, 'LAL', 1)).toBe(start);
  });

  it('a travelling team brings its own coach', () => {
    const { league, extras } = buildHistoricalLeague(h, 1992, { realDevelopment: true, difficulty: 'normal' });
    const lakers = applyTimeMachine(h, league, extras, 'LAL@1987', 'LAL').league;
    expect(headOf(lakers, 'NYK')).toBe('Pat Riley');
    expect(headOf(lakers, 'LAL')).toBe('Pat Riley (1987)');
    expect(headOf(applyTimeMachine(h, league, extras, 'GSW@2016', 'GSW').league, 'GSW')).toBe('Steve Kerr');
  });

  it('keeps the real benches through played seasons, and lets other leagues go their own way', { tags: 'long' }, () => {
    const play = (forceRosters: boolean, years: number) => {
      const built = buildHistoricalLeague(h, 1963, // nine teams: two whole years pass in seconds
        { realDevelopment: true, difficulty: 'normal', forceRosters });
      let l = shortSeason(initializeCoaching(built.league, 'DET')), x = built.extras;
      for (let i = 0; i < years; i++) { const r = autoPlayOneSeason(l, x, 'DET', DEFAULT_AWARD_SETTINGS, 50 + i); l = r.league; x = r.extras; }
      return l;
    };
    const real = play(true, 2);
    expect(real.season).toBe('1965');
    for (const t of real.teams) if (t.teamId !== 'DET') expect(t.coachIdentity?.coachId, t.teamId).toBe(headCoachOf(t.teamId, 1966));
    const own = play(false, 1);
    expect(own.teams.every(t => t.coachIdentity || t.teamId === 'DET')).toBe(true);
  });
});
