import { beforeEach, describe, expect, it } from 'vitest';
import { handleSync } from '../../server/sync';
import { DAY_MS } from '../../server/backups';
import { forgetEvents } from '../../server/perks';
import { unpackBackup } from '../cloud/backupPack';
import { eventReceipt, readEvent } from '../cloud/communityEvents';
import type { ProgressBlob } from '../cloud/merge';

/* The real sync handler against a small in-memory stand-in for the database. */
const env = { url: 'https://x.supabase.co', serviceKey: 'service', publicKey: 'anon' };
type Row = Record<string, unknown>;
let user: { id: string; created_at?: string }, progress: Map<string, Row>, profile: Row, writes: string[], events: Row[], onBoard: number, awards: Row[], columns: boolean;
const f = (async (url: string, init?: RequestInit) => {
  const u = decodeURIComponent(String(url)), method = init?.method ?? 'GET', body = init?.body ? JSON.parse(String(init.body)) as unknown : null;
  if (u.endsWith('/auth/v1/user')) return Response.json(user);
  const path = u.split('/rest/v1/')[1];
  if (method !== 'GET') writes.push(`${method} ${path.split('?')[0]}`);
  if (path.startsWith('progress')) {
    if (method === 'GET') {
      if (!columns && /day_/.test(path)) return Response.json({ code: '42703', message: 'column progress.day_at does not exist' }, { status: 400 });
      const row = progress.get(user.id); return Response.json(row ? [structuredClone(row)] : []);
    }
    const patch = (Array.isArray(body) ? body[0] : body) as Row;
    progress.set(user.id, { ...progress.get(user.id), ...patch });
    return new Response('', { status: 201 });
  }
  if (path.startsWith('profiles')) { if (method === 'PATCH') { profile = { ...profile, ...body as Row }; return new Response('', { status: 204 }); } return Response.json([profile]); }
  if (path.startsWith('community_events')) return Response.json(events);
  if (path.startsWith('gm_awards')) return Response.json(awards);
  if (path.startsWith('lb_weekly')) return new Response('[]', { headers: { 'content-range': `0-0/${onBoard}` } });
  if (method === 'GET') return new Response('[]', { headers: { 'content-range': '*/0' } });
  if (path.startsWith('rpc/')) return Response.json(0);
  return new Response('', { status: 201 });
}) as unknown as typeof fetch;

const sync = async (storage: Record<string, string>, at: string, careers: unknown[] = []) => {
  const res = await handleSync(new Request('https://site/api/sync', { method: 'POST', headers: { Authorization: 'Bearer good' }, body: JSON.stringify({ version: 1, updatedAt: 1, storage, careers }) }), env, new Date(at), f);
  expect(res.status).toBe(200);
  return JSON.parse((await res.json() as { vault: string }).vault) as { coins: number; spins: number; cosmetics: string[]; deliveries: Record<string, unknown> };
};
const saved = () => (progress.get(user.id)!.data as ProgressBlob).storage;
const theme = async (hex: unknown) => (await unpackBackup(hex as string)).storage['cv-theme'];

beforeEach(() => { user = { id: '11111111-1111-4111-8111-111111111111', created_at: '2026-12-20T00:00:00Z' }; progress = new Map(); profile = { stats: {}, role: null }; writes = []; events = []; onBoard = 0; awards = []; columns = true; forgetEvents(); });

describe('sync: what registering gives', () => {
  it('pays a guest who registers once, keeps their own coins, and writes no reward row', async () => {
    const guest = JSON.stringify({ v: 1, coins: 340, spins: 2, owned: {} });
    const vault = await sync({ 'cv-relics': guest }, '2026-12-24T12:00:00Z');
    expect(vault).toMatchObject({ coins: 1340, spins: 7 });
    expect(vault.cosmetics).toEqual(expect.arrayContaining(['member-ball', 'member-ink']));
    // The same device again, then a second one that has never seen it.
    expect((await sync({ 'cv-relics': JSON.stringify(vault) }, '2026-12-24T12:10:00Z')).coins).toBe(1340);
    expect((await sync({}, '2026-12-24T12:20:00Z')).coins).toBe(1340);
    expect(writes.filter(w => w.includes('reward_receipts'))).toEqual([]);
  });
  it('pays older accounts too, and goes by the account date on the server', async () => {
    user.created_at = '2026-10-05T00:00:00Z';
    expect(Object.keys((await sync({}, '2026-12-24T12:00:00Z')).deliveries)).toEqual(['member-welcome', 'member-1m']);
  });
  it('gives nothing extra to a new account made on progress that already had the pack', async () => {
    const first = await sync({}, '2026-12-24T12:00:00Z');
    user = { id: '22222222-2222-4222-8222-222222222222', created_at: '2026-12-24T13:00:00Z' };
    expect((await sync({ 'cv-relics': JSON.stringify(first) }, '2026-12-24T13:01:00Z')).coins).toBe(1000);
  });
  it('takes back member looks typed into a save', async () => {
    const vault = await sync({ 'cv-relics': JSON.stringify({ v: 1, coins: 0, spins: 0, owned: {}, cosmetics: ['member-year-title-5', 'shop-ruby'] }) }, '2026-12-24T12:00:00Z');
    expect(vault.cosmetics).not.toContain('member-year-title-5');
    expect(vault.cosmetics).toContain('shop-ruby');
  });
  it('turns GM awards into titles', async () => {
    awards = [{ kind: 'week' }, { kind: 'week' }, { kind: 'all-gm-2' }];
    await sync({}, '2026-12-24T12:00:00Z');
    expect((profile.stats as { honors: string[] }).honors).toEqual(['award-all-gm', 'award-week']);
  });
});

