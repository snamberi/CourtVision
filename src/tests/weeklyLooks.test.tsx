// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { buyWeeklyLook, looksThisWeek, weeksUntil, WEEKLY_LOOKS, WEEKLY_LOOK_WEEKS } from '../relics/weeklyLooks';
import { loadRelics, mergeRelics, saveRelics } from '../relics/relics';
import { wearWeeklyLook } from '../relics/wearCosmetic';
import { equipped, FLOORS, FRAMES, PHONES } from '../profile/profile';
import { AVATAR_FRAMES } from '../profile/avatarFrames';
import { loadPets, PET_ACCESSORIES } from '../profile/pets';
import { THEMES, readTheme } from '../theme/themes';
import { AllWeeklyLooks } from '../components/relics/WeeklyLooks';
import { derive } from '../../server/derive';
import { decodeAvatar } from '../profile/avatarCode';

const monday = (n: number) => new Date(Date.UTC(2026, 11, 28 + n * 7, 5));
beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("this week's looks", () => {
  it('has 24, four a week, and comes round after six weeks', () => {
    expect([WEEKLY_LOOKS.length, new Set(WEEKLY_LOOKS.map(l => l.key)).size]).toEqual([24, 24]);
    expect(WEEKLY_LOOK_WEEKS.every(w => w.length === 4)).toBe(true);
    const seen = new Set([0, 1, 2, 3, 4, 5].flatMap(n => looksThisWeek(monday(n)).map(l => l.key)));
    expect(seen.size).toBe(24);
    expect(looksThisWeek(monday(6))).toEqual(looksThisWeek(monday(0)));
    expect(looksThisWeek(new Date(Date.UTC(2027, 0, 3, 23, 59)))).toEqual(looksThisWeek(monday(0)));
    expect(looksThisWeek(new Date(Date.UTC(2026, 11, 27)))).toEqual(looksThisWeek(monday(5)));
    expect(weeksUntil(looksThisWeek(monday(2))[0].key, monday(0))).toBe(2);
  });
  it('points every look at a piece that needs it', () => {
    const lists: Record<string, { id: string; shop?: string }[]> = { pet: PET_ACCESSORIES, phone: PHONES, frame: FRAMES, floor: FLOORS, avatarFrame: AVATAR_FRAMES, look: THEMES };
    for (const l of WEEKLY_LOOKS) expect(lists[l.kind].find(x => x.id === l.id)?.shop, l.key).toBe(l.key);
  });
  it('sells only what is on show, once, for its price', () => {
    const now = monday(1), look = looksThisWeek(now)[0], other = looksThisWeek(monday(2))[0], s = { ...loadRelics(), coins: 1000 };
    const bought = buyWeeklyLook(s, look.key, now)!;
    expect([bought.coins, bought.cosmetics]).toEqual([1000 - look.price, [look.key]]);
    expect(buyWeeklyLook(bought, look.key, now)).toBeNull();
    expect(buyWeeklyLook(s, other.key, now)).toBeNull();
    expect(buyWeeklyLook({ ...s, coins: look.price - 1 }, look.key, now)).toBeNull();
    expect(mergeRelics(s, bought).coins).toBe(1000 - look.price);
  });
  it('is worn only once bought', () => {
    const by = (id: string) => WEEKLY_LOOKS.find(l => l.id === id)!;
    for (const id of ['clay', 'chalk', 'denim', 'laurel']) wearWeeklyLook(by(id));
    expect(equipped()).toMatchObject({ floor: 'team', frame: 'classic', phone: 'classic', avatarFrame: 'none' });
    saveRelics({ ...loadRelics(), cosmetics: WEEKLY_LOOKS.map(l => l.key) });
    expect(equipped()).toMatchObject({ floor: 'clay', frame: 'chalk', phone: 'denim', avatarFrame: 'laurel' });
    wearWeeklyLook(by('scarf')); wearWeeklyLook(by('deepsea'));
    expect([Object.values(loadPets().looks)[0]?.accessory, readTheme()]).toEqual(['scarf', 'deepsea']);
  });
  it("doesn't publish a picture frame that wasn't bought", () => {
    const code = (cosmetics: string[]) => (derive({ version: 1, updatedAt: Date.now(), careers: [], storage: { 'cv-avatar': '{}', 'cv-profile-equip': '{"avatarFrame":"laurel"}', 'cv-relics': JSON.stringify({ v: 1, cosmetics }) } } as never, monday(0)).profile.stats as { avatar?: string }).avatar;
    const no = code([]), yes = code(['look-avatarFrame-laurel']);
    if (yes) { expect(decodeAvatar(yes)?.frame).toBe('laurel'); expect(no && decodeAvatar(no)?.frame).not.toBe('laurel'); }
  });
  it('lists all 24 with when they come', () => {
    render(<AllWeeklyLooks state={loadRelics()} />);
    expect(screen.getAllByText('On show now')).toHaveLength(4);
    expect(screen.getAllByText(/^(Next week|In \d weeks)$/)).toHaveLength(20);
  });
});
