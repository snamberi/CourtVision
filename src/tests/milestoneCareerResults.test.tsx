// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { newCareerMeta } from '../career/career';
import { primeFromSandbox, sandboxBuild, startProgress } from '../career/create';
import { deleteCareer, saveCareer } from '../career/storage';
import { MilestoneHunt } from '../components/milestone/MilestoneHunt';
import { loadNbaHistory, NBA_HISTORY_URL, parseNbaHistory } from '../history/nbaHistoryData';
import { saveCheckpoint } from '../milestone/storage';

vi.mock('../history/nbaHistoryData', async importOriginal => ({
  ...await importOriginal<typeof import('../history/nbaHistoryData')>(),
  loadNbaHistory: vi.fn(),
}));
vi.mock('../milestone/runner', () => ({
  inspectHuntGame: vi.fn(),
  runHunt: (initial: import('../milestone/hunt').HuntState, _update: unknown,
    onEnd: (state: import('../milestone/hunt').HuntState) => void) => ({
    pause: vi.fn(),
    stop: () => {
      const ended = { ...initial, reason: 'stopped' as const };
      saveCheckpoint(ended);
      onEnd(ended);
    },
  }),
}));

const saveId = 'milestone-results-save';
afterEach(async () => {
  cleanup();
  localStorage.clear();
  await deleteCareer(saveId);
});

it('shows the correct Career season in current results and when reopening from History', { tags: 'long' }, async () => {
  const history = parseNbaHistory(readFileSync('public/' + NBA_HISTORY_URL));
  vi.mocked(loadNbaHistory).mockResolvedValue(history);
  const identity = { name: 'Avery North', pos: 'SG' as const, jersey: 12 };
  const save = newCareerMeta(saveId, 51, 'sandbox', identity, primeFromSandbox(sandboxBuild()), 'exact',
    identity.name, '2020', startProgress());
  save.setup = { age: 25, seasonYear: 2020, teamId: 'BOS', progression: 'normal' };
  expect(await saveCareer(save)).toBe(true);

  const view = render(<MilestoneHunt onBack={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Player source'), { target: { value: 'career' } });
  await screen.findByRole('option', { name: /Avery North/ });
  fireEvent.change(screen.getByLabelText('Career save'), { target: { value: saveId } });
  await screen.findByRole('option', { name: 'Archive default · 2020-21' });
  fireEvent.click(screen.getByRole('button', { name: 'Start hunt' }));
  expect(screen.getByRole('heading', { name: 'Avery North · 2020-21' })).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
  view.unmount();

  render(<MilestoneHunt onBack={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'History' }));
  fireEvent.click(screen.getByRole('button', { name: 'View results' }));
  expect(await screen.findByRole('heading', { name: 'Avery North · 2020-21' })).toBeDefined();
});
