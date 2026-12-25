import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { handleSync } from '../../server/sync';
import { forgetColumns, packIdleSaves, type EdgeCache } from '../../server/saves';
import { copyStored, forgetCloudCopy, noteUploaded, pullSave } from '../cloud/cloudCopy';
import { careerSummary } from '../career/finished';
import { joinSave, splitSave, unpackPart, type Marks } from '../cloud/saveParts';
import type { ProgressBlob } from '../cloud/merge';

/* Cloud saves in parts: the real sync handler and the device's copy, around a small stand-in for public.progress. */
const env = { url: 'https://x.supabase.co', serviceKey: 'service', publicKey: 'anon' };
const ID = '11111111-1111-4111-8111-111111111111';
type Row = Record<string, unknown> & { updated_at: string; data: ProgressBlob; marks: Marks | null; careers: string | null; cards: string | null };
let row: Row | null, columns: boolean, reads: string[], writes: { method: string; path: string; body: unknown }[], beforeWrite: (() => void) | null;

/** jsonb keeps object keys in an order of its own. */
const jsonb = (v: unknown): unknown => Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1)).map(([k, x]) => [k, jsonb(x)])) : v;
const stored = (patch: Row): Row => ({ ...(row ?? { marks: null, careers: null, cards: null }), ...jsonb(patch) as Row, ...(patch.updated_at ? { updated_at: patch.updated_at.replace('Z', '+00:00') } : {}) } as Row);
const f = (async (url: string, init?: RequestInit) => {
  const u = new URL(String(url)), method = init?.method ?? 'GET', path = u.pathname.replace('/rest/v1/', ''), body = init?.body ? JSON.parse(String(init.body)) as unknown : null;
  if (path === '/auth/v1/user') return Response.json({ id: ID, created_at: '2026-12-20T00:00:00Z' });
  if (path === 'progress') {
    const named = method === 'GET' ? (u.searchParams.get('select') ?? '').split(',') : Object.keys((Array.isArray(body) ? body[0] : body) as object);
    if (!columns && ['marks', 'careers', 'cards'].some(c => named.includes(c) || u.searchParams.has(c))) return Response.json({ code: '42703', message: 'column progress.marks does not exist' }, { status: 400 });
    if (method === 'GET') {
      reads.push(named.join(','));
      if (!row || (u.searchParams.get('marks') === 'is.null' && row.marks)) return Response.json([]);
      return Response.json([Object.fromEntries(named.map(c => [c, c === 'user_id' ? ID : row![c] ?? null]))]);
    }
    beforeWrite?.(); beforeWrite = null;
    const at = u.searchParams.get('updated_at')?.slice(3);
    if (method === 'PATCH' && at !== undefined && Date.parse(at) !== Date.parse(row!.updated_at)) return Response.json([]);
    writes.push({ method, path, body });
    row = stored((Array.isArray(body) ? body[0] : body) as Row);
    return Response.json([{ updated_at: row.updated_at }]);
  }
  if (method !== 'GET') { writes.push({ method, path, body }); return path.startsWith('rpc/') ? Response.json(0) : new Response('', { status: 201 }); }
  if (path === 'profiles') return Response.json([{ username: 'gm', title: 'Rookie', frame: 'none', icon: 'ball', color: 'cream', stats: {}, role: null }]);
  return new Response('[]', { headers: { 'content-range': '*/0' } });
}) as unknown as typeof fetch;

function edge(): EdgeCache & { kept: Map<string, string> } {
  const kept = new Map<string, string>();
  return { kept, get: async k => kept.get(k) ?? null, put: async (k, t) => { kept.set(k, t); }, drop: async ks => { for (const k of ks) kept.delete(k); } };
}
const client = { from: () => ({ select: (c: string) => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => {
  const res = await f(`${env.url}/rest/v1/progress?user_id=eq.${id}&select=${c}`);
  const out = await res.json() as unknown;
  return res.ok ? { data: id === ID ? (out as unknown[])[0] ?? null : null, error: null } : { data: null, error: out };
} }) }) }) } as unknown as SupabaseClient;

