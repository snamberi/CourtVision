// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import type { GMLeagueExtras } from '../simulation/gm';
import type { League } from '../simulation/league';
import { ensureUpcomingDraftClass } from '../simulation/draftSeason';
import { beginNewSeasonRoster } from '../simulation/seasonTransition';
import { displayOverall, displayPotential } from '../simulation/engine/overall';
import { MakePlayer } from '../components/god/MakePlayer';
import { DraftEditor, ProspectTools } from '../components/god/DraftEditor';
import { GodPanel, GodTeamActions } from '../components/GodTools';
import { DraftPage } from '../components/DraftPage';

afterEach(cleanup);
const g = generateFullLeague(21, 6, 13, 20, '2026', { priorSeasons: false });
const league: League = { ...g.league, seasonPhase: 'regular_season', settings: { ...g.league.settings, sandboxMode: true } as League['settings'] };
const extras = ensureUpcomingDraftClass(league, { ...(g.extras as GMLeagueExtras), draftClass: [] });
const now: { league: League; extras: GMLeagueExtras } = { league, extras };
const open = vi.fn(), toast = vi.fn();
/** The page as the app runs it: every change goes into the league. */
function Live({ part, start = { league, extras } }: { part: 'player' | 'prospect' | 'draft'; start?: typeof now }) {
  const [s, set] = useState(start);
  Object.assign(now, s);
  const props = { ...s, controlledTeamId: league.teams[0].teamId, onChange: (l: League, e: GMLeagueExtras) => set({ league: l, extras: e }), onOpenPlayer: open, onToast: toast };
  return part === 'player' ? <MakePlayer kind="player" {...props} /> : part === 'prospect' ? <ProspectTools {...props} /> : <DraftEditor {...props} />;
}
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));

describe('making a player', () => {
  it('puts him on the team you choose, with the pay you type', () => {
    render(<Live part="player" />);
    type('Name', 'Big Saba'); fireEvent.click(screen.getByRole('radio', { name: 'C' }));
    type('Overall', '74'); type('Age', '28'); type(/Goes to/, league.teams[3].teamId); type(/Pay a year/, '22.5');
    press(`Add him to ${league.teams[3].name}`);
    const him = now.league.teams[3].seasons.at(-1)!;
    expect([him.playerId, him.age, displayOverall(him)]).toEqual(['Big Saba', 28, 74]);
    expect(now.extras.contracts['Big Saba'].annualSalary).toBe(22_500_000);
    press('Open his page');
    expect(open).toHaveBeenLastCalledWith('Big Saba');
    // The form is ready for the next one, with a new name.
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).not.toBe('Big Saba');
  });
  it('says what is wrong with a name, and makes free agents', () => {
    render(<Live part="player" />);
    type('Name', league.teams[1].seasons[0].playerId); press('Make him a free agent');
    expect(screen.getByRole('alert').textContent).toMatch('already in this league');
    type('Name', 'Loose Guy'); press('Make him a free agent');
    expect(now.extras.freeAgents.at(-1)!.playerId).toBe('Loose Guy');
  });
});

describe('making a prospect', () => {
  it('sends him to a later draft, where he can still be changed', () => {
    render(<Live part="prospect" />);
    type('Name', 'Kid Saba'); type('Potential', '79'); type(/^Draft/, '2030'); press('Put him in the 2030 draft');
    expect(now.extras.godDraft!.waiting).toEqual([expect.objectContaining({ name: 'Kid Saba', potential: 79, year: '2030' })]);
    press('Change');
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Kid Saba');
    type(/^Draft/, '2027'); press('Save');
    expect(now.extras.draftClass.at(-1)!.playerId).toBe('Kid Saba');
    expect(now.extras.godDraft).toBeUndefined();
  });
});

/** Opens one of the folded parts. */
const unfold = (name: string) => { const d = [...document.querySelectorAll('details')].find(x => x.querySelector('summary')!.textContent!.startsWith(name))!; d.open = true; fireEvent(d, new Event('toggle')); };
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

