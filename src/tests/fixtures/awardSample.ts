/* Made-up GM awards, shaped like /api/awards answers (supabase/migrations/20261226180000_award_races.sql). */

/** Shaped like the server's answer: `n` GMs, the first with the most of everything. */
export function sample(n: number, extra: Record<string, unknown> = {}) {
  const gms = Array.from({ length: n }, (_, i) => ({ id: `u${i}`, u: `Demo_${i + 1}`, i: 'ball', c: 'gold', t: 'Scout', ...(i === 2 ? { l: 2 } : {}) }));
  const best = [1000 * n, 500 * n, 0, 0];
  const rows = gms.map((_, i) => { const xp = 1000 * (n - i), tr = 500 * (n - i); return [i, Math.round(4500 * xp / best[0] + 4500 * tr / best[1]), xp, tr, 0, 0, i === 0 ? 2 : i === 1 ? 1 : i === n - 1 ? null : i + 1]; });
  const race = (from: string, to: string) => ({ from, to, since: from < '2026-12-18' ? '2026-12-18' : from, players: n, best, rows, days: ['2026-12-25', '2026-12-26'], lines: rows.slice(0, 5).map(r => [100, r[1]]) });
  return { at: '2026-12-26T08:00:00Z', snap: '2026-12-26', gms, races: { week: race('2026-12-21', '2026-12-28'), month: race('2026-12-01', '2027-01-01'), year: race('2025-12-30', '2026-12-30') },
    legacy: { from: '2026-12-01', to: '2027-01-01', players: 2, gms: 1, rows: [[0, 395, 'Jay Cole'], [0, 380, 'Al Reed']] }, ...extra };
}

const NAMES = ['Demo_Maya', 'Demo_Rook', 'Demo_Tariq', 'Demo_Luka', 'Demo_Nene', 'Demo_Oz', 'Demo_Pip', 'Demo_Sol', 'Demo_Wren', 'Demo_Zed', 'Demo_Ivy', 'Demo_Kobi', 'Demo_Jun'];
const LOOKS = ['1.2.s.s.0.l.0.3.1.3.0.0.0.0', '1.0.4.2.2.1t.s.h.k.e.h.0.0.0', '1.1.0.4.0.1.9.1.0.0.0.0.0.0', '1.n.1a.6.v.1t.e.h.k.0.h.0.0.0', '1.5.9.6.0.8.0.0.0.0.0.0.0.0', '1.5.1a.0.n.o.d.0.4.1.5.0.0.0', '1.0.m.1.d.3.0.0.0.3.0.0.0.0'];
const COLORS = ['cream|ice', 'glitch', 'gold|fire', 'cream', 'emberflow'], TITLES = ['Founding GM', 'Dynasty Builder', 'Scout', 'Rookie GM', 'Executive'];
const who = (i: number) => ({ id: `u${i}`, u: NAMES[i], i: 'ball', c: COLORS[i % 5], t: TITLES[i % 5], a: LOOKS[i % 7] });
/** Thirteen GMs with scores like the first real races, so two All-GM spots are open. */
export function liveSample() {
  const gains = [[25605, 10912, 120], [11713, 21562, 100], [5083, 30893, 50], [17566, 1500, 48], [1436, 11463, 20], [5182, 4540, 20], [853, 8391, 20], [556, 1200, 30], [450, 2080, 10], [366, 2086, 10], [522, 1531, 0], [212, 600, 0], [25, 500, 0]];
  const race = (from: string, to: string, days: string[], n: number, was: (number | null)[]) => {
    const list = gains.slice(0, n), best = [0, 1, 2].map(k => Math.max(...list.map(g => g[k])));
    const rows = list.map((g, i) => ({ i, g, s: Math.round(100 * (45 * g[0] / best[0] + 45 * g[1] / best[1] + 8 * g[2] / best[2])) })).sort((a, b) => b.s - a.s).map((r, i) => [r.i, r.s, r.g[0], r.g[1], r.g[2], 0, was[i] ?? null]);
    const start = [[0, 0, 5883, 6884, 5767], [7303, 7303, 8909, 7007, 7767], [0, 0, 0, 983, 5232], [0, 3012, 3640, 3382, 3743], [6090, 6090, 5557, 5006, 2855]];
    return { from, to, since: from < '2026-12-18' ? '2026-12-18' : from, players: n, best: [...best, 0], rows, days, lines: start.map(l => [...Array(days.length - 5).fill(0), ...l]) };
  };
  const week = ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'], long = ['2026-12-20', '2026-12-21', ...week], was = [2, 1, 3, 4, 5, 7, 6, 8, 9, 10, 11, 12];
  return { at: '2026-12-26T16:20:00Z', snap: '2026-12-26', gms: NAMES.map((_, i) => ({ ...who(i), ...(i === 1 ? { l: 2 } : {}) })),
    races: { week: race('2026-12-21', '2026-12-28', week, 10, was), month: race('2026-12-01', '2027-01-01', long, 13, was), year: race('2025-12-30', '2026-12-30', long, 13, was) },
    legacy: { from: '2026-12-01', to: '2027-01-01', players: 55, gms: 14, rows: [[1, 395, 'Jordan Hayes'], [3, 389, 'Isaiah Walker'], [3, 387, 'Sam Jackson'], [4, 385, 'Tyrese Carter'], [0, 382, 'Trey Coleman'], [5, 353, 'Jalen Harlan']] } };
}

