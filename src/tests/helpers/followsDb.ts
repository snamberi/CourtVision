/** The follow list's side of the database, held in memory: just enough of the client for cloud/friends.ts. */
type Row = Record<string, unknown>;
export const me: { userId: string | null; username: string } = { userId: 'me', username: 'me' };
/** `blocks: null` is a database that hasn't had the friends update. `refuse` is what the follow guard says. */
export const db = { follows: [] as { user_id: string; target_id: string; created_at: string }[], users: [] as Row[], blocks: [] as string[] | null, asked: [] as string[], refuse: '' };
export const resetDb = () => { me.userId = 'me'; Object.assign(db, { follows: [], users: [], blocks: [], asked: [], refuse: '' }); };

const table = (name: string) => {
  let rows: Row[] = name === 'follows' ? db.follows.map(r => ({ ...r })) : name === 'lb_users' || name === 'lb_gms' ? db.users : [];
  let mode = 'read', body: Row = {}, single = false;
  const keep = (f: (r: Row) => boolean) => { rows = rows.filter(f); return api; };
  const run = () => {
    db.asked.push(`${mode} ${name}`);
    if (name === 'gm_blocks') return db.blocks ? { data: db.blocks.map(target_id => ({ target_id })), error: null } : { data: null, error: { code: 'PGRST205', message: 'Could not find the table' } };
    if (mode === 'insert') {
      if (db.refuse) return { error: { code: 'P0001', message: db.refuse } };
      db.follows.push({ created_at: new Date().toISOString(), ...body } as typeof db.follows[number]);
      return { error: null };
    }
    if (mode === 'delete') {
      // Your own follows, and the ones made to you once the update has run.
      const gone = rows.filter(r => r.user_id === me.userId || (db.blocks && r.target_id === me.userId));
      db.follows = db.follows.filter(x => !gone.some(g => g.user_id === x.user_id && g.target_id === x.target_id));
      return { data: gone, error: null };
    }
    return { data: single ? rows[0] ?? null : rows, error: null };
  };
  const api: Row = {
    select: () => api, order: () => api, limit: () => api, maybeSingle: () => { single = true; return api; },
    eq: (k: string, v: unknown) => keep(r => r[k] === v), in: (k: string, v: unknown[]) => keep(r => v.includes(r[k])),
    ilike: (k: string, v: string) => keep(r => String(r[k]).toLowerCase() === v.toLowerCase()),
    or: () => keep(r => r.user_id === me.userId || r.target_id === me.userId),
    insert: (b: Row) => { mode = 'insert'; body = b; return api; }, delete: () => { mode = 'delete'; return api; },
    then: (done: (x: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve().then(run).then(done, bad),
  };
  return api;
};
const rpc = async (_: string, a: { p_target: string; p_on: boolean }) => {
  if (!db.blocks) return { error: { code: 'PGRST202', message: 'Could not find the function' } };
  db.blocks = a.p_on ? [...db.blocks, a.p_target] : db.blocks.filter(x => x !== a.p_target);
  if (a.p_on) db.follows = db.follows.filter(f => !(f.user_id === a.p_target || f.target_id === a.p_target));
  return { error: null };
};
let account: Row = {};
export const accountMock = () => {
  // One object while nothing changes, as the real store hands out.
  const get = () => { if (account.userId !== me.userId) account = { status: me.userId ? 'signedIn' : 'signedOut', userId: me.userId, profile: me.userId ? { id: me.userId, username: me.username, level: 10 } : null, sync: { state: 'idle', at: null, message: null } }; return account; };
  return { cloudEnabled: true, getAccount: get, useAccount: get, accessToken: () => 'token', supa: async () => ({ from: table, rpc }) };
};
