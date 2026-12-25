// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { newCareerMeta } from '../career/career';
import { primeFromSandbox, sandboxBuild, startProgress } from '../career/create';
import { deleteCareer, saveCareer } from '../career/storage';
import { MilestoneSetup } from '../components/milestone/MilestoneSetup';
import { NBA_HISTORY_URL, parseNbaHistory } from '../history/nbaHistoryData';
import { newMilestone, type HuntConfig } from '../milestone/model';

const saveId = 'milestone-picker-save';
afterEach(async () => {
  cleanup();
  await deleteCareer(saveId);
});

it('selects a saved Career player and starts a hunt with its snapshot', async () => {
  const history = parseNbaHistory(readFileSync(`public/${NBA_HISTORY_URL}`));
  const initial: HuntConfig = {
    player: '', endYear: 0, seed: 51, mode: 'independent', sample: 'first', attempts: 100,
    minutes: 5, continuous: false, resources: 1, injuries: false, pace: 'realistic',
    difficulty: 'normal', seasonGames: 10, milestones: [newMilestone(1)],
  };
  const identity = { name: 'Avery North', pos: 'SG' as const, jersey: 12 };
  const save = newCareerMeta(saveId, 51, 'sandbox', identity, primeFromSandbox(sandboxBuild()), 'exact',
    identity.name, '2020', startProgress());
  save.setup = { age: 25, seasonYear: 2020, teamId: 'BOS', progression: 'normal' };
  expect(await saveCareer(save)).toBe(true);
  const onStart = vi.fn();
  function Setup() {
    const [config, change] = useState(initial);
    return <MilestoneSetup history={history} config={config} change={change} onStart={() => onStart(config)} />;
  }
  render(<Setup />);
  fireEvent.change(screen.getByLabelText('Player source'), { target: { value: 'career' } });
  await screen.findByRole('option', { name: /Avery North/ }, { timeout: 10_000 });
  fireEvent.change(screen.getByLabelText('Career save'), { target: { value: saveId } });
  await screen.findByText('Avery North', {}, { timeout: 10_000 });
  fireEvent.click(screen.getByRole('button', { name: 'Start hunt' }));
  expect(onStart).toHaveBeenCalledWith(expect.objectContaining({
    playerSource: 'career', player: saveId, careerPlayer: expect.objectContaining({ name: 'Avery North', teamId: 'BOS' }),
  }));
  fireEvent.change(screen.getByLabelText('Player source'), { target: { value: 'nba' } });
  expect(screen.queryByText('Avery North')).toBeNull();
  expect(screen.getByLabelText('Season version')).toBeDefined();
}, 30_000);
