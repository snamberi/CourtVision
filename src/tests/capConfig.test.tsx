// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { ensureFrontOffice } from '../simulation/frontOffice';
import { simulateNextGame, type League } from '../simulation/league';
import { CAP_LIMITS, CAP_PRESETS, allowedCap, applyCap, capConfigOf, capPresetOf, chooseCap, newCapYear, sameCap } from '../simulation/capConfig';
import { signingRoom, teamPayroll } from '../simulation/gm';
import { CapOptions, SeasonOptions } from '../components/LeagueOptions';

afterEach(cleanup);
const made = generateFullLeague(17, 6, 13, 12, '2025', { priorSeasons: false });
const league = ensureFrontOffice(made.league, made.league.teams[0].teamId), { extras } = made;
const preset = (id: string) => CAP_PRESETS.find(p => p.id === id)!;
const god: League = { ...league, settings: { ...league.settings, sandboxMode: true } };
const started = simulateNextGame(league);

describe('salary cap set-ups', () => {
  it('knows the standard cap as the one every older save already has', () => {
    expect(capPresetOf(capConfigOf(extras.capSettings))?.id).toBe(CAP_PRESETS[0].id);
  });
  it('gives every set-up numbers a league that counts may use, except the one with no cap', () => {
    for (const p of CAP_PRESETS) {
      const allowed = allowedCap(p.config, false);
      if (p.godMode) expect(sameCap(allowed, p.config) && allowed.noCap === p.config.noCap).toBe(false);
      else expect(sameCap(allowed, p.config)).toBe(true);
    }
    const wild = allowedCap({ ...CAP_PRESETS[0].config, salaryCap: 9_999_999_999, taxRate: -4 }, false);
    expect(wild.salaryCap).toBe(CAP_LIMITS.salaryCap.counts[1]); expect(wild.taxRate).toBe(CAP_LIMITS.taxRate.counts[0]);
  });
  it('waits for next season once games have been played, and starts at once before that or in god mode', () => {
    const tight = CAP_PRESETS.find(p => !p.godMode && p.config.salaryCap < capConfigOf(extras.capSettings).salaryCap)!.config;
    const before = chooseCap(league, extras, tight);
    expect(before.now).toBe(true); expect(before.extras.capSettings.salaryCap).toBe(tight.salaryCap);
    const during = chooseCap(started, extras, tight);
    expect(during.now).toBe(false); expect(during.extras.capSettings.salaryCap).toBe(extras.capSettings.salaryCap);
    const next = newCapYear(during.extras, false);
    expect(next.capSettings.salaryCap).toBe(tight.salaryCap); expect(next.capSettings.next).toBeUndefined();
    expect(chooseCap({ ...started, settings: god.settings }, extras, tight).now).toBe(true);
  });
  it('keeps contracts and payrolls in step when the cap moves in a league that counts', () => {
    const team = league.teams[0], share = teamPayroll(extras.contracts, team) / extras.capSettings.salaryCap;
    const big = CAP_PRESETS.reduce((a, b) => b.config.salaryCap > a.config.salaryCap && !b.godMode ? b : a).config;
    const next = newCapYear(chooseCap(started, extras, { ...big, growthPct: 0 }).extras, false);
    expect(teamPayroll(next.contracts, team) / next.capSettings.salaryCap).toBeCloseTo(share, 1);
  });
  it('raises the cap a little each year when growth is on', () => {
    const growing = applyCap(extras, { ...CAP_PRESETS[0].config, growthPct: 7 });
    const next = newCapYear(newCapYear(growing, false), false);
    expect(next.capSettings.salaryCap / growing.capSettings.salaryCap).toBeCloseTo(1.07 ** 2, 2);
  });
  it('lets anyone sign with no cap', () => {
    const free = applyCap(extras, preset('none').config), team = league.teams[0];
    expect(signingRoom(free.contracts, team, free.capSettings)).toBeGreaterThan(signingRoom(extras.contracts, team, extras.capSettings) + 100_000_000);
  });
});

describe('the settings pages', () => {
  it('open for a league that counts and for god mode', () => {
    render(<><CapOptions league={started} extras={extras} teamId={league.teams[0].teamId} onExtras={vi.fn()} onToast={vi.fn()} /><SeasonOptions league={started} extras={extras} onLeague={vi.fn()} onExtras={vi.fn()} /></>);
    for (const p of CAP_PRESETS) expect(screen.getAllByText(p.name).length).toBeGreaterThan(0);
  });
});
