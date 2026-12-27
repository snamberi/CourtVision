import type { SupabaseClient } from '@supabase/supabase-js';

/*
 * What a sign-in brings back in the page's address (docs/EMAIL_SIGN_IN.md). Google and Discord come back with a `code`
 * that only the browser which asked can use. An email link works in any browser, in one of two shapes:
 *   - `#access_token=…`: Supabase's own link. Supabase has checked and used it up, and sends the new sign-in along;
 *   - `?token_hash=…`: our own link, from our email template. Nothing is used up before the player presses Sign in, so a
 *     mail scanner that opens every link does no harm.
 */

/** Goes with every email request, so our template knows a page that can take its own link asked for it. */
export const EMAIL_RETURN = '?signin=email';

export type EmailLink = { kind: 'session'; access: string; refresh: string } | { kind: 'token'; hash: string };

/** The part after "#" when Supabase wrote it; the game's own addresses there start with "#/". */
function answerInHash(url: URL): URLSearchParams | null {
  if (!url.hash || url.hash.startsWith('#/')) return null;
  const inside = new URLSearchParams(url.hash.slice(1));
  return ['access_token', 'error', 'error_code', 'error_description'].some(k => inside.has(k)) ? inside : null;
}

/** Capture the flow identifier before removing sensitive callback parameters. */
export function readAuthCallback(href: string) {
  const url = new URL(href), inside = answerInHash(url);
  const code = url.searchParams.get('code');
  const flowId = url.searchParams.get('sb_flow_id');
  const failed = url.searchParams.get('error_description') ?? inside?.get('error_description') ?? url.searchParams.get('error') ?? inside?.get('error') ?? null;
  const access = inside?.get('access_token'), refresh = inside?.get('refresh_token'), hash = url.searchParams.get('token_hash');
  const link: EmailLink | null = access && refresh ? { kind: 'session', access, refresh } : hash && /^[\w-]{16,256}$/.test(hash) ? { kind: 'token', hash } : null;
  for (const key of ['code', 'sb_flow_id', 'error', 'error_description', 'error_code', 'token_hash', 'signin']) url.searchParams.delete(key);
  if (inside) url.hash = '';
  return { code, flowId, failed, link, cleanUrl: url.pathname + url.search + url.hash };
}

/** Kept for this tab only, so a reload doesn't lose a link that isn't finished yet. */
const LINK_KEY = 'courtvision-email-link';
let kept: EmailLink | null = null;
/**
 * Takes an email link out of the address, before anything else on the page can read it or send it along. A `code` and an
 * error are left for startAccounts, as always.
 */
export function captureEmailLink(): void {
  const { link, cleanUrl } = readAuthCallback(location.href);
  if (!link) return;
  history.replaceState(history.state, '', cleanUrl);
  kept = link;
  try { sessionStorage.setItem(LINK_KEY, JSON.stringify(link)); } catch { /* storage blocked: it lasts until a reload */ }
}
export function waitingEmailLink(): EmailLink | null {
  if (kept) return kept;
  try {
    const x = JSON.parse(sessionStorage.getItem(LINK_KEY) ?? 'null') as EmailLink | null;
    if (x?.kind === 'token' ? x.hash : x?.kind === 'session' && x.access && x.refresh) kept = x;
  } catch { /* storage blocked, or not ours */ }
  return kept;
}
export function dropEmailLink(): void { kept = null; try { sessionStorage.removeItem(LINK_KEY); } catch { /* storage blocked */ } }

/** What is written inside an access token: the server checks it, this only reads it. */
export interface InsideToken { session_id?: string; email?: string; /** How the player signed in, and when (in seconds). */ amr?: { method: string; timestamp: number }[] }
export function insideToken(token: string): InsideToken {
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))) as InsideToken; } catch { return {}; }
}
/** The way in to name to the player: their password when they used it, else Google, Discord or their email. */
export const wayIn = (accessToken: string, provider?: string | null) => (insideToken(accessToken).amr?.some(w => w.method === 'password') ? 'password' : provider ?? null);

/** Codes are single-use. The SDK clears the verifier on failure, so do not retry it. */
export async function exchangeAuthCallback(client: Pick<SupabaseClient, 'auth'>, code: string, flowId: string | null): Promise<string | null> {
  const { error } = await client.auth.exchangeCodeForSession(code, flowId !== null ? { flowId } : undefined);
  return error?.message ?? null;
}

/** `again`: the server never got to it, so the same link can be tried once more. */
export async function exchangeEmailLink(client: Pick<SupabaseClient, 'auth'>, link: EmailLink): Promise<{ problem: string; again: boolean } | null> {
  let error;
  if (link.kind === 'token') ({ error } = await client.auth.verifyOtp({ token_hash: link.hash, type: 'email' }));
  else {
    // The server says whether this sign-in is still open. An old one is not touched any further: using its spent refresh
    // token would sign its device out. A fresh one is renewed at once, so the copy a browser's history may keep is no use.
    ({ error } = await client.auth.getUser(link.access));
    if (!error) ({ error } = await client.auth.refreshSession({ refresh_token: link.refresh }));
  }
  if (!error) return null;
  const status = error.status ?? 0;
  return { problem: error.message, again: error.name === 'AuthRetryableFetchError' || status === 429 || status >= 500 };
}
