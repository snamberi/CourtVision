// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dexie from 'dexie';
import type { CareerMeta } from '../career/career';
import { mergeCareers, mergeStorage, type ProgressBlob } from '../cloud/merge';

/*
 * Up to three accounts on one device, end to end: the real sign-in library, sync, databases and storage, against a small
 * stand-in for the server. A "page load" is a fresh copy of the game's modules over the same device.
 */
const URL_ = 'https://accounts.test';
/** How everyone signs in here: with Google, Supabase's own email link, or our own one. accountsByEmail and accountsByOurLink run the signing in again with the other two. */
type Way = 'google' | 'supabase link' | 'our link';
const way: Way = (globalThis as { signInBy?: Way }).signInBy ?? 'google';
/** What doesn't depend on how someone signed in is checked once, with Google; the rest with all three. */
const once: (name: string, test: () => Promise<void>, ms?: number) => void = way === 'google' ? it : () => {};
const groupOnce: (name: string, tests: () => void) => void = way === 'google' ? describe : () => {};
interface Server { offline: boolean; saves: Record<string, ProgressBlob & { at: string }>; refresh: Map<string, string>; ended: string[]; uploads: { user: string; keys: string[] }[]; onUpload: (() => Promise<void> | void) | null; refuse: number; owner?: string }
let server: Server;
let serial = 0;
const jwt = (inside: object, tail: string) => `e30.${btoa(JSON.stringify(inside)).replace(/=/g, '')}.${tail}`;
const issue = (user: string, expired = false, session = `s${serial + 1}`) => {
  const refresh = `refresh-${user}-${++serial}`;
  server.refresh.set(refresh, user);
  return { access_token: jwt({ session_id: session, email: `${user}@x.test` }, `access-${user}-${serial}`), refresh_token: refresh, token_type: 'bearer', expires_in: expired ? -10 : 3600, expires_at: Math.floor(Date.now() / 1000) + (expired ? -10 : 3600),
    user: { id: user, email: `${user}@x.test`, aud: 'authenticated', role: 'authenticated', created_at: '2027-01-01T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: {} } };
};
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
const bearer = (init?: RequestInit) => /access-([a-z]+)-/.exec(new Headers(init?.headers).get('Authorization') ?? '')?.[1] ?? null;

async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input);
  // The database library tries a dropped read again for seconds; here it is told no at once.
  if (server.offline) { if (url.includes('/rest/')) return json({ message: 'offline' }, 500); throw new TypeError('Failed to fetch'); }
  const user = bearer(init);
  if (url.includes('grant_type=pkce')) {
    const body = JSON.parse(String(init!.body)) as { auth_code: string; code_verifier: string };
    if (!body.code_verifier) return json({ error_code: 'bad_code_verifier', msg: 'code verifier missing' }, 400);
    return json(issue(body.auth_code.replace('code-', '')));
  }
  if (url.includes('grant_type=refresh_token')) {
    const body = JSON.parse(String(init!.body)) as { refresh_token: string }, who = server.refresh.get(body.refresh_token);
    if (!who) return json({ error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }, 400);
    server.refresh.delete(body.refresh_token);
    return json(issue(who));
  }
  if (url.includes('/auth/v1/otp')) {
    // Any browser can finish the link, so no secret of this one goes along.
    expect(JSON.parse(String(init!.body))).toMatchObject({ create_user: true, code_challenge: null });
    expect(new URL(url).searchParams.get('redirect_to')).toBe(`${location.origin}/?signin=email`);
    return json({});
  }
  if (url.endsWith('/auth/v1/user')) return json(issue(user!).user);
  if (url.includes('/auth/v1/verify')) {
    const who = /^token-hash-of-([a-z]+)-/.exec((JSON.parse(String(init!.body)) as { token_hash: string }).token_hash)?.[1];
    return who ? json(issue(who)) : json({ error_code: 'otp_expired', msg: 'Email link is invalid or has expired' }, 403);
  }
  if (url.includes('/auth/v1/logout')) { server.ended.push(`${user}:${new URL(url).searchParams.get('scope')}`); return new Response(null, { status: 204 }); }
  if (url.includes('/rest/v1/progress')) {
    const asked = new URL(url).searchParams.get('user_id')?.replace('eq.', '');
    if (asked !== user) return json([]);
    const save = server.saves[user!];
    return json(save ? [{ updated_at: save.at, data: { version: 1, updatedAt: 1, storage: save.storage, careers: save.careers } }] : []);
  }
  if (url.includes('/rest/v1/profiles')) return json([{ id: user, username: `gm_${user}`, title: '', frame: '', icon: 'ball', color: 'cream', level: 3, xp: 0, stats: {}, role: server.owner === user ? 'owner' : null }]);
  if (url.endsWith('/api/sync')) {
    if (server.refuse > 0) { server.refuse--; return json({ error: 'Slow down.' }, 429); }
    const raw = init!.body as string | Uint8Array<ArrayBuffer>;
    const text = typeof raw === 'string' ? raw : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    const blob = JSON.parse(text) as ProgressBlob, prev = server.saves[user!];
    server.uploads.push({ user: user!, keys: Object.keys(blob.storage) });
    await server.onUpload?.();
    server.saves[user!] = { version: 1, updatedAt: 1, at: new Date(Date.now() + ++serial).toISOString(),
      storage: prev ? mergeStorage(blob.storage, prev.storage) : blob.storage, careers: prev ? mergeCareers(blob.careers as CareerMeta[], prev.careers as CareerMeta[]) : blob.careers } as Server['saves'][string];
    return json({});
  }
  return json([]);
}

