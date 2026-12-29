/** Season passes for arena nights: the last 12, about 25 bytes each. */
export const cleanNights = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === 'string' && x.length <= 90))].slice(-12) : []);
