// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { WheelBuilder, MyPlayerBuilder } from '../components/career/CareerCreate';
import type { Prime } from '../career/create';
import { parseNbaHistory } from '../history/nbaHistoryData';

const history = parseNbaHistory(readFileSync('public/data/nba-history.v2.bin'));
const phone = (on: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: on && q.includes('max-width: 640px'), addEventListener() {}, removeEventListener() {} }));
beforeEach(() => { localStorage.clear(); document.documentElement.classList.add('reduce-motion'); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); document.documentElement.className = ''; });

describe('making a player on a phone', () => {
  it('builds a whole player in Random mode from the one screen', () => {
    phone(true);
    const h = history, done = vi.fn<(p: Prime) => void>();
    const { container } = render(<WheelBuilder h={h} seed={7} onDone={done} onBack={() => {}} />);
    expect(container.querySelector('.ph-wheel')).toBeTruthy();
    for (let i = 0; i < 10; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Spin' }));
      fireEvent.click(screen.getAllByRole('button', { name: /^Take / })[0]);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Next: name him' }));
    expect(Object.keys(done.mock.calls[0][0])).toHaveLength(10);
  });

  it('takes from each of three wheels, and offers only what can be used', () => {
    phone(true);
    render(<WheelBuilder h={history} seed={11} onDone={() => {}} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /^Triple 1/ }));
    expect(screen.queryByRole('button', { name: 'Spin' })).toBeNull();
    const wheels = within(screen.getByRole('tablist', { name: 'Which wheel' })).getAllByRole('tab');
    expect(wheels).toHaveLength(3);
    fireEvent.click(wheels[2]);
    fireEvent.click(screen.getAllByRole('button', { name: /^Take / })[0]);
    expect(screen.getByRole('button', { name: 'Spin' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Take / })).toHaveLength(9);
  });

  it('spends points in MyPlayer and keeps the computer’s page on a wide screen', () => {
    phone(true);
    const { container, unmount } = render(<MyPlayerBuilder seed={3} onDone={() => {}} onBack={() => {}} />);
    const left = () => Number(container.querySelector('.ph-build-top b')!.textContent);
    const before = left();
    fireEvent.click(screen.getByRole('button', { name: 'Lower Three-Point' }));
    expect(left()).toBe(before + 1);
    unmount();
    phone(false);
    const wide = render(<MyPlayerBuilder seed={3} onDone={() => {}} onBack={() => {}} />);
    expect(wide.container.querySelector('.mp-layout')).toBeTruthy();
  });
});