// ---------------------------------------------------------------- page loads

const proto = Storage.prototype, native = { setItem: proto.setItem, removeItem: proto.removeItem, clear: proto.clear };
const listening: [EventTarget, string, EventListenerOrEventListenerObject][] = [];
const timers: ReturnType<typeof setInterval>[] = [];
type Page = Awaited<ReturnType<typeof load>>;
let page: Page;
function closePage() {
  for (const [t, e, f] of listening.splice(0)) t.removeEventListener(e, f);
  for (const t of timers.splice(0)) clearInterval(t);
  Object.assign(proto, native);
}
async function load(address = '/') {
  closePage();
  history.replaceState(null, '', address);
  vi.resetModules();
  const slots = await import('../cloud/accountSlots');
  const reload = vi.fn();
  slots.setReload(reload);
  const account = await import('../cloud/account'), sync = await import('../cloud/sync'), swap = await import('../cloud/accountSwitch');
  const saves = await import('../storage/saves'), careers = await import('../career/storage'), windows = await import('../cloud/signIn');
  const open = async () => { sync.startSync(); await account.startAccounts(); await sync.syncNow(); };
  return { slots, account, sync, swap, saves, careers, windows, reload, open };
}
/** Opens the game (with a sign-in that just came back, when given), following any change of account it leads to. */
async function visit(user?: string) {
  if (user && way !== 'google') {
    const x = issue(user);
    page = await load(way === 'our link' ? `/?token_hash=token-hash-of-${user}-0123456789` : `/?signin=email#access_token=${x.access_token}&expires_in=3600&refresh_token=${x.refresh_token}&sb=&token_type=bearer&type=magiclink`);
    await page.open();
    expect(location.href).not.toMatch(/token|signin/);
    // What the button in the window does (accountsUI.test.tsx presses the real one).
    const done = await page.swap.finishEmailLink();
    if (done.problem) page.account.setAuthError(done.problem);
    else if (!done.moving) { await page.account.restoreSession(); await page.sync.syncNow(); }
  } else {
    page = await load(user ? `/?code=code-${user}` : '/');
    await page.open();
  }
  if (page.reload.mock.calls.length) { page = await load(); await page.open(); }
  return page;
}
async function signIn(user: string) {
  if (way === 'google') {
    // The page is left for Google with a secret kept for the way back.
    vi.spyOn(console, 'error').mockImplementation(() => {}); // the test browser can't follow the way there
    // The library may still be clearing away a sign-in that just ended, its secrets included. No player is that quick.
    await new Promise(r => setTimeout(r, 0));
    await page.account.signInWith('google');
    expect(Object.keys(localStorage).some(k => k.endsWith('code-verifier') || k.includes('-flows-'))).toBe(true);
  } else await page.account.signInWithEmail(`${user}@x.test`);
  return visit(user);
}
async function switchTo(user: string) {
  const slot = page.slots.slotOf(user);
  expect(slot).not.toBeNull();
  const problem = await page.swap.switchAccount(slot!);
  if (problem) return problem;
  expect(page.reload).toHaveBeenCalledTimes(1);
  page = await load(); await page.open();
  return null;
}
const album = () => (JSON.parse(localStorage.getItem('cv-hunt-album') ?? '[]') as string[]).sort();
const play = (...x: string[]) => localStorage.setItem('cv-hunt-album', JSON.stringify([...album(), ...x]));
const online = (user: string) => (JSON.parse(server.saves[user]?.storage['cv-hunt-album'] ?? '[]') as string[]).sort();
const career = (id: string, status = 'active') => ({ id, name: id, status, updatedAt: 1 }) as unknown as CareerMeta;
const me = () => page.account.getAccount().userId;

