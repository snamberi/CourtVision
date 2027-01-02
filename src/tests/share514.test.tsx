// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { generateFullLeague } from '../simulation/leagueGenerator';
import type { GMLeagueExtras } from '../simulation/gm';
import { calculateOverall, displayOverall } from '../simulation/engine/overall';
import { addSharedPlayer, canUseClass, openLeague, readShare, shareClass, shareLeague, sharePlayer, takeSharedClass } from '../share/shareCode';
import { SharedEntry, SharePage } from '../components/share/SharePage';
import { simulateRemainingSeason } from '../simulation/league';
import { resolveTeamIdentity } from '../simulation/teamIdentity';

afterEach(cleanup);
const made = generateFullLeague(77, 30, 15, 82, '2026', { priorSeasons: false }), league = made.league, extras = made.extras as GMLeagueExtras;
const star = { ...league.teams[0].seasons.reduce((a, b) => calculateOverall(a) > calculateOverall(b) ? a : b), jerseyNumber: 23, appearance: { skin: 3, hairStyle: 'bald' as const, hatStyle: 'none' as const } };
const god = { ...league, settings: { ...league.settings, sandboxMode: true } };
const edit = (code: string, change: (x: Record<string, never>) => void) => { const x = JSON.parse(strFromU8(gunzipSync(Uint8Array.from(atob(code.slice(5).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))))); change(x); return `CVX1.${btoa(String.fromCharCode(...gzipSync(strToU8(JSON.stringify(x))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`; };

it('sends a player with the same ratings, look and number', () => {
  const code = sharePlayer(star), got = readShare(code);
  console.log('player', code.length);
  expect(code.length).toBeLessThan(1900); // fits in one chat message
  const r = addSharedPlayer(god, extras, got, god.teams[3].teamId), there = r.league.teams[3].seasons.at(-1)!;
  expect(r.name).not.toBe(star.playerId); expect(r.name.startsWith(star.playerId)).toBe(true); // the original still plays here
  expect(Math.abs(calculateOverall(there) - calculateOverall(star))).toBeLessThan(1);
  expect(there.jerseyNumber).toBe(23); expect(there.appearance).toEqual(star.appearance);
  expect(there.attributes.physical.weightLbs).toBe(Math.round(star.attributes.physical.weightLbs));
  expect(r.extras.contracts[r.name].annualSalary).toBeGreaterThan(1_000_000);
  expect(addSharedPlayer(god, extras, got, null).extras.freeAgents.at(-1)!.playerId).toBe(r.name);
});

it('sends a draft class, for god mode leagues only', () => {
  const code = shareClass(extras.draftClass, 'My class'), got = readShare(code);
  console.log('class', extras.draftClass.length, code.length);
  expect(code.length).toBeLessThan(16_000);
  expect(canUseClass(league, extras)).toBe(false); expect(canUseClass(god, extras)).toBe(true); expect(canUseClass(god, { ...extras, draftDayOpen: true })).toBe(false);
  const other = generateFullLeague(5, 8, 13, 30, '2030', { priorSeasons: false }), next = takeSharedClass({ ...other.league, settings: god.settings }, other.extras as GMLeagueExtras, got);
  expect(next.draftClass).toHaveLength(extras.draftClass.length); expect(next.draftClass[0].trueSeason.season).toBe('2031');
  expect(next.draftClass[0].scoutedPotential).toBe(Math.round(extras.draftClass[0].scoutedPotential));
});

