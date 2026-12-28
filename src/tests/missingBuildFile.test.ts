// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * For a few seconds after an update the host can answer "missing" for a new build file, and the browser keeps that
 * answer for a year (the /assets/ header). The game must ask again instead of staying blank.
 */
const SITE = 'https://x.test';
type Kind = 'script' | 'missing';
const answer = (kind: Kind, url: string) => {
  const res = kind === 'script' ? new Response('export{}', { headers: { 'content-type': 'text/javascript' } }) : new Response('<h1>Not found</h1>', { status: 404, headers: { 'content-type': 'text/html' } });
  Object.defineProperties(res, { type: { value: 'basic' }, url: { value: url } });
  const clone = res.clone.bind(res);
  res.clone = () => Object.defineProperties(clone(), { type: { value: 'basic' } }) as Response;
  return res;
};

/** The worker with a browser cache that holds a "missing" answer and a server that has the file (or not). */
function worker(server: Kind | 'offline', kept: Kind | null) {
  const handlers: Record<string, (e: unknown) => void> = {}, stored = new Map<string, Response>(), asked: string[] = [];
  const cache = { put: async (r: Request, res: Response) => { stored.set(r.url, res); }, keys: async () => [], delete: async () => true };
  const caches = { open: async () => cache, match: async (r: Request) => stored.get(r.url)?.clone(), keys: async () => [], delete: async () => true };
  const fetchFile = async (r: Request) => {
    asked.push(r.cache);
    if (kept && r.cache === 'default') return answer(kept, r.url);
    if (server === 'offline') throw new TypeError('offline');
    return answer(server, r.url);
  };
  const self = { addEventListener: (n: string, f: (e: unknown) => void) => { handlers[n] = f; }, location: { origin: SITE }, skipWaiting: () => {}, clients: {} };
  const source = readFileSync('scripts/sw.template.js', 'utf8').replace('__SHELL__', '[]');
  new Function('self', 'caches', 'fetch', source)(self, caches, fetchFile);
  const open = (path: string) => new Promise<Response>((res, rej) => handlers.fetch({ request: new Request(SITE + path), respondWith: (p: Promise<Response>) => p.then(res, rej) }));
  return { open, stored, asked };
}

describe('a build file the host did not have yet', () => {
  it('is asked for again past the browser cache, and the good copy is kept', async () => {
    const w = worker('script', 'missing'), res = await w.open('/assets/friends-1.js');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('export{}');
    expect(w.asked).toEqual(['default', 'reload']);
    await vi.waitFor(() => expect(w.stored.size).toBe(1));
    await w.open('/assets/friends-1.js');
    expect(w.asked).toHaveLength(2);
  });
  it('is asked for once when it is there', async () => {
    const w = worker('script', null);
    expect((await w.open('/assets/friends-1.js')).status).toBe(200);
    expect(w.asked).toEqual(['default']);
  });
  it('never keeps a missing answer, and tries again next time', async () => {
    const w = worker('missing', 'missing');
    expect((await w.open('/assets/friends-1.js')).status).toBe(404);
    expect(w.stored.size).toBe(0);
    await w.open('/assets/friends-1.js');
    expect(w.asked).toEqual(['default', 'reload', 'default', 'reload']);
  });
  it('answers with what it has when the second try finds no connection', async () => {
    expect((await worker('offline', 'missing').open('/assets/friends-1.js')).status).toBe(404);
  });
});

describe('the page when a file it starts with did not load', () => {
  const html = readFileSync('index.html', 'utf8'), code = /<script>\s*(addEventListener\('error'[\s\S]*?)<\/script>/.exec(html)![1];
  const ENTRY = `${SITE}/assets/index-1.js`, DEEP = `${SITE}/assets/friends-1.js`;
  /** `missing(n)`: which files the server still lacks at the n-th round of asking. */
  function page(missing: (round: number) => string[] = () => [], storage: Map<string, string> | null = new Map()) {
    document.body.innerHTML = '<div id="root"></div>';
    let fire: (e: unknown) => void = () => {}, round = 0;
    const reload = vi.fn(), asked: string[] = [];
    const sessionStorage = { getItem: (k: string) => { if (!storage) throw new Error('blocked'); return storage.get(k) ?? null; }, setItem: (k: string, v: string) => { storage!.set(k, v); } };
    const fetchFile = async (u: string, o: RequestInit) => { expect(o.cache).toBe('reload'); if (u === ENTRY) round += 1; asked.push(u); return { ok: !missing(round).includes(u) }; };
    const performance = { getEntriesByType: () => [ENTRY, DEEP, `${SITE}/assets/index-1.css`, 'https://other.test/assets/a.js'].map(name => ({ name })) };
    new Function('addEventListener', 'sessionStorage', 'location', 'fetch', 'performance', code)((_n: string, f: typeof fire, capture: boolean) => { expect(capture).toBe(true); fire = f; },
      sessionStorage, { reload, origin: SITE }, fetchFile, performance);
    return { fire: (tagName = 'SCRIPT', type = 'module') => fire({ target: { tagName, type, src: ENTRY } }), reload, asked, text: () => document.getElementById('root')!.textContent };
  }
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('says so, asks for the files again past the browser cache, and opens again', async () => {
    const p = page();
    p.fire();
    expect(p.text()).toContain('Getting the newest version');
    await vi.advanceTimersByTimeAsync(1100);
    expect(p.asked).toEqual([ENTRY, DEEP]);
    expect(p.reload).toHaveBeenCalledTimes(1);
  });
  it('waits until the server has every file before it opens again', async () => {
    const p = page(round => (round < 3 ? [DEEP] : []));
    p.fire();
    await vi.advanceTimersByTimeAsync(3200);
    expect(p.reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(p.reload).toHaveBeenCalledTimes(1);
  });
  it('opens again anyway when the page itself names files that are gone', async () => {
    const p = page(() => [ENTRY]);
    p.fire();
    await vi.advanceTimersByTimeAsync(16_000);
    expect(p.reload).toHaveBeenCalledTimes(1);
  });
  it('never loops: after five openings in three minutes it leaves a button', async () => {
    const storage = new Map<string, string>();
    for (let i = 0; i < 5; i++) { const p = page(() => [], storage); p.fire(); await vi.advanceTimersByTimeAsync(1100); expect(p.reload).toHaveBeenCalledTimes(1); }
    const p = page(() => [], storage);
    p.fire();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(p.reload).not.toHaveBeenCalled();
    document.querySelector('button')!.click();
    expect(p.reload).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(180_000);
    const later = page(() => [], storage);
    later.fire();
    await vi.advanceTimersByTimeAsync(1100);
    expect(later.reload).toHaveBeenCalledTimes(1);
  });
  it('leaves other errors alone, and only shows the button when storage is blocked', async () => {
    const p = page();
    p.fire('IMG', ''); p.fire('SCRIPT', 'text/javascript');
    expect(p.text()).toBe('');
    const blocked = page(() => [], null);
    blocked.fire();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(p.reload).not.toHaveBeenCalled();
    expect(blocked.reload).not.toHaveBeenCalled();
    expect(blocked.text()).toContain('Try again');
  });
  it('is not part of the Windows edition', () => {
    expect(html.indexOf("addEventListener('error'")).toBeGreaterThan(html.indexOf('<!-- PWA -->'));
    expect(html.indexOf("addEventListener('error'")).toBeLessThan(html.indexOf('<!-- /PWA -->'));
  });
});
