// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../cloud/account', async () => (await import('./helpers/followsDb')).accountMock());
import { db, me, resetDb } from './helpers/followsDb';
import { block, follow, followNotices, followState, loadBlocks, loadFollows, loadPeople, markFollowersSeen, newFollowerCount, onFollowsChanged, rankSuggestions, relationTo, removeFollower, resetFollows, type FollowState, type FriendCard } from '../cloud/friends';

const NOW = Date.parse('2026-12-26T12:00:00Z');
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();
const row = (user_id: string, target_id: string, created_at = ago(48)) => ({ user_id, target_id, created_at });
const card = (id: string, more: Partial<FriendCard> = {}): FriendCard => ({ id, username: id, level: 10, ...more });
const lists = (x: { following?: string[]; followers?: [string, string][]; blocked?: string[] | null }): FollowState => ({ me: 'me', loaded: true, following: new Map((x.following ?? []).map(i => [i, ago(99)])), followers: new Map(x.followers ?? []), blocked: x.blocked === null ? null : new Set(x.blocked) });

beforeEach(() => { localStorage.clear(); resetDb(); resetFollows(); });

describe('who follows whom', () => {
  it('reads both directions in one request, shared by everything that asks', async () => {
    db.follows = [row('me', 'ana'), row('ana', 'me'), row('me', 'ben'), row('cal', 'me'), row('ana', 'ben')];
    const [a, b] = await Promise.all([loadFollows(), loadFollows()]);
    await loadFollows();
    expect(a).toBe(b);
    expect(db.asked).toEqual(['read follows']);
    expect(['ana', 'ben', 'cal', 'dan', 'me'].map(i => relationTo(a, i))).toEqual(['friends', 'following', 'follower', 'none', 'self']);
  });
  it('makes friends of a follow back, and tells cached boards', async () => {
    db.follows = [row('ana', 'me')];
    await loadFollows();
    const heard = vi.fn(), stop = onFollowsChanged(heard);
    await follow('ana', true);
    expect(relationTo(followState(), 'ana')).toBe('friends');
    await follow('ana', false);
    expect(relationTo(followState(), 'ana')).toBe('follower');
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
  });
  it('changes nothing when the database refuses, and says why', async () => {
    await loadFollows();
    db.refuse = 'You can\'t follow this GM.';
    await expect(follow('ana', true)).rejects.toThrow('You can\'t follow this GM.');
    expect(relationTo(followState(), 'ana')).toBe('none');
  });
  it('starts empty for another account', async () => {
    db.follows = [row('me', 'ana'), row('you', 'ben')];
    await loadFollows();
    me.userId = 'you';
    expect(followState()).toMatchObject({ me: 'you', loaded: false });
    expect([...(await loadFollows()).following.keys()]).toEqual(['ben']);
  });
  it('removes a follower and blocks', async () => {
    db.follows = [row('ana', 'me'), row('me', 'ana'), row('ben', 'me')];
    await loadFollows(); await loadBlocks();
    await removeFollower('ben');
    expect(relationTo(followState(), 'ben')).toBe('none');
    await block('ana', true);
    expect(relationTo(followState(), 'ana')).toBe('none');
    expect([...followState().blocked!]).toEqual(['ana']);
    await block('ana', false);
    expect(followState().blocked!.size).toBe(0);
  });
  it('works before the database update: follows as always, no block or remove', async () => {
    db.blocks = null; db.follows = [row('ben', 'me')];
    await loadFollows(); await loadBlocks();
    expect(followState().blocked).toBeNull();
    await follow('ana', true);
    expect(relationTo(followState(), 'ana')).toBe('following');
    await expect(removeFollower('ben')).rejects.toThrow('not switched on');
    await expect(block('ben', true)).rejects.toThrow('not switched on');
    expect(relationTo(followState(), 'ben')).toBe('follower');
  });
  it('lists people with what they are to you, last seen first, and asks for each card once', async () => {
    db.follows = [row('me', 'ana'), row('ana', 'me'), row('cal', 'me')];
    db.users = [{ id: 'ana', username: 'ana', level: 3, lastSeen: ago(30) }, { id: 'cal', username: 'cal', level: 9, lastSeen: ago(1) }];
    const s = await loadFollows();
    expect((await loadPeople(s)).map(p => [p.username, p.relation])).toEqual([['cal', 'follower'], ['ana', 'friends']]);
    await loadPeople(s);
    expect(db.asked.filter(x => x === 'read lb_users')).toHaveLength(1);
  });
});

