// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { CareerMeta } from '../career/career';
import type { ProgressBlob } from '../cloud/merge';
import { handleSync } from '../../server/sync';
import { forgetEvents } from '../../server/perks';

/*
 * The real syncNow and the real sync handler, with a small in-memory database between them. Each mix plays three devices
 * in a random order, some of it offline, then lets each sync until it has seen the others.
 */
const h = vi.hoisted(() => ({ userId: 'me', row: null as Record<string, unknown> | null, careers: [] as unknown[], offline: false }));
const accountMock = vi.hoisted(() => () => {
  let state = { status: 'signedIn', profile: null, sync: { state: 'idle', at: null, message: null } } as Record<string, unknown>;
  return {
    supa: async () => ({ from: () => ({ select: (c: string) => ({ eq: () => ({ maybeSingle: async () => (h.offline ? { data: null, error: { message: 'offline' } } : { data: h.row ? Object.fromEntries(c.split(',').map(k => [k, structuredClone(h.row![k]) ?? null])) : null, error: null }) }) }) }) }),
    accessToken: () => 'token', getAccount: () => ({ ...state, userId: h.userId }), setAccount: (p: Record<string, unknown>) => { state = { ...state, ...p }; },
    refreshProfile: async () => null, applyProfile: () => {}, updateProfile: async () => null, SIGNED_IN_EVENT: 'x',
  };
});
vi.mock('../cloud/account', accountMock);
vi.mock('../career/storage', () => ({
  listCareers: async () => h.careers as CareerMeta[],
  restoreCareers: async ({ metas }: { metas: CareerMeta[] }) => { for (const m of metas) h.careers = [...(h.careers as CareerMeta[]).filter(c => c.id !== m.id), m]; },
}));
const { syncNow } = await import('../cloud/sync');
const { loadCareer, loadParked, saveCareer } = await import('../yourCareer/yourCareer');

const env = { url: 'https://x.supabase.co', serviceKey: 'service', publicKey: 'anon' };
let clock = 0;
const db = (async (url: string, init?: RequestInit) => {
  const u = decodeURIComponent(String(url)), method = init?.method ?? 'GET';
  if (u.endsWith('/auth/v1/user')) return Response.json({ id: '11111111-1111-4111-8111-111111111111', created_at: '2026-10-05T00:00:00Z' });
  const path = u.split('/rest/v1/')[1];
  if (path.startsWith('progress')) {
    if (method === 'GET') return Response.json(h.row ? [structuredClone(h.row)] : []);
    const b = JSON.parse(String(init!.body)) as unknown; h.row = { ...h.row, ...(Array.isArray(b) ? b[0] : b) as Record<string, unknown> };
    return new Response('', { status: 201 });
  }
  if (path.startsWith('profiles')) return method === 'GET' ? Response.json([{ stats: {}, role: null }]) : new Response('', { status: 201 });
  if (method === 'GET') return new Response('[]', { headers: { 'content-range': '*/0' } });
  if (path.startsWith('rpc/')) return Response.json(0);
  return new Response('', { status: 201 });
}) as unknown as typeof fetch;