beforeEach(() => {
  closePage(); localStorage.clear(); sessionStorage.clear();
globalThis.indexedDB = new IDBFactory(); Dexie.dependencies.indexedDB = indexedDB;
  server = { offline: false, saves: {}, refresh: new Map(), ended: [], uploads: [], onUpload: null, refuse: 0 };
  vi.stubEnv('VITE_SUPABASE_URL', URL_); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key');
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => !server.offline);
  vi.stubGlobal('fetch', vi.fn(answer)); vi.stubGlobal('BroadcastChannel', undefined);
  for (const target of [window, document] as EventTarget[]) {
    const add = target.addEventListener.bind(target);
    vi.spyOn(target, 'addEventListener').mockImplementation((e: string, f: EventListenerOrEventListenerObject | null, o?: AddEventListenerOptions | boolean) => { if (f) listening.push([target, e, f]); add(e, f, o); });
  }
  const every = window.setInterval.bind(window);
  vi.spyOn(window, 'setInterval').mockImplementation(((f: () => void, ms: number) => { const t = every(f, ms); timers.push(t as unknown as ReturnType<typeof setInterval>); return t; }) as typeof window.setInterval);
});
afterEach(() => { closePage(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('three accounts on one device', () => {
  it('keeps each one\'s progress, careers and sign-in apart, back and forth', async () => {
    await visit();
    play('guest'); await page.careers.restoreCareers({ metas: [career('a-career')], worlds: [] });
    await signIn('ann');
    expect(me()).toBe('ann'); expect(album()).toEqual(['guest']); expect(online('ann')).toEqual(['guest']);
    play('ann-2');

    await signIn('bob');
    expect(me()).toBe('bob'); expect(page.slots.pageSlot).toBe(1);
    expect(album()).toEqual([]); expect(await page.careers.listCareers()).toEqual([]);
    play('bob-1'); await page.careers.restoreCareers({ metas: [career('b-career')], worlds: [] });

    expect(await switchTo('ann')).toBeNull();
    expect(me()).toBe('ann'); expect(album()).toEqual(['ann-2', 'guest']);
    expect((await page.careers.listCareers()).map(c => c.id)).toEqual(['a-career']);
    expect(online('bob')).toEqual(['bob-1']); expect(online('ann')).toEqual(['ann-2', 'guest']);

    await signIn('cat'); play('cat-1');
    expect(await switchTo('bob')).toBeNull();
    expect(album()).toEqual(['bob-1']); expect((await page.careers.listCareers()).map(c => c.id)).toEqual(['b-career']);
    expect(await switchTo('ann')).toBeNull(); expect(album()).toEqual(['ann-2', 'guest']);
    expect(await switchTo('cat')).toBeNull(); expect(album()).toEqual(['cat-1']);
    // No account's progress was ever sent to another, and nobody had to sign in twice.
    expect(online('ann')).toEqual(['ann-2', 'guest']); expect(online('bob')).toEqual(['bob-1']); expect(online('cat')).toEqual(['cat-1']);
    expect(server.ended).toEqual([]);
    expect(page.swap.savedAccounts().map(a => [a.account.name, a.current, a.signedIn])).toEqual([['gm_cat', true, true], ['gm_ann', false, true], ['gm_bob', false, true]]);
  }, 20_000);

  once('keeps leagues in the account that made them', async () => {
    const { generateFullLeague } = await import('../simulation/leagueGenerator');
    const { league, extras } = generateFullLeague(3, 4, 10, 4, '2026', { priorSeasons: false });
    await visit(); await signIn('ann');
    const id = await page.saves.createSave('Ann\'s league', league, extras, null);
    await signIn('bob');
    expect(await page.saves.listSaves()).toEqual([]); expect(await page.saves.getSave(id)).toBeNull();
    await page.saves.createSave('Bob\'s league', league, extras, null);
    await switchTo('ann');
    expect((await page.saves.listSaves()).map(s => s.name)).toEqual(['Ann\'s league']);
    expect(page.slots.readRegistry().slots[1]).toMatchObject({ user: 'bob', leagues: 1, careers: 0, unsynced: false });
  }, 20_000);

  once('the way to the Dev Panel follows the owner\'s account, also offline', async () => {
    const shown = async () => {
      const [{ DevShortcut }, { renderToStaticMarkup }, { createElement }] = await Promise.all([import('../components/cloud/DevShortcut'), import('react-dom/server'), import('react')]);
      return renderToStaticMarkup(createElement(DevShortcut)).includes('href="/dev"');
    };
    server.owner = 'ann';
    await visit(); expect(await shown()).toBe(false);
    await signIn('ann'); expect(await shown()).toBe(true);
    await signIn('bob'); expect(me()).toBe('bob'); expect(await shown()).toBe(false);
    expect(await switchTo('ann')).toBeNull(); expect(await shown()).toBe(true);
    server.offline = true;
    expect(await switchTo('bob')).toBeNull(); expect(await shown()).toBe(false);
    expect(await switchTo('ann')).toBeNull(); expect(await shown()).toBe(true);
    server.offline = false;
    await visit(); await page.account.signOut(); expect(await shown()).toBe(false);
    await visit(); expect(await shown()).toBe(false);
  }, 20_000);

  once('settings of the device stay the same for everyone', async () => {
    await visit(); await signIn('ann');
    localStorage.setItem('cv-text-size', 'large'); localStorage.setItem('cv-age-13-ok', '1'); localStorage.setItem('courtvision:theme', 'x');
    await signIn('bob');
    expect(localStorage.getItem('cv-text-size')).toBe('large'); expect(localStorage.getItem('cv-age-13-ok')).toBe('1');
  }, 20_000);

  it('takes no fourth one, and ends the sign-in it was asked to add', async () => {
    await visit(); await signIn('ann'); await signIn('bob'); await signIn('cat'); play('cat-1');
    expect(page.swap.roomForMore()).toBe(false); expect(await page.swap.readyToAdd()).toMatch(/up to 3 accounts/);
    await signIn('dan');
    expect(me()).toBe('cat'); expect(album()).toEqual(['cat-1']);
    expect(page.account.getAuthError()).toMatch(/already keeps 3 accounts/);
    expect(Object.values(page.slots.readRegistry().slots).map(a => a!.user)).toEqual(['ann', 'bob', 'cat']);
    expect(server.ended).toEqual(['dan:local']);
  }, 20_000);

  it('signing in with one that is already saved opens it, and doesn\'t save it twice', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await signIn('bob'); play('bob-1');
    await signIn('ann');
    expect(me()).toBe('ann'); expect(page.slots.pageSlot).toBe(0); expect(album()).toEqual(['ann-1']);
    await signIn('ann');
    expect(me()).toBe('ann'); expect(page.swap.accountCount()).toBe(2); expect(album()).toEqual(['ann-1']);
  }, 20_000);
});

groupOnce('progress that has not synced', () => {
  it('switches offline, keeps what wasn\'t sent and sends it from the right account later', async () => {
    await visit(); await signIn('ann'); await signIn('bob');
    server.offline = true; play('bob-offline');
    expect(await switchTo('ann')).toBeNull();
    expect(page.swap.savedAccounts().find(a => a.account.user === 'bob')!.account.unsynced).toBe(true);
    expect(page.swap.takeNote()?.text).toMatch(/couldn't sync/);
    expect(album()).toEqual([]); play('ann-offline');
    expect(await switchTo('bob')).toBeNull(); expect(album()).toEqual(['bob-offline']);
    server.offline = false; await page.sync.syncNow(true);
    expect(online('bob')).toEqual(['bob-offline']);
    await switchTo('ann');
    expect(album()).toEqual(['ann-offline']); expect(online('ann')).toEqual(['ann-offline']); expect(online('bob')).toEqual(['bob-offline']);
  }, 20_000);

  it('waits for a sync already on its way, and a late answer reaches nobody else', async () => {
    await visit(); await signIn('ann'); await signIn('bob');
    play('bob-1');
    let release = () => {}; const held = new Promise<void>(r => { release = r; });
    server.onUpload = () => held;
    const running = page.sync.syncNow();
    await vi.waitFor(() => expect(server.uploads.at(-1)?.user).toBe('bob'));
    play('bob-2');
    const leaving = page.swap.switchAccount(0);
    setTimeout(() => { server.onUpload = null; release(); }, 50);
    expect(await leaving).toBeNull(); await running;
    expect(online('bob')).toEqual(['bob-1', 'bob-2']);
    page = await load(); await page.open();
    expect(me()).toBe('ann'); expect(album()).toEqual([]); expect(online('ann')).toEqual([]);
  }, 20_000);

  it('a sync that never answers doesn\'t hold the player back, and its page can\'t write into the next account', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await page.sync.syncNow(); await signIn('bob'); play('bob-1');
    let release = () => {}; server.onUpload = () => new Promise<void>(r => { release = r; });
    const old = page, running = old.sync.syncNow();
    await vi.waitFor(() => expect(server.uploads.at(-1)?.user).toBe('bob'));
    vi.spyOn(old.sync, 'syncToLeave');
    // The wait has a limit of 12 seconds; here the move itself is what matters.
    await old.slots.moveTo(0);
    release(); server.onUpload = null; await running;
    localStorage.setItem('cv-hunt-album', '["late"]'); // the old page is frozen
    expect(album()).toEqual(['ann-1']);
    page = await load(); await page.open();
    expect(me()).toBe('ann'); expect(album()).toEqual(['ann-1']); expect(online('ann')).toEqual(['ann-1']);
  }, 20_000);

  it('a busy server is asked again before leaving', { tags: 'long' }, async () => {
    await visit(); await signIn('ann'); await signIn('bob'); play('bob-1'); server.refuse = 1;
    expect(await switchTo('ann')).toBeNull();
    expect(online('bob')).toEqual(['bob-1']);
    expect(page.swap.savedAccounts().find(a => a.account.user === 'bob')!.account.unsynced).toBe(false);
  });

  it('doesn\'t leave when a league can\'t be saved, or when the browser can\'t store the progress', async () => {
    await visit(); await signIn('ann'); await signIn('bob'); play('bob-1');
    const stop = (e: Event) => { (e as CustomEvent<Promise<unknown>[]>).detail.push(Promise.reject(new Error('your league could not be saved.'))); };
    window.addEventListener(page.swap.LEAVING_EVENT, stop);
    expect(await page.swap.switchAccount(0)).toMatch(/league could not be saved.*Nothing was changed/);
    window.removeEventListener(page.swap.LEAVING_EVENT, stop);
    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => { throw new Error('storage is full'); });
    expect(await page.swap.switchAccount(0)).toMatch(/storage is full/);
    open.mockRestore();
    expect(page.reload).not.toHaveBeenCalled(); expect(page.slots.pageIsCurrent()).toBe(true);
    play('bob-2'); expect(album()).toEqual(['bob-1', 'bob-2']); // still playable
    expect(await switchTo('ann')).toBeNull(); expect(online('bob')).toEqual(['bob-1', 'bob-2']);
  }, 20_000);
});

describe('a change of account that is cut off', () => {
  it('is finished when the game opens again', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await signIn('bob'); play('bob-1'); localStorage.setItem('cv-only-bob', '1');
    await page.swap.saveEverything();
    // What moveTo leaves behind when it stops halfway: both put away, the mark set, storage half changed.
    await page.slots.moveTo(0);
    page.slots.unfreezePage();
    const r = page.slots.readRegistry();
    localStorage.setItem(page.slots.REGISTRY_KEY, JSON.stringify({ ...r, active: 1, epoch: r.epoch - 1, moving: { from: 1, to: 0 } }));
    localStorage.setItem('cv-only-bob', '1'); localStorage.removeItem('cv-hunt-album');

    page = await load();
    expect(page.slots.moveUnfinished()).toBe(true); expect(page.slots.pageIsCurrent()).toBe(false);
    await page.slots.finishMove(); expect(page.reload).toHaveBeenCalledTimes(1);
    page = await load(); await page.open();
    expect(page.slots.moveUnfinished()).toBe(false); expect(me()).toBe('ann');
    expect(album()).toEqual(['ann-1']); expect(localStorage.getItem('cv-only-bob')).toBeNull();
    await switchTo('bob'); expect(album()).toEqual(['bob-1']); expect(localStorage.getItem('cv-only-bob')).toBe('1');
  }, 20_000);

  once('loses nothing whichever write it dies at', async () => {
    await visit(); await signIn('ann'); play('ann-1'); localStorage.setItem('cv-only-ann', 'a'); await signIn('bob'); play('bob-1'); localStorage.setItem('cv-only-bob', 'b');
    const own = () => ({ album: album(), ann: localStorage.getItem('cv-only-ann'), bob: localStorage.getItem('cv-only-bob') });
    const ann = { album: ['ann-1'], ann: 'a', bob: null }, bob = { album: ['bob-1'], ann: null, bob: 'b' };
    let finished = 0, died = 0;
    for (let n = 0; finished < 1; n++) {
      expect(n).toBeLessThan(200);
      closePage();
      // The phone dies: from the n-th write on, nothing reaches the storage any more.
      let left = Infinity;
      const dead = () => { if (left <= 0) throw new Error('dead'); left--; };
      proto.setItem = function (k: string, v: string) { dead(); native.setItem.call(this, k, v); };
      proto.removeItem = function (k: string) { dead(); native.removeItem.call(this, k); };
      vi.resetModules();
      let slots = await import('../cloud/accountSlots'); slots.setReload(vi.fn());
      expect(slots.pageSlot).toBe(1); expect(own()).toEqual(bob);
      left = n;
      const moved = await slots.moveTo(0).then(() => true, () => false);
      if (moved) finished++; else died++;
      // The next visits: finish what was cut off, then look at both accounts.
      for (let visits = 0; visits < 3; visits++) {
        closePage(); vi.resetModules(); slots = await import('../cloud/accountSlots'); slots.setReload(vi.fn());
        if (!slots.moveUnfinished()) break;
        await slots.finishMove();
      }
      expect(slots.moveUnfinished()).toBe(false);
      expect(own(), `died at write ${n}`).toEqual(slots.pageSlot === 0 ? ann : bob);
      if (slots.pageSlot === 1) continue;
      await slots.moveTo(1); closePage();
      expect(own(), `back after write ${n}`).toEqual(bob);
    }
    expect(died).toBeGreaterThan(5);
  }, 20_000);

  once('two accounts that only fit in storage one at a time still switch', async () => {
    await visit(); await signIn('ann'); await signIn('bob');
    const big = 'x'.repeat(30_000);
    closePage();
    const room = 45_000;
    proto.setItem = function (k: string, v: string) {
      let used = 0; for (let i = 0; i < localStorage.length; i++) { const x = localStorage.key(i)!; if (x !== k) used += x.length + localStorage.getItem(x)!.length; }
      if (used + k.length + v.length > room) throw new DOMException('full', 'QuotaExceededError');
      native.setItem.call(this, k, v);
    };
    const limited = proto.setItem;
    const fresh = async () => { proto.setItem = limited; proto.removeItem = native.removeItem; vi.resetModules(); const x = await import('../cloud/accountSlots'); x.setReload(vi.fn()); return x; };
    let slots = await fresh(); localStorage.setItem('cv-z-bob', big); await slots.moveTo(0);
    slots = await fresh(); expect(localStorage.getItem('cv-z-bob')).toBeNull(); localStorage.setItem('cv-a-ann', big); await slots.moveTo(1);
    slots = await fresh(); expect(localStorage.getItem('cv-z-bob')).toBe(big); expect(localStorage.getItem('cv-a-ann')).toBeNull(); await slots.moveTo(0);
    slots = await fresh(); expect(localStorage.getItem('cv-a-ann')).toBe(big); expect(localStorage.getItem('cv-z-bob')).toBeNull();
  }, 20_000);

  once('goes back when the other account doesn\'t fit', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await signIn('bob'); play('bob-1');
    closePage();
    let full = false;
    proto.setItem = function (k: string, v: string) { if (full && v.includes('ann-1')) throw new DOMException('full', 'QuotaExceededError'); native.setItem.call(this, k, v); };
    vi.resetModules();
    const slots = await import('../cloud/accountSlots'); slots.setReload(vi.fn());
    full = true;
    await expect(slots.moveTo(0)).rejects.toThrow(/full/);
    full = false;
    expect(album()).toEqual(['bob-1']); expect(slots.pageIsCurrent()).toBe(true); expect(slots.moveUnfinished()).toBe(false);
  }, 20_000);

  once('another open tab reloads as soon as the account changes, and stops writing', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await signIn('bob');
    const saved = vi.fn(async () => {});
    page.slots.watchAccount(saved);
    const r = page.slots.readRegistry();
    localStorage.setItem(page.slots.REGISTRY_KEY, JSON.stringify({ ...r, active: 0, epoch: r.epoch + 1 }));
    window.dispatchEvent(new StorageEvent('storage', { key: page.slots.REGISTRY_KEY }));
    await vi.waitFor(() => expect(page.reload).toHaveBeenCalledTimes(1));
    expect(saved).toHaveBeenCalledTimes(1);
    localStorage.setItem('cv-hunt-album', '["late"]'); expect(album()).not.toContain('late');
    const uploads = server.uploads.length; await page.sync.syncNow(true); expect(server.uploads).toHaveLength(uploads);
  }, 20_000);
});

