// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
const rpc = vi.hoisted(() => vi.fn());
vi.mock('../cloud/account', () => ({ cloudEnabled: true, supa: async () => ({ rpc }) }));
import { NameTag } from '../components/ProfileIcon';

afterEach(cleanup);
it('batches name tags and shows plain-text developer titles alongside equipped titles', async () => {
  rpc.mockResolvedValue({ error: null, data: { 'id:friend-id': '<Captain>', 'name:leaguegm': 'The Commissioner' } });
  const { container, rerender } = render(<>
    <NameTag name="@friend" accountId="friend-id" title="All-Star" icon={null} />
    <NameTag name="@leaguegm" accountUsername="@LeagueGM" icon={null} />
    <NameTag name="Local player" icon={null} />
  </>);
  expect(await screen.findByText('<Captain>')).toBeTruthy();
  expect(screen.getByText('All-Star')).toBeTruthy();
  expect(screen.getByText('The Commissioner')).toBeTruthy();
  expect(container.querySelector('captain')).toBeNull();
  expect(rpc).toHaveBeenCalledExactlyOnceWith('cv_player_dev_titles', { player_ids: ['friend-id'], usernames: ['leaguegm'] });
  rerender(<NameTag name="Local player" icon={null} />);
  expect(screen.queryByText('<Captain>')).toBeNull();
});
