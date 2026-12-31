// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CollegeCoach } from '../components/college/CollegeCoach';
import { ScoutingBoard } from '../components/ScoutingBoard';
import { closeSigning, closePortal, decideTalks, nextSeason, openTalks, review } from '../college/offseason';
import { assistantWeek } from '../college/recruiting';
import { finishCup, newRun, playWeeks } from '../college/season';
import { loadRuns, loadStore, saveRun } from '../college/storage';
import { nameOf } from '../college/people';
import type { CollegeRun } from '../college/types';
import { generateFullLeague } from '../simulation/leagueGenerator';
import type { GMLeagueExtras } from '../simulation/gm';
import { ensureUpcomingDraftClass } from '../simulation/draftSeason';
import { createSave, getSave } from '../storage/saves';
import { localProgress } from '../menu/inProgress';
import { modeById } from '../menu/modeCatalog';
import { adsAllowedOnTab } from '../ads/adPolicy';

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
beforeEach(() => localStorage.clear());
afterEach(cleanup);
const coach = (flush?: () => Promise<unknown>) => render(<CollegeCoach onExit={() => {}} flush={flush} />);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const open = (run: CollegeRun) => { cleanup(); localStorage.clear(); saveRun(run); coach(); press('Continue'); };
/** No emoji, no dashes as punctuation, on any page. */
const plain = () => {
  const page = document.body.cloneNode(true) as HTMLElement, text = (page.querySelectorAll('.clg-box').forEach(x => x.remove()), page.textContent ?? '');
  expect(text).not.toMatch(/\p{Extended_Pictographic}/u); expect(text).not.toMatch(/\s[–—-]\s|—/); expect(document.querySelector('.ad-slot, ins.adsbygoogle')).toBeNull();
};

const first = newRun({ seed: 77, me: 11, coach: 'Saba', level: 'pro' });
const cup = (() => { let r = first; while (r.stage === 'season') r = playWeeks(assistantWeek(r), 'week').run; return r; })();
const talks = openTalks(finishCup(cup)), signing = assistantWeek(decideTalks(talks)), portal = closeSigning(signing), draft = closePortal(portal);