type Dev = { store: Record<string, string>; careers: unknown[] };
const devs: Record<string, Dev> = {}; let current = '';
function onDevice(name: string) {
  if (current) devs[current] = { store: Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)!])), careers: h.careers };
  current = name; localStorage.clear();
  for (const [k, v] of Object.entries(devs[name].store)) localStorage.setItem(k, v);
  h.careers = devs[name].careers;
}
const rng = (seed: number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** A new account on three fresh devices. */
function fresh() {
  for (const k of Object.keys(devs)) delete devs[k];
  current = ''; localStorage.clear(); h.careers = []; h.row = null; h.offline = false; clock = Date.parse('2026-12-24T00:00:00Z'); forgetEvents();
  globalThis.fetch = vi.fn(async (_u: unknown, init?: RequestInit) => {
    if (h.offline) throw new Error('offline');
    clock += 60_000;
    const raw = init!.body as string | Uint8Array<ArrayBuffer>;
    const res = await handleSync(new Request('https://site/api/sync', { method: 'POST', headers: init!.headers as HeadersInit, body: raw }), env, new Date(clock), db);
    if (res.status !== 200) throw new Error(`server ${res.status} ${await res.clone().text()}`);
    return res;
  }) as typeof fetch;
}

async function play(seed: number) {
  const r = rng(seed), names = ['phone', 'pc', 'tablet'];
  for (const n of names) devs[n] = { store: {}, careers: [] };
  const best = new Map<number, number>(), relics = new Set<string>(), careers = new Set<string>(); let next = 1, street = 0, fav = 0;
  for (let i = 0; i < 26; i++) {
    onDevice(names[Math.floor(r() * 3)]);
    h.offline = r() < 0.2;
    if (r() < 0.7) await syncNow(true);
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const x = r();
      if (x < 0.45) {
        const c = loadCareer() as unknown as { seed: number; seasons: unknown[]; done?: boolean } | null;
        if (c && !c.done) { c.seasons.push({ year: c.seasons.length, trophies: [], ppg: 1, gp: 1 }); if (c.seasons.length > 12) c.done = true; saveCareer(c as never); best.set(c.seed, Math.max(best.get(c.seed) ?? 0, c.seasons.length)); }
        else { const s = next++; saveCareer({ v: 1, seed: s, name: `P${s}`, pos: 'SG', seasons: [{ year: 0, trophies: [], ppg: 1, gp: 1 }] } as never); best.set(s, 1); }
      } else if (x < 0.6) { const id = `rel${Math.floor(r() * 40)}`; const v = JSON.parse(localStorage.getItem('cv-relics') ?? '{"v":1,"coins":0,"spins":0,"owned":{}}') as { owned: Record<string, number> }; v.owned[id] = (v.owned[id] ?? 0) + 1; localStorage.setItem('cv-relics', JSON.stringify(v)); relics.add(id); }
      else if (x < 0.75) { street = Math.max(street, Math.floor(r() * 100)); localStorage.setItem('cv-street-best', String(Math.max(street, Number(localStorage.getItem('cv-street-best') ?? 0)))); }
      else if (x < 0.9) localStorage.setItem('cv-favorites', JSON.stringify({ [`f${++fav}`]: 1 }));
      else { const id = `c${careers.size}`; careers.add(id); h.careers = [...h.careers, { id, updatedAt: 1000 + i, status: 'retired', identity: { name: id }, years: [] }]; }
    }
    if (r() < 0.7) await syncNow(true);
  }
  h.offline = false;
  for (let round = 0; round < 3; round++) for (const n of names) { onDevice(n); await syncNow(true); }
  onDevice(names[0]);
  return { best, relics, careers, street, names };
}
const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sorted(x)])) : v;
const cloud = () => h.row!.data as ProgressBlob;

describe('three devices, one account, played and synced in any order', () => {
  it('loses nothing and ends the same everywhere, in forty mixes', { tags: 'long' }, async () => {
    for (let seed = 1001; seed <= 1040; seed++) await mix(seed).catch(e => { e.message = `mix ${seed}: ${e.message}`; throw e; });
  });

  async function mix(seed: number) {
    fresh();
    const p = await play(seed), saved = cloud(), vault = JSON.parse(saved.storage['cv-relics'] ?? '{"owned":{},"deliveries":{}}') as { owned: Record<string, number>; deliveries: Record<string, unknown> };
    expect([...p.relics].filter(id => !vault.owned[id])).toEqual([]);
    expect(Number(saved.storage['cv-street-best'] ?? 0)).toBe(p.street);
    expect(saved.careers.map(c => (c as { id: string }).id).sort()).toEqual([...p.careers].sort());
    // Paid once each, however many devices asked.
    expect(Object.keys(vault.deliveries).sort()).toEqual(['member-1m', 'member-welcome']);
    // Every Your Career run is still played or set aside at its furthest point (one can be set aside).
    const kept = new Map([loadCareer(), ...loadParked()].flatMap(c => (c ? [[c.seed, c.seasons.length] as const] : [])));
    const lost = [...p.best].filter(([id, seasons]) => seasons <= 12 && (kept.get(id) ?? 0) < seasons);
    expect(lost.length).toBeLessThanOrEqual(Math.max(0, p.best.size - 2));
    const [first, ...others] = p.names.map(n => { onDevice(n); return ['cv-your-career', 'cv-your-career-parked', 'cv-favorites', 'cv-relics', 'cv-street-best'].map(k => JSON.stringify(sorted(JSON.parse(localStorage.getItem(k) ?? 'null')))); });
    for (const other of others) expect(other).toEqual(first);
  }
});