/** As the account keeps it (finishedCareers.test.tsx has what is left out). */
const career = (n: number) => jsonb(careerSummary({ id: `c${n}`, updatedAt: 1000 + n, status: 'retired', playerId: `Player ${n}`, years: Array.from({ length: 5 }, (_, i) => ({ season: String(2026 + i), overall: 80, stats: { gamesPlayed: 80, points: 2000 + n }, awards: [{ key: 'allStar' }] })) })) as { id: string; updatedAt: number; status: string };
const big = (): ProgressBlob => ({ version: 1, updatedAt: 1, careers: Array.from({ length: 10 }, (_, n) => career(n)), storage: {
  'cv-street-best': '12', 'cv-card-album': JSON.stringify(Object.fromEntries(Array.from({ length: 120 }, (_, n) => [`L|2026|A|p${n}`, { id: `L|2026|A|p${n}`, league: 'L', ovr: 80 }]))), 'cv-card-sets': JSON.stringify({ 'L|2026|A': { key: 'L|2026|A', ids: ['L|2026|A|p1'] } }) } });
const small = (storage: Record<string, string> = {}): ProgressBlob => ({ version: 1, updatedAt: 1, storage, careers: [] });
const sync = async (blob: ProgressBlob, at: string, cache: EdgeCache | null = null) => {
  const res = await handleSync(new Request('https://site/api/sync', { method: 'POST', headers: { Authorization: 'Bearer good' }, body: JSON.stringify(blob) }), env, new Date(at), f, cache);
  return { status: res.status, out: await res.json() as { vault: string; save: Marks; profile?: { username: string } } };
};
const whole = async () => joinSave({ data: row!.data, ...(row!.careers ? { careers: await unpackPart<unknown[]>(row!.careers) } : {}), ...(row!.cards ? { cards: await unpackPart<Record<string, string>>(row!.cards) } : {}) });
/** A save the server has already been through once (its first merge fills in the activity score). */
const settled = async (blob: ProgressBlob, day = '2026-12-24') => { await sync(blob, `${day}T11:00:00Z`); await sync(small(), `${day}T11:30:00Z`); reads = []; writes = []; };
const progressWrites = () => writes.filter(w => w.path === 'progress').map(w => Object.keys((Array.isArray(w.body) ? w.body[0] : w.body) as object).sort().join(','));

beforeEach(() => { row = null; columns = true; reads = []; writes = []; beforeWrite = null; forgetColumns(); forgetCloudCopy(); });

describe('a save in parts', () => {
  it('goes back together exactly, whatever order the database keeps keys in', () => {
    const blob = big(), { parts, marks } = splitSave(blob);
    expect(parts.data.careers).toEqual([]);
    expect(Object.keys(parts.data.storage)).toEqual(['cv-street-best']);
    expect(joinSave(parts)).toEqual(blob);
    expect(splitSave(jsonb(blob) as ProgressBlob).marks).toEqual(marks);
    expect(splitSave({ ...blob, careers: [...blob.careers].reverse() }).marks).toEqual(marks);
  });
  it('leaves a small save whole', () => {
    const { parts, marks } = splitSave({ ...small({ 'cv-card-album': '{"a":1}' }), careers: [{ id: 'c', updatedAt: 1, status: 'retired' }] });
    expect(parts).toEqual({ data: { version: 1, updatedAt: 1, storage: { 'cv-card-album': '{"a":1}' }, careers: [{ id: 'c', updatedAt: 1, status: 'retired' }] } });
    expect(Object.keys(marks)).toEqual(['s']);
  });
});

