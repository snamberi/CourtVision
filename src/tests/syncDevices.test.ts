// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CareerMeta } from '../career/career';
import { mergeStorage, mergeCareers, type ProgressBlob } from '../cloud/merge';
import { packBackups } from '../cloud/backupPack';

/*
 * Two devices and one account, through the real syncNow. A "device" is a localStorage and its careers; the fake server
 * merges an upload with what it holds, as server/sync.ts does.
 */
const h = vi.hoisted(() => ({ userId: 'me', cloud: null as unknown, careers: [] as unknown[], offline: false, backup: null as string | null }));
vi.mock('../cloud/account', () => {
  let state = { status: 'signedIn', profile: null, sync: { state: 'idle', at: null, message: null } } as Record<string, unknown>;
  const row = (columns: string) => (columns === 'data' ? (h.cloud ? { data: structuredClone(h.cloud) } : null) : { [columns]: h.backup });
  return {
    supa: async () => ({ from: () => ({ select: (columns: string) => ({ eq: () => ({ maybeSingle: async () => (h.offline ? { data: null, error: { message: 'offline' } } : { data: row(columns), error: null }) }) }) }) }),
    accessToken: () => 'token', getAccount: () => ({ ...state, userId: h.userId }), setAccount: (p: Record<string, unknown>) => { state = { ...state, ...p }; },
    refreshProfile: async () => null, updateProfile: async () => null, SIGNED_IN_EVENT: 'x',
  };
});
vi.mock('../career/storage', () => ({
  listCareers: async () => h.careers as CareerMeta[],
  restoreCareers: async ({ metas }: { metas: CareerMeta[] }) => { for (const m of metas) h.careers = [...(h.careers as CareerMeta[]).filter(c => c.id !== m.id), m]; },
}));
const { syncNow: sync, restoreProgressBackup } = await import('../cloud/sync');
// One page stands in for both devices here, so its own "nothing new to send" memory must not skip an upload.
const syncNow = () => sync(true);
const { loadCareer, loadParked, swapParked, saveCareer, saveParked } = await import('../yourCareer/yourCareer');

type Device = { store: Record<string, string>; careers: unknown[] };
const devices: Record<string, Device> = {};
let current = '';
function use(name: string) {
  if (current) devices[current] = { store: Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)!])), careers: h.careers };
  current = name; localStorage.clear();
  for (const [k, v] of Object.entries(devices[name]?.store ?? {})) localStorage.setItem(k, v);
  h.careers = devices[name]?.careers ?? [];
}
const run = (seed: number, seasons: number, name = `P${seed}`, done = false) => ({ v: 1, seed, name, done, pos: 'SG', seasons: Array.from({ length: seasons }, (_, i) => ({ year: i })) });
const setRun = (r: unknown) => localStorage.setItem('cv-your-career', JSON.stringify(r));
const at = () => { const s = loadCareer(); return s ? [s.seed, s.seasons.length] : null; };
const cloudRun = () => { const r = JSON.parse((h.cloud as ProgressBlob).storage['cv-your-career']) as { seed: number; seasons: unknown[] }; return [r.seed, r.seasons.length]; };