it('sends a whole custom league and plays it, off the boards', { tags: 'long' }, () => {
  const custom = { ...league, teams: league.teams.map((t, i) => i ? t : { ...t, name: 'Tbilisi Titans', identity: { ...resolveTeamIdentity(t), abbreviation: 'TBT', primary: '#aa0011' } }) };
  const code = shareLeague(custom, { ...extras, capSettings: { ...extras.capSettings, salaryCap: 200_000_000 } }, 'Titans world'), got = readShare(code);
  console.log('league', code.length);
  expect(code.length).toBeLessThan(90_000);
  const id = custom.teams[0].teamId, open = openLeague(got, id, 9);
  expect(open.league.teams).toHaveLength(30); expect(open.league.teams[0].name).toBe('Tbilisi Titans'); expect(open.league.teams[0].identity?.primary).toBe('#aa0011');
  expect(open.league.schedule).toHaveLength(league.schedule.length); expect(open.extras.capSettings.salaryCap).toBe(200_000_000);
  expect(open.league.teams[0].conferenceId).toBe(custom.teams[0].conferenceId); expect(open.league.frontOffice?.sandboxUsed).toBe(true);
  custom.teams.forEach((t, i) => t.seasons.forEach((p, j) => { const q = open.league.teams[i].seasons[j]; expect(q.playerId).toBe(p.playerId); expect(Math.abs(displayOverall(q) - displayOverall(p))).toBeLessThanOrEqual(1);
    expect(Math.abs(open.extras.contracts[q.playerId].annualSalary - extras.contracts[p.playerId].annualSalary)).toBeLessThan(1000); }));
  const small = generateFullLeague(8, 6, 12, 12, '2028', { priorSeasons: false }), few = openLeague(readShare(shareLeague(small.league, small.extras as GMLeagueExtras, 'Small')), small.league.teams[1].teamId, 3);
  const played = simulateRemainingSeason({ ...few.league, rulesSettings: { ...few.league.rulesSettings!, allStarEnabled: false } });
  expect(played.schedule.every(g => g.played)).toBe(true); expect(played.schedule).toHaveLength(36);
});

it('refuses a broken code and tames an edited one', () => {
  const code = sharePlayer(star);
  for (const bad of ['', 'hello', 'CVX1.', code.slice(0, 200), `${code}!!`]) expect(() => readShare(bad)).toThrow();
  const wild = readShare(edit(code, x => { const p = (x as unknown as { p: Record<string, unknown> }).p; p.i = '<b>Boss</b>'; p.v = 'zz'.repeat((p.v as string).length / 2); p.g = ['nope']; p.s = { hairStyle: 'x', skinHex: 'url(1)' }; p.j = 500; }));
  const p = addSharedPlayer(god, extras, wild, null).extras.freeAgents.at(-1)!;
  expect(p.playerId).toBe('bBoss/b'); expect(p.badges).toEqual([]); expect(p.appearance).toBeUndefined(); expect(p.jerseyNumber).toBeUndefined();
  expect(p.development.potential).toBeLessThanOrEqual(99); expect(p.attributes.physical.weightLbs).toBeLessThanOrEqual(400); expect(p.attributes.offense.threePoint).toBeLessThanOrEqual(99);
});

it('has a page to make and open codes', () => {
  let started = ''; let now = { league, extras };
  const props = { teamId: league.teams[0].teamId, onStart: (_s: unknown, t: string) => { started = t; }, onChange: (l: typeof league, e: typeof extras) => { now = { league: l, extras: e }; } };
  const page = render(<SharePage league={league} extras={extras} {...props} />);
  screen.getAllByText('Make a code').forEach((b, i) => { if (i === 2) fireEvent.change(screen.getByPlaceholderText('Type a name'), { target: { value: star.playerId } }); fireEvent.click(b); screen.getByText('Copy code'); });
  const open = (code: string) => { fireEvent.change(screen.getByPlaceholderText('Paste it here'), { target: { value: code } }); fireEvent.click(screen.getByText('Open')); };
  open('nope'); screen.getByRole('alert');
  open(sharePlayer(star)); screen.getByText(/Turn on god mode/);
  page.rerender(<SharePage league={god} extras={extras} {...props} />);
  fireEvent.click(screen.getByText('Put on my team')); expect(now.league.teams[0].seasons).toHaveLength(16);
  open(shareLeague(league, extras, 'Our league')); fireEvent.click(screen.getByText('Start this league')); expect(started).toBeTruthy();
  cleanup();
  render(<SharedEntry onStart={props.onStart} />); open(sharePlayer(star)); screen.getByText(/Open it in a god mode league/);
});