describe('signing out and coming back', () => {
  once('signs out here only, keeps the progress, and leaves the other accounts signed in', async () => {
    await visit(); await signIn('ann'); await signIn('bob'); play('bob-1');
    expect(await page.account.signOut()).toBe(true);
    expect(server.ended).toEqual(['bob:local']); expect(online('bob')).toEqual(['bob-1']);
    expect(page.account.getAccount().status).toBe('signedOut'); expect(album()).toEqual(['bob-1']);
    play('bob-guest'); // still played, signed out
    await visit(); expect(me()).toBeNull(); expect(page.account.getAccount().expired).toBeFalsy();
    expect(await switchTo('ann')).toBeNull(); expect(me()).toBe('ann'); expect(album()).toEqual([]);
    expect(page.swap.savedAccounts().find(a => a.account.user === 'bob')).toMatchObject({ signedIn: false });
    await switchTo('bob'); expect(me()).toBeNull(); expect(page.swap.takeNote()).toMatchObject({ open: 'signin' });
    await signIn('bob'); expect(me()).toBe('bob'); expect(online('bob')).toEqual(['bob-1', 'bob-guest']);
  }, 20_000);

  once('says so when the last sync didn\'t get through, and signs out all the same', async () => {
    await visit(); await signIn('ann'); server.offline = true; play('ann-1');
    expect(await page.account.signOut()).toBe(false);
    expect(page.slots.hasSignIn(0)).toBe(false); expect(page.slots.readRegistry().slots[0]).toMatchObject({ user: 'ann', unsynced: true }); expect(album()).toEqual(['ann-1']);
  }, 20_000);

  it('after signing out, another account gets a place of its own instead of the first one\'s progress', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await page.account.signOut();
    await signIn('bob');
    expect(me()).toBe('bob'); expect(album()).toEqual([]); expect(online('bob')).toEqual([]);
    await switchTo('ann'); expect(album()).toEqual(['ann-1']);
  }, 20_000);

  it('a saved sign-in that has ended asks for that account again and drops nothing', async () => {
    await visit(); await signIn('ann'); await signIn('bob'); server.offline = true; play('bob-1'); await switchTo('ann'); server.offline = false;
    server.refresh.clear();
    localStorage.setItem('courtvision-auth-1', JSON.stringify({ ...issue('bob', true), refresh_token: 'gone' }));
    await switchTo('bob');
    expect(me()).toBeNull(); expect(page.account.getAccount()).toMatchObject({ status: 'signedOut', expired: true, waiting: false });
    expect(album()).toEqual(['bob-1']);
    await signIn('bob'); expect(me()).toBe('bob'); expect(online('bob')).toEqual(['bob-1']);
  }, 20_000);

  once('offline with a sign-in that has run out: it waits, and nothing is asked', async () => {
    await visit(); await signIn('ann'); play('ann-1');
    localStorage.setItem('courtvision-auth', JSON.stringify(issue('ann', true)));
    server.offline = true;
    page = await load(); const opening = page.open();
    await vi.waitFor(() => expect(page.account.getAccount().waiting).toBe(true));
    expect(page.account.getAccount()).toMatchObject({ status: 'signedOut', waiting: true }); expect(page.slots.hasSignIn(0)).toBe(true);
    expect(album()).toEqual(['ann-1']);
    server.offline = false; await opening; // the library's own next try
    expect(me()).toBe('ann'); expect(page.account.getAccount().waiting).toBe(false);
  }, 20_000);

  once('a sign-in that ends while the game is open says so, but signing out yourself doesn\'t', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await page.sync.syncNow();
    const client = await page.account.supa(), stored = JSON.parse(localStorage.getItem('courtvision-auth')!) as { refresh_token: string };
    server.refresh.delete(stored.refresh_token);
    localStorage.setItem('courtvision-auth', JSON.stringify({ ...stored, expires_at: 1 })); // its hour is over
    await client.auth.getSession();
    await vi.waitFor(() => expect(page.account.getAccount()).toMatchObject({ status: 'signedOut', expired: true })); expect(album()).toEqual(['ann-1']);
    await signIn('ann'); expect(page.account.getAccount().expired).toBe(false);
    await page.account.signOut(); expect(page.account.getAccount()).toMatchObject({ status: 'signedOut' }); expect(page.account.getAccount().expired).toBeFalsy();
  }, 20_000);

  it('a sign-in finished in another tab counts in this one', async () => {
    await visit();
    const s = JSON.stringify(issue('ann'));
    localStorage.setItem('courtvision-auth', s);
    window.dispatchEvent(new StorageEvent('storage', { key: 'courtvision-auth', newValue: s }));
    await vi.waitFor(() => expect(me()).toBe('ann'));
  }, 20_000);
});

