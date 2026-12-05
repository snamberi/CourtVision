// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { useEffect, useState } from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { RatingGroupsEditor } from '../components/RatingGroupsEditor';
import { SandboxBuilder } from '../components/career/CareerCreate';

afterEach(cleanup);
const PATHS = ['offense.threePoint', 'offense.corner3', 'offense.pullUp3'];
/** What the editor last rendered (read by the test). */
const seen = { values: {} as Record<string, number>, locks: new Set<string>() as ReadonlySet<string> };
function Harness() {
  const [v, setV] = useState<Record<string, number>>({ 'offense.threePoint': 70, 'offense.corner3': 70, 'offense.pullUp3': 70 });
  const [locked, setLocked] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => { seen.values = v; seen.locks = locked; });
  return <RatingGroupsEditor groups={[{ id: 'threePoint', name: 'Three-Point', blurb: 'Every kind of three.', paths: PATHS }]} value={p => v[p]} min={1} max={120}
    onSet={(paths, n) => setV(x => ({ ...x, ...Object.fromEntries(paths.map(p => [p, n])) }))}
    locked={locked} onLock={(paths, on) => setLocked(prev => { const next = new Set(prev); for (const p of paths) { if (on) next.add(p); else next.delete(p); } return next; })} />;
}

describe('grouped ratings with locks', () => {
  it('the group slider skips locked ratings; a fully locked group cannot move', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /Fine-tune 3 ratings/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Lock Corner 3' }));
    expect(seen.locks.has('offense.corner3')).toBe(true);
    fireEvent.change(screen.getByLabelText('Three-Point value'), { target: { value: '90' } });
    expect(seen.values).toEqual({ 'offense.threePoint': 90, 'offense.corner3': 70, 'offense.pullUp3': 90 });
    // One by one: a single unlocked rating moves alone; a locked one can't be dragged.
    fireEvent.change(screen.getByLabelText('Pull Up 3'), { target: { value: '55' } });
    expect(seen.values['offense.pullUp3']).toBe(55);
    expect((screen.getByLabelText('Corner 3') as HTMLInputElement).disabled).toBe(true);
    // Lock the whole group: every rating locked, the group's controls off; unlock it again.
    fireEvent.click(screen.getByRole('button', { name: 'Lock Three-Point' }));
    expect(seen.locks.size).toBe(3);
    expect((screen.getByLabelText('Three-Point') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Unlock Three-Point' }));
    expect(seen.locks.size).toBe(0);
  });
});

it('unlocks the hidden cap once per Create Anything draft and keeps the caps on individual controls', () => {
  const onDone = vi.fn<Parameters<typeof SandboxBuilder>[0]['onDone']>();
  const onBack = () => {};
  const builder = render(<SandboxBuilder onDone={onDone} onBack={onBack} />);
  const groupValue = screen.getByRole('spinbutton', { name: 'Three-Point value' });
  fireEvent.change(groupValue, { target: { value: '500' } });
  expect(groupValue.getAttribute('max')).toBe('120');
  expect((groupValue as HTMLInputElement).value).toBe('120');
  expect(screen.queryByRole('button', { name: '500' })).toBeNull();
  expect(screen.queryByRole('checkbox', { name: 'God Mode' })).toBeNull();

  const group = within(groupValue.closest('li')!);
  fireEvent.click(group.getByRole('button', { name: /fine-tune/i }));
  const rating = group.getByRole('slider', { name: 'Three Point' });
  expect(rating.getAttribute('max')).toBe('120');
  fireEvent.click(screen.getByRole('button', { name: /unlock 500 rating cap/i }));
  expect(screen.queryByRole('button', { name: /unlock 500 rating cap/i })).toBeNull();
  expect(groupValue.getAttribute('max')).toBe('500');
  expect(rating.getAttribute('max')).toBe('500');
  expect((rating as HTMLInputElement).value).toBe('120');
  const godMode = screen.getByRole('checkbox', { name: 'God Mode' });
  expect((godMode as HTMLInputElement).checked).toBe(false);
  expect(screen.getByText(/the league will not survive/i)).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: 'Ultra God Mode' })).toBeNull();
  fireEvent.click(godMode);
  const ultraMode = () => screen.getByRole('checkbox', { name: 'Ultra God Mode' }) as HTMLInputElement;
  const cosmicLabel = 'Ultra Super Duper Ultra Mega Cooper Really Really Duper and Also Cool God Mode';
  const cosmicMode = () => screen.getByRole('checkbox', { name: cosmicLabel }) as HTMLInputElement;
  expect(ultraMode().checked).toBe(false);
  expect(screen.queryByRole('checkbox', { name: cosmicLabel })).toBeNull();
  fireEvent.click(ultraMode());
  fireEvent.click(godMode);
  expect(screen.queryByRole('checkbox', { name: 'Ultra God Mode' })).toBeNull();
  fireEvent.click(godMode);
  expect(ultraMode().checked).toBe(false);
  fireEvent.click(ultraMode());
  expect(cosmicMode().checked).toBe(false);
  expect(screen.getByText(/when he shoots, universes explode/i)).toBeTruthy();
  fireEvent.click(cosmicMode());
  expect(ultraMode().checked).toBe(true);
  fireEvent.click(ultraMode());
  expect(screen.queryByRole('checkbox', { name: cosmicLabel })).toBeNull();
  fireEvent.click(ultraMode());
  expect(cosmicMode().checked).toBe(false);
  fireEvent.click(cosmicMode());
  fireEvent.change(rating, { target: { value: '450' } });
  fireEvent.click(group.getByRole('button', { name: 'Lock Three Point' }));
  fireEvent.click(screen.getByRole('button', { name: '500' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next: name your player' }));
  const [prime, locks, draft] = onDone.mock.calls[0];
  expect(prime.threePoint['offense.threePoint']).toBe(450);
  expect(prime.threePoint['offense.corner3']).toBe(500);
  expect(locks['offense.threePoint']).toBe(450);
  expect(draft.build.godMode).toBe('cosmic');

  builder.unmount();
  const returned = render(<SandboxBuilder draft={draft} onDone={onDone} onBack={onBack} />);
  expect(screen.getByRole('spinbutton', { name: 'Three-Point value' }).getAttribute('max')).toBe('500');
  expect((screen.getByRole('checkbox', { name: 'God Mode' }) as HTMLInputElement).checked).toBe(true);
  expect(ultraMode().checked).toBe(true);
  expect(cosmicMode().checked).toBe(true);
  const growthMode = () => screen.getByRole('checkbox', { name: '5× Season Growth' }) as HTMLInputElement;
  fireEvent.click(growthMode());
  expect(growthMode().checked).toBe(true);
  expect(screen.queryByRole('checkbox', { name: 'Ultra God Mode' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Next: name your player' }));
  expect(onDone.mock.calls[1][2].build.godMode).toBe('growth');
  returned.unmount();
  render(<SandboxBuilder onDone={onDone} onBack={onBack} />);
  expect(screen.getByRole('spinbutton', { name: 'Three-Point value' }).getAttribute('max')).toBe('120');
  expect(screen.queryByRole('checkbox', { name: '5× Season Growth' })).toBeNull();
});