describe('the server', () => {
  it('stores the big parts compressed, then writes and reads only what changed', async () => {
    const cache = edge();
    await sync(big(), '2026-12-24T12:00:00Z', cache);
    expect(row!.data).toMatchObject({ parts: true, careers: [] });
    expect(row!.careers!.startsWith('\\x1f8b')).toBe(true);
    reads = []; writes = [];
    const { out } = await sync(small({ 'cv-street-best': '30' }), '2026-12-24T12:10:00Z', cache);
    // Every part was in the edge cache, so the database sent only the time and the marks.
    expect(reads).toEqual(['updated_at,marks']);
    expect(progressWrites()[0]).toBe('data,marks,size,updated_at');
    expect(out.profile?.username).toBe('gm');
    // Without the cache the parts come from the database, and give the same save.
    reads = [];
    await sync(small({ 'cv-street-best': '31' }), '2026-12-24T12:20:00Z');
    expect(reads).toEqual(['updated_at,marks', 'updated_at,marks,data,careers,cards']);
    const now = await whole();
    expect(now.careers).toHaveLength(10);
    expect(now.storage).toMatchObject({ 'cv-street-best': '31', 'cv-card-album': big().storage['cv-card-album'] });
  });
  it('adds a career without touching the cards', async () => {
    await settled(big());
    await sync({ ...small(), careers: [career(77)] }, '2026-12-24T12:10:00Z');
    expect(progressWrites()[0]).toBe('careers,marks,size,updated_at');
    expect((await whole()).careers).toHaveLength(11);
  });
  it('writes nothing to the save when nothing changed, and the boards only once', async () => {
    const hunt = { 'cv-hunt-records': JSON.stringify({ runs: 1, wins: 1, bestStop: 10, daily: {}, weekly: { '2026-W52': { won: true, stop: 9, wins: 60, losses: 22, tries: 1 } } }) };
    await sync(small(hunt), '2026-12-24T11:00:00Z');
    expect(writes.filter(w => w.path === 'weekly_scores')).toHaveLength(1);
    await sync(small(hunt), '2026-12-24T12:00:00Z');
    const at = row!.updated_at; writes = [];
    await sync(small(hunt), '2026-12-24T12:10:00Z');
    expect(progressWrites()).toEqual([]); expect(row!.updated_at).toBe(at);
    expect(writes.map(w => w.path)).toEqual(['rpc/cv_sync_reward_xp', 'profiles']);
    // The next day the boards are written again, in case something was changed by hand.
    writes = [];
    await sync(small(hunt), '2026-12-25T12:10:00Z');
    expect(writes.filter(w => w.path === 'weekly_scores')).toHaveLength(1);
  });
  it('keeps what an older server wrote into data over the parts', async () => {
    await sync(big(), '2026-12-24T12:00:00Z');
    // It knows nothing of the parts: it saw no careers and no cards, and wrote what its player sent.
    row = { ...row!, updated_at: '2026-12-24T12:05:00+00:00', data: { version: 1, updatedAt: 2, storage: { 'cv-street-best': '40', 'cv-card-album': '{"L|2026|A|p999":{"id":"L|2026|A|p999"}}' }, careers: [career(50)] } };
    await sync(small({ 'cv-street-best': '20' }), '2026-12-24T12:10:00Z');
    const now = await whole();
    expect(now.careers).toHaveLength(11);
    expect(now.storage['cv-street-best']).toBe('40');
    expect(Object.keys(JSON.parse(now.storage['cv-card-album']) as object)).toHaveLength(121);
    expect(row!.marks!.at).toBe(Date.parse(row!.updated_at));
  });
  it('asks the later of two syncs at the same moment to try again, and drops neither', async () => {
    await sync(big(), '2026-12-24T12:00:00Z');
    const other = await handleOther();
    beforeWrite = () => { row = other; };
    const late = await sync({ ...small(), careers: [career(20)] }, '2026-12-24T12:10:01Z');
    expect(late.status).toBe(429);
    expect((await sync({ ...small(), careers: [career(20)] }, '2026-12-24T12:11:00Z')).status).toBe(200);
    expect((await whole()).careers.map(c => (c as { id: string }).id)).toEqual(expect.arrayContaining(['c20', 'c21']));
  });
  async function handleOther(): Promise<Row> { const before = row; await sync({ ...small(), careers: [career(21)] }, '2026-12-24T12:10:00Z'); const after = row!; row = before; return after; }
  it('works on a database without the columns, and moves over once they are there', async () => {
    columns = false;
    await sync(big(), '2026-12-24T12:00:00Z');
    expect(row!.data.careers).toHaveLength(10); expect(row!.data).not.toHaveProperty('parts');
    await sync(small(), '2026-12-24T12:01:00Z'); writes = [];
    await sync(small(), '2026-12-24T12:02:00Z');
    expect(progressWrites()).toEqual([]);
    columns = true;
    await sync(small({ 'cv-street-best': '50' }), '2026-12-24T12:20:00Z');
    expect(row!.data.careers).toEqual([]); expect((await whole()).careers).toHaveLength(10);
  });
  it('moves saves nobody has synced, without changing their time', async () => {
    const blob = jsonb(big()) as ProgressBlob;
    // A finished career from before Update 51.1 is still there in full.
    row = { data: { ...blob, careers: blob.careers.map(c => ({ ...(c as object), summary: undefined, prime: { finishing: {} }, note: 'n'.repeat(500) })) }, updated_at: '2026-11-01T00:00:00+00:00', size: 9000, marks: null, careers: null, cards: null };
    expect(await packIdleSaves(env, f)).toBe(1);
    expect(row.updated_at).toBe('2026-11-01T00:00:00+00:00');
    expect(row.careers).toBeTruthy(); expect((await whole()).storage).toEqual(blob.storage);
    expect((await whole()).careers.map(c => ({ ...(c as object), summary: { peak: 80 } }))).toEqual(big().careers);
    expect(await packIdleSaves(env, f)).toBe(0);
  });
  it('forgets a deleted account in its cache', async () => {
    const cache = edge();
    await sync(big(), '2026-12-24T12:00:00Z', cache);
    expect(cache.kept.size).toBeGreaterThan(2);
    await handleSync(new Request('https://site/api/sync', { method: 'DELETE', headers: { Authorization: 'Bearer good' } }), env, new Date(), f, cache);
    expect([...cache.kept.keys()].filter(k => !k.endsWith('/honors'))).toEqual([]);
  });
});

