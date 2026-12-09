import { useEffect, useState } from 'react';
import { cloudEnabled, supa } from './account';

const cache = new Map<string, { value: string | null; expires: number }>();
const pending = new Map<string, ((value: string | null) => void)[]>();
let scheduled = false;

async function loadBatch() {
  while (pending.size) {
    const group = [...pending.keys()].slice(0, 200);
    let titles: Record<string, string> = {};
    let success = false;
    try {
      const client = await supa();
      const { data, error } = await client.rpc('cv_player_dev_titles', {
        player_ids: group.filter(key => key.startsWith('id:')).map(key => key.slice(3)),
        usernames: group.filter(key => key.startsWith('name:')).map(key => key.slice(5)),
      });
      if (!error && data && typeof data === 'object') { titles = data as Record<string, string>; success = true; }
    } catch { /* the name and its equipped title still render */ }
    for (const key of group) {
      const title = typeof titles[key] === 'string' ? titles[key] : null;
      if (success) {
        if (cache.size >= 2000) {
          const oldest = cache.keys().next().value;
          if (oldest) cache.delete(oldest);
        }
        cache.set(key, { value: title, expires: Date.now() + 60_000 });
      }
      const callbacks = pending.get(key);
      pending.delete(key);
      callbacks?.forEach(resolve => resolve(title));
    }
  }
  scheduled = false;
}

function loadTitle(key: string): Promise<string | null> {
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.value);
  return new Promise(resolve => {
    const callbacks = pending.get(key);
    if (callbacks) callbacks.push(resolve);
    else pending.set(key, [resolve]);
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(() => void loadBatch());
    }
  });
}

export function usePublicDeveloperTitle(id?: string | null, username?: string | null): string | null {
  const key = id ? `id:${id}` : username ? `name:${username.trim().replace(/^@/, '').toLowerCase()}` : null;
  const [result, setResult] = useState<{ key: string; title: string | null }>();
  useEffect(() => {
    if (!cloudEnabled || !key) return;
    let subscribed = true;
    void loadTitle(key).then(title => { if (subscribed) setResult({ key, title }); });
    return () => { subscribed = false; };
  }, [key]);
  return result && result.key === key ? result.title : null;
}