describe('sync: automatic backups', () => {
  it('keeps yesterday and an older copy, in the same row, and never more', async () => {
    await sync({ 'cv-theme': 'a' }, '2026-12-01T10:00:00Z');
    expect(progress.get(user.id)).not.toHaveProperty('day_backup');
    await sync({ 'cv-theme': 'b' }, '2026-12-01T10:05:00Z');
    expect(await theme(progress.get(user.id)!.day_backup)).toBe('a');
    // Later the same day nothing is written over.
    await sync({ 'cv-theme': 'c' }, '2026-12-01T20:00:00Z');
    expect(await theme(progress.get(user.id)!.day_backup)).toBe('a');
    // The next day the first copy moves along.
    await sync({ 'cv-theme': 'd' }, '2026-12-02T10:06:00Z');
    expect(await theme(progress.get(user.id)!.day_backup)).toBe('c');
    expect(await theme(progress.get(user.id)!.week_backup)).toBe('a');
    await sync({ 'cv-theme': 'e' }, '2026-12-03T10:07:00Z');
    expect(await theme(progress.get(user.id)!.week_backup)).toBe('a');
    let at = Date.parse('2026-12-04T10:08:00Z');
    for (let i = 0; i < 30; i++, at += DAY_MS) await sync({ 'cv-theme': `n${i}` }, new Date(at).toISOString());
    expect(progress.size).toBe(1);
    expect(await theme(progress.get(user.id)!.day_backup)).toBe('n28');
    expect((await unpackBackup(progress.get(user.id)!.week_backup as string)).careers).toEqual([]);
    expect(saved()['cv-theme']).toBe('n29');
  });
  it('syncs as before on a database without the update', async () => {
    columns = false;
    await sync({ 'cv-theme': 'a' }, '2030-01-01T10:00:00Z');
    await sync({ 'cv-theme': 'b' }, '2030-01-03T10:00:00Z');
    expect(saved()['cv-theme']).toBe('b');
    expect(progress.get(user.id)).not.toHaveProperty('day_backup');
  });
});

describe('sync: community events', () => {
  const week = '2026-W52', hunt = { 'cv-hunt-records': JSON.stringify({ runs: 1, wins: 1, bestStop: 10, daily: {}, weekly: { [week]: { won: true, stop: 9, wins: 60, losses: 22, tries: 1 } } }) };
  const event = { id: 7, title: 'Hunt Week', board: 'hunt', week, goal: 3, coins: 500, spins: 2, lucky: 0, gems: 5 };
  it('pays everyone who took part once the goal is reached, and only once', async () => {
    events = [event]; onBoard = 1;
    expect((await sync(hunt, '2026-12-24T12:00:00Z')).deliveries).not.toHaveProperty('event:7');
    onBoard = 2; // two others and this player make three
    const vault = await sync({}, '2026-12-24T12:30:00Z');
    expect(vault.deliveries['event:7']).toEqual(eventReceipt(readEvent(event)!));
    expect(vault.coins).toBe(1500);
    expect((await sync({}, '2026-12-24T13:00:00Z')).coins).toBe(1500);
  });
  it('pays nobody who did not play, and stops two weeks after the week', async () => {
    events = [event]; onBoard = 50;
    expect((await sync({}, '2026-12-24T12:00:00Z')).deliveries).not.toHaveProperty('event:7');
    forgetEvents();
    expect((await sync(hunt, '2027-01-11T12:00:00Z')).deliveries).not.toHaveProperty('event:7');
  });
  it('drops an event row that does not look right', () => {
    expect(readEvent({ ...event, board: 'perfect' })).toBeNull();
    expect(readEvent({ ...event, week: '2026-W60' })).toBeNull();
    expect(readEvent({ ...event, goal: 0 })).toBeNull();
    expect(readEvent({ ...event, coins: 1e9 })?.coins).toBe(0);
  });
});