beforeEach(() => {
  for (const k of Object.keys(devices)) delete devices[k];
  current = ''; localStorage.clear(); h.careers = []; h.cloud = null; h.offline = false; h.backup = null;
  globalThis.fetch = vi.fn(async (_u: unknown, init?: RequestInit) => {
    if (h.offline) throw new Error('offline');
    const raw = init!.body as string | Uint8Array<ArrayBuffer>;
    const text = typeof raw === 'string' ? raw : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    const blob = JSON.parse(text) as ProgressBlob, prev = h.cloud as ProgressBlob | null;
    h.cloud = prev ? { ...blob, storage: mergeStorage(blob.storage, prev.storage), careers: mergeCareers(blob.careers as CareerMeta[], prev.careers as CareerMeta[]) } : blob;
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
});

describe('two devices, one account', () => {
  it('an older device never writes over a newer Your Career season', async () => {
    use('phone'); setRun(run(1, 2)); await syncNow();
    use('pc'); await syncNow(); expect(at()).toEqual([1, 2]);
    setRun(run(1, 5)); await syncNow();
    use('phone'); await syncNow();
    expect(at()).toEqual([1, 5]); expect(cloudRun()).toEqual([1, 5]);
  });
  it('also when the older device last synced before this update', async () => {
    use('pc'); setRun(run(1, 5)); await syncNow();
    use('phone'); setRun(run(1, 2)); await syncNow();
    expect(at()).toEqual([1, 5]); expect(cloudRun()).toEqual([1, 5]);
  });
  it('a new run on one device replaces the old one everywhere, and a clock is never asked', async () => {
    use('phone'); setRun(run(1, 9, 'Old', true)); await syncNow();
    use('pc'); await syncNow();
    vi.useFakeTimers({ now: Date.parse('2001-01-01'), toFake: ['Date'] });
    setRun(run(2, 1)); await syncNow();
    vi.useRealTimers();
    use('phone'); await syncNow();
    expect(at()).toEqual([2, 1]); expect(loadParked()).toEqual([]);
  });
  it('sets the other run aside when both devices were played offline, and lets you swap back', async () => {
    use('phone'); setRun(run(1, 2)); await syncNow();
    use('pc'); await syncNow(); setRun(run(1, 6)); await syncNow();
    use('phone'); setRun(run(3, 4)); await syncNow();
    expect(at()).toEqual([3, 4]); expect(loadParked().map(p => [p.seed, p.seasons.length])).toEqual([[1, 6]]);
    use('pc'); await syncNow();
    expect(at()).toEqual([3, 4]); expect(loadParked().map(p => p.seed)).toEqual([1]);
    saveCareer(swapParked(loadCareer(), 1)); expect(at()).toEqual([1, 6]); expect(loadParked().map(p => p.seed)).toEqual([3]);
    await syncNow(); use('phone'); await syncNow();
    expect(at()).toEqual([1, 6]); expect(loadParked().map(p => p.seed)).toEqual([3]);
  });
  it('a run you remove from the ones set aside stays removed, and one you are playing is never listed twice', async () => {
    use('phone'); setRun(run(1, 4)); await syncNow();
    use('pc'); setRun(run(2, 3)); await syncNow(); expect(loadParked().map(p => p.seed)).toEqual([1]);
    use('phone'); setRun(run(1, 6)); await syncNow();
    expect(at()).toEqual([1, 6]); expect(loadParked().map(p => p.seed)).toEqual([2]);
    saveParked([]); await syncNow(); await syncNow(); expect(loadParked()).toEqual([]);
    use('pc'); await syncNow(); expect(at()).toEqual([1, 6]); expect(loadParked()).toEqual([]);
  });
  it('a guest who registers on an old account keeps both runs', async () => {
    h.cloud = { version: 1, updatedAt: 1, storage: { 'cv-your-career': JSON.stringify(run(8, 7)), 'cv-hunt-album': '["old"]' }, careers: [] };
    use('new'); setRun(run(9, 1)); localStorage.setItem('cv-hunt-album', '["guest"]'); await syncNow();
    expect(at()).toEqual([9, 1]); expect(loadParked().map(p => p.seed)).toEqual([8]);
    expect(JSON.parse(localStorage.getItem('cv-hunt-album')!).sort()).toEqual(['guest', 'old']);
  });
  it('leaving a run behind stays that way on this device', async () => {
    use('pc'); setRun(run(1, 9, 'Old', true)); await syncNow();
    saveCareer(null); await syncNow(); expect(at()).toBeNull(); await syncNow(); expect(at()).toBeNull();
    setRun(run(2, 1)); await syncNow(); expect(cloudRun()).toEqual([2, 1]); expect(loadParked()).toEqual([]);
  });
  it('an offline device keeps everything and catches up later', async () => {
    use('pc'); setRun(run(1, 3)); localStorage.setItem('cv-street-best', '20'); await syncNow();
    h.offline = true; setRun(run(1, 4)); localStorage.setItem('cv-street-best', '25'); await syncNow();
    expect(at()).toEqual([1, 4]); expect(cloudRun()).toEqual([1, 3]);
    h.offline = false; await syncNow();
    expect(cloudRun()).toEqual([1, 4]); expect((h.cloud as ProgressBlob).storage['cv-street-best']).toBe('25');
  });
  it('carries a changed favourite or saved character over instead of undoing it', async () => {
    use('phone'); localStorage.setItem('cv-favorites', '{"a":1}'); localStorage.setItem('cv-theme', 'phone-look'); await syncNow();
    use('pc'); localStorage.setItem('cv-theme', 'pc-look'); await syncNow(); localStorage.setItem('cv-favorites', '{"a":2}'); await syncNow();
    use('phone'); await syncNow();
    expect(localStorage.getItem('cv-favorites')).toBe('{"a":2}');
    // Each device keeps its own app look, as before.
    expect(localStorage.getItem('cv-theme')).toBe('phone-look');
  });
});

describe('bringing back a backup', () => {
  it('returns what is missing and never lowers what is newer', async () => {
    use('pc'); setRun(run(1, 8)); localStorage.setItem('cv-street-best', '40'); localStorage.setItem('cv-hunt-album', '["b"]');
    h.backup = await packBackups({ 'cv-your-career': JSON.stringify(run(1, 3)), 'cv-street-best': '12', 'cv-hunt-album': '["a"]', 'cv-story-endings': '{"finished":2,"tiers":{}}' }, null);
    await restoreProgressBackup('day');
    expect(at()).toEqual([1, 8]); expect(localStorage.getItem('cv-street-best')).toBe('40');
    expect(JSON.parse(localStorage.getItem('cv-hunt-album')!).sort()).toEqual(['a', 'b']);
    expect(JSON.parse(localStorage.getItem('cv-story-endings')!)).toMatchObject({ finished: 2 });
    await expect(restoreProgressBackup('week')).rejects.toThrow('no longer there');
  });
  it('changes nothing when the backup is damaged', async () => {
    use('pc'); localStorage.setItem('cv-street-best', '40'); h.backup = '\\x1f8b00';
    await expect(restoreProgressBackup('day')).rejects.toThrow();
    expect(localStorage.getItem('cv-street-best')).toBe('40');
  });
});