describe('taking an account off the device', () => {
  once('one that isn\'t in use: its sign-in ends and only its things go', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await signIn('bob'); play('bob-1'); await page.careers.restoreCareers({ metas: [career('b')], worlds: [] }); await switchTo('ann');
    expect(await page.swap.removeAccount(1)).toBeNull();
    expect(server.ended).toEqual(['bob:local']); expect(page.slots.hasSignIn(1)).toBe(false);
    expect(page.swap.savedAccounts().map(a => a.account.user)).toEqual(['ann']); expect(album()).toEqual(['ann-1']); expect(me()).toBe('ann');
    await vi.waitFor(async () => { await page.slots.emptyTrash(); expect(page.slots.readRegistry().trash).toBeUndefined(); });
    expect((await indexedDB.databases()).map(d => d.name).filter(n => n!.endsWith('@1'))).toEqual([]);
    expect(online('bob')).toEqual(['bob-1']); // the account itself keeps everything
    await signIn('bob'); expect(album()).toEqual(['bob-1']);
  }, 20_000);

  it('the one in use: the next account opens, or a fresh start when there is none', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await signIn('bob'); play('bob-1');
    expect(await page.swap.removeAccount(1)).toBeNull();
    page = await load(); await page.open();
    expect(me()).toBe('ann'); expect(album()).toEqual(['ann-1']); expect(online('bob')).toEqual(['bob-1']);
    expect(await page.swap.removeAccount(0)).toBeNull();
    page = await load(); await page.open();
    expect(me()).toBeNull(); expect(album()).toEqual([]); expect(page.swap.savedAccounts()).toEqual([]); expect(page.slots.slotOwner()).toBeNull();
    play('new-guest'); await signIn('cat'); expect(album()).toEqual(['new-guest']); expect(page.swap.accountCount()).toBe(1);
  }, 20_000);
});