/** What the award list could hold in the middle of March 2027. */
export function historySample() {
  const rows: Record<string, unknown>[] = [];
  const give = (kind: string, period: string, place: number, i: number, value: number, awarded_at: string, second?: [number, number], detail?: string) => {
    const g = who(i);
    rows.push({ kind, period, place, user_id: g.id, username: g.u, title: g.t, icon: g.i, color: g.c, avatar: g.a, value, detail: detail ?? `xp=${value * 3};tr=${Math.round(value * 2.4)};rp=${Math.round(value / 90)};ww=${value > 9000 ? 1 : 0}`,
      runner_up: second ? NAMES[second[0]] : null, runner_up_value: second?.[1] ?? null, field: kind.startsWith('all') || second ? 13 + rows.length % 9 : null, awarded_at });
  };
  const weeks: [string, number, number, number, number][] = [['2026-W52', 0, 6889, 1, 5866], ['2026-W53', 1, 9120, 0, 9080], ['2027-W01', 1, 8450, 2, 6120], ['2027-W02', 1, 7710, 0, 7440], ['2027-W03', 2, 8890, 1, 5210], ['2027-W04', 0, 9560, 4, 7010], ['2027-W05', 4, 6240, 0, 6190],
    ['2027-W06', 0, 7980, 3, 7120], ['2027-W07', 3, 8830, 0, 8210], ['2027-W08', 0, 9310, 2, 5870], ['2027-W09', 5, 7020, 0, 6980]];
  weeks.forEach(([p, a, v, b, bv], i) => give('week', p, 1, a, v, new Date(Date.UTC(2026, 11, 28, 0, 1) + i * 7 * 86_400_000).toISOString(), [b, bv]));
  const order = [1, 0, 2, 3, 4, 6, 5, 7, 8, 9, 10, 11, 12], values = [7912, 6890, 5668, 3719, 2667, 1953, 1705, 473, 449, 435, 315, 125, 77];
  give('year', '2026', 1, 1, 7912, '2026-12-30T00:01:00Z', [0, 6890]);
  order.forEach((g, i) => give(`all-gm-${Math.floor(i / 5) + 1}`, '2026', i % 5 + 1, g, values[i], '2026-12-30T00:01:00Z'));
  ([['2026-12', 1, 7912, 0, 6890, 1, 395, 'Jordan Hayes', 3], ['2027-01', 0, 8120, 1, 7930, 4, 402, 'Moses Carter', 0], ['2027-02', 0, 9040, 3, 6120, 3, 371, 'Ty Bell', 1]] as const).forEach(([p, a, v, b, bv, l, lv, name, lb], i) => {
    const at = new Date(Date.UTC(2027, i, 1, 0, 1)).toISOString();
    give('month', p, 1, a, v, at, [b, bv]); give('legacy', p, 1, l, lv, at, [lb, lv - 6], name);
  });
  return rows.sort((a, b) => String(b.awarded_at).localeCompare(String(a.awarded_at)));
}