describe('a device', () => {
  it('downloads a save once, then only its time, then only the part another device changed', async () => {
    await sync(big(), '2026-12-24T12:00:00Z');
    reads = [];
    const first = await pullSave(client, ID);
    expect(first!.careers).toHaveLength(10);
    expect(await pullSave(client, ID)).toEqual(first);
    expect(reads).toEqual(['updated_at,marks,data,careers,cards', 'updated_at,marks']);
    await sync(small({ 'cv-street-best': '44' }), '2026-12-24T12:10:00Z');
    reads = [];
    expect((await pullSave(client, ID))!.storage['cv-street-best']).toBe('44');
    expect(reads).toEqual(['updated_at,marks', 'updated_at,data']);
  });
  it('knows what the cloud holds after its own upload, without downloading it', async () => {
    await sync(big(), '2026-12-24T12:00:00Z');
    const before = await pullSave(client, ID), sent = { ...small({ 'cv-street-best': '60' }), careers: [career(30)] };
    const { out } = await sync(sent, '2026-12-24T12:10:00Z');
    noteUploaded(ID, before, sent, out.save, out.vault);
    reads = [];
    const after = (await pullSave(client, ID))!;
    expect(reads).toEqual(['updated_at,marks']);
    expect(splitSave(after).marks).toEqual(splitSave(await whole()).marks);
    expect(after.careers).toHaveLength(11); expect(after.storage['cv-street-best']).toBe('60');
  });
  it('fetches what another device changed while it was uploading', async () => {
    await sync(big(), '2026-12-24T12:00:00Z');
    const before = await pullSave(client, ID);
    await sync({ ...small(), careers: [career(31)] }, '2026-12-24T12:05:00Z');
    const sent = small({ 'cv-street-best': '61' }), { out } = await sync(sent, '2026-12-24T12:10:00Z');
    noteUploaded(ID, before, sent, out.save, out.vault);
    reads = [];
    const after = (await pullSave(client, ID))!;
    expect(reads).toEqual(['updated_at,marks', 'updated_at,careers']);
    expect(after.careers).toHaveLength(11); expect(after.storage['cv-street-best']).toBe('61');
  });
  it('still has its copy after the page is closed and opened again', async () => {
    await settled(big()); await pullSave(client, ID); await copyStored(); reads = [];
    vi.resetModules();
    const again = await import('../cloud/cloudCopy');
    expect(await again.pullSave(client, ID)).toEqual(await whole());
    expect(reads).toEqual(['updated_at,marks']);
  });
  it('downloads the whole save again when two open tabs left parts that do not belong together', async () => {
    await settled(big()); await pullSave(client, ID); await copyStored();
    // Another tab stored newer cards, and closed before it stored anything else.
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('courtvision-cloud-copy', 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => { const t = open.result.transaction('parts', 'readwrite'); t.objectStore('parts').put({ mark: 'another', value: { 'cv-card-album': '{}' } }, 'cards'); t.oncomplete = () => resolve(); };
    });
    reads = []; vi.resetModules();
    const again = await import('../cloud/cloudCopy');
    expect(await again.pullSave(client, ID)).toEqual(await whole());
    expect(reads).toEqual(['updated_at,marks,data,careers,cards']);
  });
  it('never uses one account\'s copy for another', async () => {
    await sync(big(), '2026-12-24T12:00:00Z');
    await pullSave(client, ID);
    expect(await pullSave(client, '22222222-2222-4222-8222-222222222222')).toBeNull();
  });
  it('works before the database update, and sees every part when it comes while the page is open', async () => {
    columns = false;
    await sync(big(), '2026-12-24T12:00:00Z');
    await pullSave(client, ID); reads = [];
    await pullSave(client, ID);
    expect(reads).toEqual(['updated_at']);
    columns = true;
    await packIdleSaves(env, f); forgetColumns();
    await sync({ ...small(), careers: [career(40)] }, '2026-12-24T12:10:00Z');
    const after = (await pullSave(client, ID))!;
    expect(after.careers).toHaveLength(11); expect(after.storage['cv-card-album']).toBeTruthy();
  });
});