describe('College Coach', () => {
  it('starts in three presses: a school, a difficulty, take the job', () => {
    localStorage.setItem('cv-name', 'x');
    coach(); plain();
    const schools = within(screen.getByRole('radiogroup', { name: 'School' })).getAllByRole('radio');
    expect(schools).toHaveLength(16);
    fireEvent.click(schools.find(s => s.textContent!.includes('Duke'))!);
    fireEvent.click(screen.getByRole('radio', { name: /Legend/ }));
    fireEvent.change(screen.getByLabelText('Your coach'), { target: { value: 'Ada Lane' } });
    press(/Take the job/);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Duke');
    expect(loadRuns()[0]).toMatchObject({ coach: 'Ada Lane', level: 'legend', me: 0 });
  });
  it('plays a game, then the rest of the week', () => {
    open(first);
    press('Next game');
    expect(screen.getByLabelText('Last game').textContent).toContain('Game 1 of 30');
    fireEvent.click(screen.getByText('Box score'));
    expect(document.querySelectorAll('.clg-box .box-score').length).toBeGreaterThan(1);
    press(/Finish the week/); plain();
    expect(loadRuns()[0].round).toBe(2);
    expect(screen.getByRole('heading', { level: 1 }).parentElement!.textContent).toContain('week 2 of 15');
    fireEvent.click(screen.getByRole('radio', { name: /Chemistry/ }));
    expect(loadRuns()[0].plan.focus).toBe('chemistry');
  });
  it('recruits: an offer from the board, a look at a player, and the staff for the rest', () => {
    open(first);
    press('Recruiting');
    const rows = within(screen.getByRole('list', { name: 'Recruits' })).getAllByRole('listitem');
    expect(rows.length).toBe(8);
    fireEvent.click(within(rows[0]).getByRole('button', { name: /^Offer:/ }));
    expect(Object.values(loadRuns()[0].pitches).filter(p => p.offer)).toHaveLength(1);
    fireEvent.click(document.querySelector('.clg-recruit-main')!);
    const sheet = screen.getByRole('dialog');
    expect(sheet.textContent).toContain('What he cares about');
    fireEvent.click(within(sheet).getByRole('button', { name: /^Call/ }));
    expect(loadRuns()[0].pts).toBe(3);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    press('Let the staff do it');
    expect(loadRuns()[0].pts).toBe(0);
    press('My offers'); expect(document.querySelectorAll('.clg-recruit').length).toBeGreaterThan(1); plain();
  });
  it('changes the five and the way you play', () => {
    open(first); press('Team');
    const five = () => [...document.querySelectorAll('.clg-five strong')].map(x => x.textContent), before = five();
    fireEvent.click(document.querySelector('.clg-five button')!); fireEvent.click(document.querySelector('.clg-rows button')!);
    expect(five()).not.toEqual(before);
    press('Start the best five'); expect(five()).toEqual(before);
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Defense' })).getByRole('radio', { name: /Zone/ }));
    expect(loadRuns()[0].plan.def).toBe('zone'); plain();
  });
  it('goes from March to the next season', () => {
    open(cup); plain();
    for (let i = 0; i < 6 && !/On to the summer/.test(document.querySelector('.clg-play')!.textContent!); i++) fireEvent.click(document.querySelector('.clg-play .page-main')!);
    press(/On to the summer/); plain();
    press(/See who stays/); plain();
    press(/Start signing day/);
    for (let i = 0; i < 40 && !screen.queryByText('Signing day is over'); i++) fireEvent.click(document.querySelector('.clg-stage .page-main')!);
    plain(); press('Open the transfer portal'); plain();
    press(/On to draft night/); plain();
    press(/See the director/); plain();
    const run = loadRuns()[0];
    expect(run.history).toHaveLength(1);
    if (run.review!.fired) fireEvent.click(screen.getAllByRole('button', { name: 'Take the job' })[0]); else press(/Start 2027-28/);
    expect(loadRuns()[0]).toMatchObject({ stage: 'season', year: 2027, round: 0 });
    press('Hall'); expect(screen.getByLabelText('Banners')).toBeTruthy(); plain();
  });
  it('keeps the record of a coach who retires', () => {
    open(review(draft));
    press('Retire from coaching'); press('Retire');
    expect(loadRuns()).toHaveLength(0);
    expect(loadStore().best[0].coach).toBe('Saba');
  });
  it('takes the job elsewhere when the director is done with you', () => {
    const fired = review({ ...draft, cup: { ...draft.cup!, rounds: [] }, job: { ...draft.job, sec: 1 }, rec: draft.rec.map((x, at): [number, number, number] => (at === draft.me ? [0, 30, -600] : x)) });
    open(fired); plain();
    expect((document.querySelector('.clg-play .page-main') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Take the job' })[0]);
    expect(loadRuns()[0].me).toBe(fired.review!.offers[0]);
    expect(nextSeason(fired)).toBe(fired);
  });
});

describe('from College Coach to a Franchise league', () => {
  it('puts your class on that league’s draft board, once a season', async () => {
    const made = generateFullLeague(77, 30, 13, 82, '2026-27', { priorSeasons: false }), extras = ensureUpcomingDraftClass(made.league, made.extras as GMLeagueExtras), id = await createSave('My league', made.league, extras, made.league.teams[0].teamId);
    const flush = vi.fn(async () => {});
    saveRun(draft); coach(flush); press('Continue');
    press('Send this class to a league');
    fireEvent.click(await screen.findByRole('button', { name: 'Send to My league' }));
    await waitFor(() => expect(screen.getByText(/Sent\. They are on/)).toBeTruthy());
    expect(flush).toHaveBeenCalled();
    const snap = (await getSave(id))!, mine = draft.draft!.filter(d => d.me && d.pick).map(d => nameOf(d.s));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every(n => snap.extras.draftClass.some(d => d.playerId === n))).toBe(true);
    expect(snap.extras.draftClass).toHaveLength(extras.draftClass.length);
    // Opening the league keeps the class it was sent.
    expect(ensureUpcomingDraftClass(snap.league, snap.extras).draftClass).toEqual(snap.extras.draftClass);
    cleanup(); coach(); press('Continue'); press('Send this class to a league');
    fireEvent.click(await screen.findByRole('button', { name: 'Send to My league' }));
    await waitFor(() => expect(screen.getByText('It took a class this season.')).toBeTruthy());
    cleanup();
    render(<ScoutingBoard league={snap.league} extras={snap.extras} controlledTeamId={made.league.teams[0].teamId} myTurn={false} onDraft={() => {}} onChange={() => {}} onSelectPlayer={() => {}} />);
    fireEvent.click(screen.getByRole('tab', { name: 'College Stats' }));
    expect(document.body.textContent).toContain('coached by you');
  }, 60_000);
});

describe('College Coach in the menu', () => {
  it('is on the Play page, with your run to go on with', () => {
    expect(modeById('college')?.group).toBeTruthy();
    expect(localProgress().college).toBeUndefined();
    saveRun(first);
    expect(localProgress().college).toBe('Purdue, 0-0');
    expect(adsAllowedOnTab('college')).toBe(false);
  });
});
