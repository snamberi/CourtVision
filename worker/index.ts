import { handlePush, dispatchPush, pushEnv } from '../server/push';
import { handleSync } from '../server/sync';
import { handlePvp } from '../server/pvp';
import { supaEnv, json } from '../server/supabase';
import { packIdleSaves } from '../server/saves';
import { handleHealth } from '../server/health';
import { handleSocial } from '../server/social';
import { handleAwards } from '../server/awards';
import { handleLogin } from '../server/login';
import { BUILD_ENV, BUILD_INFO } from './buildEnv.generated';

/*
 * Court Vision as a Cloudflare Worker (wrangler.jsonc): the built game is served as static assets, and this script
 * answers only /api/* (run_worker_first), with the same handlers as the Vercel and Pages functions. Settings come from
 * the Worker's Variables and Secrets, or else from the Build variables copied in at build time (scripts/worker-build-env.mjs).
 */
interface Env { ASSETS: { fetch(request: Request): Promise<Response> }; [name: string]: unknown }

export default {
  async scheduled(_event: unknown, env: Env) {
    const vars = { ...BUILD_ENV, ...Object.fromEntries(Object.entries(env).filter((e): e is [string,string] => typeof e[1] === 'string')) };
    const db = supaEnv(vars);
    await dispatchPush(db, pushEnv(vars));
    // Once an hour: saves nobody has synced since they could be stored compressed. Before the database update there are none to find.
    if (db && new Date().getUTCMinutes() < 5) await packIdleSaves(db).catch(() => 0);
  },
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const vars = { ...BUILD_ENV, ...Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].trim() !== '')) };
    const method = request.method;
    // Manual owner URL only: serve the shell without a redirect or cache. Private data is fetched only by an owner-checked RPC.
    if ((pathname === '/dev' || pathname === '/dev/') && (method === 'GET' || method === 'HEAD')) {
      const shell = await env.ASSETS.fetch(new Request(new URL('/', request.url), { method, headers: request.headers }));
      const headers = new Headers(shell.headers);
      headers.set('Cache-Control', 'private, no-store');
      headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return new Response(shell.body, { status: shell.status, headers });
    }
    if (pathname === '/api/push') return handlePush(request, supaEnv(vars), pushEnv(vars));
    if (pathname === '/api/sync' && (method === 'POST' || method === 'DELETE')) return handleSync(request, supaEnv(vars));
    if (pathname === '/api/pvp' && method === 'POST') return handlePvp(request, supaEnv(vars));
    if (pathname === '/api/social' && method === 'POST') return handleSocial(request, supaEnv(vars));
    if (pathname === '/api/login' && (method === 'GET' || method === 'POST')) return handleLogin(request, supaEnv(vars));
    if (pathname === '/api/awards' && method === 'GET') return handleAwards(request, supaEnv(vars));
    if (pathname === '/api/health' && method === 'GET') return handleHealth(vars);
    // Which build this Worker is: compare it with the cv-build line in the page to tell whether an address serves it.
    if (pathname === '/api/version' && method === 'GET') return new Response(JSON.stringify({ worker: 'courtvision', ...BUILD_INFO, host: new URL(request.url).host }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    if (pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
    return env.ASSETS.fetch(request);
  },
};