once('an account in use that can\'t sync stays, unless the player says to lose what hasn\'t', async () => {
  await visit(); await signIn('ann'); await signIn('bob'); server.offline = true; play('bob-offline');
  expect(await page.swap.removeAccount(1)).toBe(page.swap.UNSYNCED);
  expect(me()).toBe('bob'); expect(album()).toEqual(['bob-offline']); expect(page.reload).not.toHaveBeenCalled();
  expect(await page.swap.removeAccount(1, true)).toBeNull(); expect(page.reload).toHaveBeenCalledTimes(1);
}, 20_000);

groupOnce('a device from before this update', () => {
  it('signed in: carries on with the same names, and asks for nothing', async () => {
    localStorage.setItem('courtvision-auth', JSON.stringify(issue('ann'))); localStorage.setItem('cv-cloud-owner', 'ann'); play('old');
    await visit();
    expect(me()).toBe('ann'); expect(album()).toEqual(['old']); expect(page.slots.pageSlot).toBe(0); expect(page.slots.dbName('courtvision-saves')).toBe('courtvision-saves');
    expect(page.slots.readRegistry().slots[0]).toMatchObject({ user: 'ann', name: 'gm_ann' });
  }, 20_000);
  it('signed out, with another account\'s progress on it: that progress stays that account\'s', async () => {
    localStorage.setItem('cv-cloud-owner', 'ann'); play('ann-old');
    await visit(); await signIn('bob');
    expect(me()).toBe('bob'); expect(album()).toEqual([]);
    await switchTo('ann'); expect(album()).toEqual(['ann-old']); expect(me()).toBeNull();
  }, 20_000);
  it('a tab of the old version that signs someone else in doesn\'t mix the two', async () => {
    await visit(); await signIn('ann'); play('ann-1'); await page.sync.syncNow();
    localStorage.setItem('courtvision-auth', JSON.stringify(issue('bob'))); localStorage.setItem('cv-cloud-owner', 'bob'); localStorage.setItem('cv-hunt-album', '["bob-old-tab"]');
    server.saves.bob = { version: 1, updatedAt: 1, at: new Date().toISOString(), storage: { 'cv-hunt-album': '["bob-old-tab"]' }, careers: [] } as unknown as Server['saves'][string];
    await visit();
    expect(me()).toBe('bob'); expect(page.slots.pageSlot).toBe(1); expect(album()).toEqual(['bob-old-tab']);
    await switchTo('ann'); expect(me()).toBeNull(); await signIn('ann');
    expect(album()).toEqual(['ann-1']); expect(online('ann')).toEqual(['ann-1']); expect(online('bob')).toEqual(['bob-old-tab']);
  }, 20_000);
  it('a guest plays on without any of this', async () => {
    await visit(); play('g'); await visit();
    expect(me()).toBeNull(); expect(album()).toEqual(['g']); expect(localStorage.getItem(page.slots.REGISTRY_KEY)).toBeNull(); expect(server.uploads).toEqual([]);
  }, 20_000);
});

once('names every browser database through its account\'s slot, and no worker opens one', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { ACCOUNT_DBS } = await import('../cloud/accountSlots');
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f) && !f.startsWith('tests'));
  const named = new Set<string>();
  for (const f of files) {
    const text = readFileSync(`src/${f}`, 'utf8');
    for (const [, base] of text.matchAll(/dbName\('([^']+)'\)/g)) named.add(base);
    if (f.endsWith('accountSlots.ts')) continue;
    // A name written straight into a Dexie or IndexedDB call would be shared by every account.
    expect(text, f).not.toMatch(/new Dexie\(\s*['"`]|indexedDB\.open\(\s*['"`]|extends Dexie[\s\S]{0,400}super\(\s*['"`]/);
    if (f.startsWith('workers')) expect(text, f).not.toMatch(/storage\/|indexedDB|Dexie/);
  }
  expect([...named].sort()).toEqual([...ACCOUNT_DBS].sort());
});