describe('every rating, and how he turns out', () => {
  it('is set in the maker, kept while he waits, and shown again when you change him', () => {
    render(<Live part="prospect" />);
    type('Name', 'Shooter Saba'); type('Overall', '50'); type('Potential', '74');
    unfold('Every rating'); type('Three-Point value', '96');
    expect(screen.getByText('5 ratings set by you.')).toBeTruthy();
    const counted = Number(field('Overall').value);
    expect(counted).toBeGreaterThan(50);
    unfold('How he turns out'); fireEvent.click(screen.getByRole('radio', { name: 'Late bloomer' }));
    expect(screen.getByText('He shows little for years. Then he takes off.')).toBeTruthy();
    unfold('Every detail'); type('The best he gets', '77');
    unfold('How he plays'); unfold('The shots he takes'); type('Rim', '3');
    type('Overall', '58');
    type(/^Draft/, '2030'); press('Put him in the 2030 draft');
    const [w] = now.extras.godDraft!.waiting!;
    expect(w).toMatchObject({ name: 'Shooter Saba', overall: 58, turn: 'late', path: { peak: 77 }, year: '2030' });
    expect(Object.entries(w.set!)).toHaveLength(6);
    press('Change'); unfold('Every rating');
    expect(field('Three-Point value').value).toBe('96');
    press('Let go of all');
    expect(screen.queryByText(/ratings set by you/)).toBeNull();
  });
  it('works for a prospect who is in the class already', () => {
    render(<Live part="draft" />);
    const row = screen.getAllByRole('listitem')[1], name = within(row).getByText(/\w/, { selector: 'b' }).textContent!;
    fireEvent.click(within(row).getByRole('button', { name: 'Change' }));
    unfold('Every rating'); type('Interior D & Boards value', '90'); type('Overall', '55'); type('Potential', '78');
    unfold('How he turns out'); fireEvent.click(screen.getByRole('radio', { name: 'Bust' })); press('Save');
    const him = now.extras.draftClass.find(p => p.playerId === name)!;
    expect(him.trueSeason.attributes.defense.block).toBe(90);
    expect([displayOverall(him.trueSeason), displayPotential(him.trueSeason)]).toEqual([55, 78]);
    expect(him.trueSeason.development.course!.peak - 20).toBeLessThan(66);
  });
});

describe('editing the draft', () => {
  it('changes and removes prospects, and sets the order', () => {
    render(<Live part="draft" />);
    const rows = () => screen.getAllByRole('listitem'), first = within(rows()[0]).getByText(/\w/, { selector: 'b' }).textContent!;
    expect(rows()).toHaveLength(12);
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Change' }));
    type('Overall', '61'); press('Save');
    expect(displayOverall(now.extras.draftClass.find(p => p.playerId === first)!.trueSeason)).toBe(61);
    type('Find a prospect', first);
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Remove' }));
    expect(now.extras.draftClass.some(p => p.playerId === first)).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: 'The pick order' }));
    const last = league.teams[5].teamId;
    fireEvent.change(screen.getByLabelText('Pick 1 of round 1'), { target: { value: last } });
    press('Move pick 1 down');
    expect(now.extras.godDraft!.order!.teams[1]).toBe(last);
    press('Back to the lottery');
    expect(now.extras.godDraft).toBeUndefined();
  });
});

describe('where the tools are', () => {
  const panel = (on: League, focus?: { tool: 'player'; teamId: string }) => render(<GodPanel league={on} extras={extras} controlledTeamId={null} onChange={vi.fn()} onTakeTeam={vi.fn()} onOpenGame={vi.fn()} onOpenPlayer={open} onToast={toast} focus={focus} />);
  it('are three rows of the god mode page, and one button on a team’s page', async () => {
    panel(league, { tool: 'player', teamId: league.teams[2].teamId });
    for (const name of ['Make a player', 'Make a prospect', 'Edit the draft']) expect(screen.getByRole('heading', { name })).toBeTruthy();
    expect(await screen.findByRole('button', { name: `Add him to ${league.teams[2].name}` })).toBeTruthy();
    cleanup();
    const go = vi.fn();
    render(<GodTeamActions league={league} teamId={league.teams[2].teamId} controlledTeamId={null} onLeague={vi.fn()} onTakeTeam={vi.fn()} onToast={toast} onMakePlayer={go} />);
    press('Make a player for this team');
    expect(go).toHaveBeenCalledWith(league.teams[2].teamId);
  });
  it('are on the draft page too, and nowhere without god mode', async () => {
    const summer = beginNewSeasonRoster(league, extras, 4), page = (l: League) => render(<DraftPage league={l} extras={{ ...summer.extras, lottery: undefined }} controlledTeamId={null} onChange={vi.fn()} onSelectPlayer={open} />);
    page(summer.league);
    expect(await screen.findByRole('button', { name: 'Put him in the 2027 draft' })).toBeTruthy();
    expect(screen.getByText('God mode: edit this draft')).toBeTruthy();
    cleanup();
    page({ ...summer.league, settings: { ...summer.league.settings, sandboxMode: false } as League['settings'] });
    expect(screen.queryByText('God mode: edit this draft')).toBeNull();
  });
});