describe('new follower notices', () => {
  it('counts followers since you last looked on this device', () => {
    const s = lists({ followers: [['ana', ago(1)], ['ben', ago(30)], ['old', ago(24 * 40)]] });
    expect(newFollowerCount(s, NOW)).toBe(2);
    markFollowersSeen('me', NOW - 3 * 3_600_000);
    expect(newFollowerCount(s, NOW)).toBe(1);
  });
  it('names five and folds the rest into one line a day', () => {
    const many = Array.from({ length: 12 }, (_, i): [string, string] => [`g${i}`, ago(i + 1)]);
    const names = new Map(many.map(([id]) => [id, id]));
    const out = followNotices(lists({ following: ['g0'], followers: many }), names, NOW);
    expect(out).toHaveLength(6);
    expect(out[0]).toMatchObject({ id: 'follow:g0', username: 'g0', friends: true });
    expect(out[5]).toMatchObject({ id: 'follow-more:2026-12-26', more: 7 });
    expect(followNotices(lists({ followers: many.slice(0, 5) }), names, NOW)).toHaveLength(5);
  });
  it('keeps one notice for a GM who follows, stops and follows again', () => {
    const names = new Map([['ana', 'ana']]);
    const first = followNotices(lists({ followers: [['ana', ago(50)]] }), names, NOW), again = followNotices(lists({ followers: [['ana', ago(1)]] }), names, NOW);
    expect(again[0].id).toBe(first[0].id);
  });
  it('leaves out GMs you blocked', () => {
    expect(followNotices(lists({ followers: [['ana', ago(1)]], blocked: ['ana'] }), new Map([['ana', 'ana']]), NOW)).toEqual([]);
  });
});

describe('GMs to follow', () => {
  const pick = (state: FollowState, pool: FriendCard[], more: { clan?: string[]; via?: [string, string[]][] } = {}) => rankSuggestions({ state, pool, myLevel: 10, clan: new Set(more.clan), via: new Map(more.via), now: NOW });
  it('puts your followers first, then your clan, then friends of friends, then active GMs near your level', () => {
    const out = pick(lists({ followers: [['fan', ago(1)]] }), [card('near', { lastSeen: ago(2) }), card('far', { level: 80, lastSeen: ago(2) }), card('via'), card('mate'), card('fan')], { clan: ['mate'], via: [['via', ['ana', 'ben']]] });
    expect(out.map(g => [g.id, g.why])).toEqual([['fan', 'Follows you'], ['mate', 'In your clan'], ['via', 'Followed by @ana and 1 more you follow'], ['near', 'Close to your level'], ['far', 'Played today']]);
  });
  it('never suggests you, someone you follow, someone you blocked, or a stranger who stopped playing', () => {
    expect(pick(lists({ following: ['ana'], blocked: ['bad'] }), [card('me', { lastSeen: ago(1) }), card('ana', { lastSeen: ago(1) }), card('bad', { lastSeen: ago(1) }), card('gone', { lastSeen: ago(24 * 20) }), card('never')])).toEqual([]);
  });
  it('says when someone is online, and stops at six', () => {
    const out = pick(lists({}), Array.from({ length: 9 }, (_, i) => card(`g${i}`, { lastSeen: new Date(NOW - 60_000).toISOString() })));
    expect(out).toHaveLength(6);
    expect(out[0].why).toBe('Online now');
  });
});
