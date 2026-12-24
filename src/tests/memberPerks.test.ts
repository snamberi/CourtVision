import { describe, expect, it } from 'vitest';
import { addMonths, memberReceipts, nextAnniversary, rewardText, WELCOME_PACK, YEAR_TITLES, MEMBER_COSMETICS } from '../profile/memberPerks';
import { applyDeliveries } from '../relics/deliveries';
import { loadRelics, mergeRelics } from '../relics/relics';
import { ICONS, NAME_COLORS, EVENT_TITLES, isOpen, unlockContext, earnedExtraTitles } from '../profile/cosmetics';
import { SHOP_COSMETICS } from '../relics/shopCosmetics';
import { packColors, unpackColors, TITLE_COLORS } from '../profile/trophyRoad';
import { REGISTER_PERKS } from '../components/cloud/RegisterPerks';

const empty = () => loadRelics(() => null);
const ids = (created: string, now: string) => memberReceipts(created, new Date(now)).map(r => r.id);

describe('registered-player rewards', () => {
  it('pays the welcome pack at once and each anniversary on its day', () => {
    expect(ids('2026-10-05T10:00:00Z', '2026-10-05T10:00:01Z')).toEqual(['member-welcome']);
    expect(ids('2026-10-05T10:00:00Z', '2026-11-04T23:59:00Z')).toEqual(['member-welcome']);
    expect(ids('2026-10-05T10:00:00Z', '2026-11-05T00:00:00Z')).toEqual(['member-welcome', 'member-1m']);
    expect(ids('2026-10-05T10:00:00Z', '2027-04-05T00:00:00Z')).toEqual(['member-welcome', 'member-1m', 'member-6m']);
    expect(ids('2026-10-05T10:00:00Z', '2028-12-01T00:00:00Z')).toEqual(['member-welcome', 'member-1m', 'member-6m', 'member-year-1', 'member-year-2']);
  });
  it('handles short months and leap days, and nothing for a missing or future date', () => {
    expect(addMonths(new Date('2027-01-31T12:00:00Z'), 1).toISOString().slice(0, 10)).toBe('2027-02-28');
    expect(addMonths(new Date('2028-02-29T00:00:00Z'), 12).toISOString().slice(0, 10)).toBe('2029-02-28');
    expect(ids('2027-01-01T00:00:00Z', '2026-01-01T00:00:00Z')).toEqual([]);
    expect(memberReceipts(undefined, new Date())).toEqual([]);
    expect(memberReceipts('nonsense', new Date())).toEqual([]);
    expect(nextAnniversary('2026-10-05T10:00:00Z', new Date('2026-12-24T00:00:00Z'))).toMatchObject({ id: 'member-6m', at: new Date('2027-04-05T00:00:00Z') });
  });
  it('can only be in a vault once: another device, another sync or a re-made account adds nothing', () => {
    const now = new Date('2027-12-01T00:00:00Z');
    const first = applyDeliveries(empty(), memberReceipts('2026-10-05T00:00:00Z', now));
    expect(first.coins).toBe(1000 + 500 + 1500 + 3000);
    expect(applyDeliveries(first, memberReceipts('2026-10-05T00:00:00Z', now))).toBe(first);
    // A new account on the same progress.
    expect(applyDeliveries(first, memberReceipts('2027-11-30T00:00:00Z', now)).coins).toBe(first.coins);
    // Two devices that each got it, one of them with coins spent since.
    const spent = { ...first, coins: first.coins - 900, opens: 5 };
    expect(mergeRelics(first, spent).coins).toBe(first.coins - 900);
    expect(mergeRelics(empty(), first).coins).toBe(first.coins);
  });
  it('opens looks nothing else gives', () => {
    const vault = applyDeliveries(empty(), memberReceipts('2025-01-01T00:00:00Z', new Date('2026-12-24T00:00:00Z')));
    const ctx = unlockContext(1, k => (k === 'cv-relics' ? JSON.stringify(vault) : null));
    const guest = unlockContext(100, () => null);
    for (const id of [MEMBER_COSMETICS.icon, MEMBER_COSMETICS.yearIcon]) { const i = ICONS.find(x => x.id === id)!; expect(isOpen(i.rule, ctx), id).toBe(true); expect(isOpen(i.rule, guest), id).toBe(false); }
    for (const id of ['ink', 'letterman']) { const c = NAME_COLORS.find(x => x.id === id)!; expect(isOpen(c.rule, ctx), id).toBe(true); expect(isOpen(c.rule, guest), id).toBe(false); }
    expect(earnedExtraTitles(ctx)).toContain('One-Year GM');
    expect(earnedExtraTitles(ctx)).not.toContain('Two-Year GM');
    expect(EVENT_TITLES.map(t => t.title)).toEqual(expect.arrayContaining(YEAR_TITLES.map(t => t.title)));
    expect(SHOP_COSMETICS.some(c => c.key.startsWith('member-'))).toBe(false);
    // Both colours fit the profile field with every title colour.
    for (const t of TITLE_COLORS) for (const c of ['ink', 'letterman']) { const back = unpackColors(packColors(c, t.id)); expect(back.color).toBe(c); }
  });
  it('says in the popup exactly what the pack holds', () => {
    expect(rewardText(WELCOME_PACK)).toBe("1,000 coins, 5 Relic Spins, 1 Lucky Spin, 20 gems, Members' Ball icon, Signed Ink name colour");
    expect(REGISTER_PERKS).toHaveLength(7);
    expect(REGISTER_PERKS.map(p => p.text).join(' ')).toContain('1,000 coins, 5 Relic Spins, 1 Lucky Spin, 20 gems');
  });
});
