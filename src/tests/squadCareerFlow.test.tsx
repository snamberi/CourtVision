// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { listCareers } from '../career/storage';
import { CareerMode } from '../components/career/CareerMode';
import { cardPool } from '../hunt/cards';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';

vi.mock(import('../history/nbaHistoryData'), async importOriginal => ({ ...await importOriginal(), loadNbaHistory: () => loadHistoryForTests() }));
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

/** The real career worker, run in this thread: jsdom has no Worker. */
class InlineWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  terminate() {}
  async postMessage(data: unknown) {
    const scope = self as unknown as { onmessage: ((e: { data: unknown }) => Promise<void>) | null; postMessage: (m: unknown) => void };
    await import('../workers/careerWorker');
    InlineWorker.run ??= scope.onmessage;
    scope.onmessage = null;
    scope.postMessage = m => this.onmessage?.({ data: m });
    await InlineWorker.run!({ data: structuredClone(data) });
  }
  static run: ((e: { data: unknown }) => Promise<void>) | null = null;
}

it('takes a player from an 82-0 team through the draft, with career dreams to pick', { tags: 'long' }, async () => {
  vi.stubGlobal('Worker', InlineWorker);
  const h = await loadHistoryForTests();
  const card = cardPool(h).cards.find(c => c.name === 'Ray Allen' && c.end === 2001)!;
  render(<CareerMode onExit={() => {}} onOpenUniverse={async () => {}} squadStar={{ cardId: card.id, record: '78–4', champion: true }} />);
  const name = await screen.findByDisplayValue('Ray Allen', {}, { timeout: 30_000 }) as HTMLInputElement;
  expect(document.body.textContent).toContain('stay off the Legacy leaderboard');
  fireEvent.change(name, { target: { value: 'Ray Test' } });
  fireEvent.click(screen.getByText('Enter the draft'));
  await screen.findByText(/From your 78–4 82–0 team, the champions: 2001 Ray Allen/, {}, { timeout: 45_000 });
  const saved = (await listCareers())[0];
  expect(saved).toMatchObject({ mode: 'squad', playerId: 'Ray Test', squadStar: { cardId: card.id, record: '78–4', champion: true } });
  expect(saved.draft?.pick).toBeGreaterThan(0);
  expect(saved.draft!.pick!).toBeLessThanOrEqual(14);

  // His career dreams are open until the first season, and are kept with the career.
  fireEvent.click(screen.getByText('Win MVP'));
  await waitFor(async () => expect((await listCareers())[0].dreams).toEqual(['mvp:1']));

  // Once the rookie season is played they can only be followed.
  // On a phone the running season stands inside his card, where the Play button was, so the card never covers it.
  const play = await screen.findByText('Play rookie season');
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 640px'), addEventListener() {}, removeEventListener() {} }));
  fireEvent.click(play);
  await waitFor(() => expect(document.querySelector('.page-banner .cv-busy [role=status]')?.textContent).toContain('Playing the'));
  expect(document.querySelector('.page-banner .page-main')).toBeNull();
  await waitFor(async () => expect((await listCareers())[0].years).toHaveLength(1), { timeout: 45_000 });
  await waitFor(() => expect(screen.queryByText('Win 3 MVPs')).toBeNull());
  expect((await listCareers())[0]).toMatchObject({ dreams: ['mvp:1'], mode: 'squad' });
});
