/** Shares in-flight reads and keeps a bounded set of successful responses for a short time. */
export function requestCache<T>(ttl: number, capacity = 64) {
  const entries = new Map<string, { promise: Promise<T>; expires: number; refresh?: string }>();
  return {
    get(key: string, load: () => Promise<T>, refresh?: string): Promise<T> {
      const cached = entries.get(key);
      if (cached && cached.expires > Date.now() && (refresh === undefined || refresh === cached.refresh)) return cached.promise;
      const entry = { promise: Promise.resolve().then(load), expires: Infinity, refresh };
      entries.delete(key);
      entries.set(key, entry);
      if (entries.size > capacity) entries.delete(entries.keys().next().value!);
      void entry.promise.then(() => { entry.expires = Date.now() + ttl; }, () => {
        if (entries.get(key) === entry) entries.delete(key);
      });
      return entry.promise;
    },
    clear() { entries.clear(); },
  };
}
