import { addDays, type DevInsights } from '../../analytics/devInsights';
import type { DevDashboardData, DevDetails, DevEngagement } from '../../cloud/devData';
import type { Giveaways, ModeMilestone, OperationReport } from '../../cloud/devExpansion';

/* Made-up answers for every call the Dev Panel makes, about the size of a small game. No real player is in here. */

export const TODAY = '2026-12-25';
const NOW = `${TODAY}T15:30:00Z`;
/** The same "random" numbers every time. */
function dice(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const roll = dice(51);
const whole = (from: number, to: number) => from + Math.floor(roll() * (to - from + 1));
const GMS = ['Ace', 'Rook', 'Dunk', 'Baseline', 'Swish', 'Glass', 'Fadeaway', 'Hook', 'Lob', 'Bank', 'Pivot', 'Screen', 'Drive', 'Zone', 'Tip', 'Relay', 'Post', 'Corner', 'Arc', 'Buzzer'].map(n => `Demo_${n}`);
const gm = (i: number) => GMS[i % GMS.length] + (i >= GMS.length ? Math.floor(i / GMS.length) + 1 : '');

const VISITS_FROM = '2026-12-05', PLAY_FROM = '2026-12-06';
const days = Array.from({ length: 90 }, (_, i) => addDays(TODAY, i - 89));
let total = 41;
const series = days.map((day, i) => {
  const weekend = [0, 6].includes(new Date(day + 'T12:00:00Z').getUTCDay());
  const joined = Math.max(0, Math.round(roll() * (weekend ? 3.4 : 2.2) * (i > 68 ? 1.5 : 0.8)));
  total += joined;
  return { day, new: joined, total, active: day >= VISITS_FROM ? Math.max(joined, whole(weekend ? 8 : 5, weekend ? 15 : 11)) : null };
});
const last = series.at(-1)!;
last.new = 3; last.total = series.at(-2)!.total + 3; last.active = 13;

export const engagement: DevEngagement = {
  asOf: NOW, visitStarted: VISITS_FROM, playStarted: PLAY_FROM,
  series: series.map(d => {
    const seconds = d.day >= PLAY_FROM ? d.active! * whole(1500, 4200) : null;
    return { day: d.day, visitors: d.active, returning: d.active == null ? null : d.active - Math.min(d.new, d.active), measuredVisitors: seconds == null ? null : Math.max(1, d.active! - whole(0, 1)), seconds, longestSeconds: seconds == null ? null : Math.round(seconds * 0.38) };
  }),
};
export const dashboard: DevDashboardData = {
  asOf: NOW, trackingStarted: VISITS_FROM, registered: last.total, newToday: 3, new7: 14, new30: 48, signedInToday: 6, syncedToday: 12, activeToday: 13, active7: 34, active30: 71, returningToday: 10,
  hours: 1286.4, rankedPlayers: 151, titles: 2140, seasons: 9862, createdPlayers: 184, peakRegistrations: { day: '2026-12-19', count: 9 }, peakVisits: { day: '2026-12-20', count: 15 },
  scoreRecord: { name: gm(0), value: 184_220 }, hoursRecord: { name: gm(3), value: 212.5 }, huntRecord: { name: gm(1), value: 61 }, perfectRecord: { name: gm(4), value: 17 }, legacyRecord: { name: 'Sample Star', value: 412 },
  series, leaderboard: Array.from({ length: 100 }, (_, i) => ({ rank: i + 1, username: gm(i), level: Math.max(1, Math.round(97 * 0.955 ** i)), xp: Math.round(184_220 * 0.93 ** i) })),
  modes: [['career', 512.3], ['gm', 301.8], ['perfect', 188.4], ['hunt', 121.6], ['menu', 84.9], ['arcade', 41.2], ['draft', 22.7], ['rebuild', 13.5]].map(([mode, hours]) => ({ mode: mode as string, hours: hours as number })),
  recent: Array.from({ length: 15 }, (_, i) => ({ username: gm(40 + i), joined: addDays(TODAY, -Math.floor(i / 2)) })),
};

const metrics = (rows: [string, number | null, string?][]) => rows.map(([label, value, detail = '']) => ({ label, value, detail }));
export const details: DevDetails = {
  community: metrics([['Named accounts', 158], ['Unnamed accounts', 3], ['Owner accounts', 1], ['Banned profiles', 2], ['Average GM level', 8.41], ['Median GM level', 4], ['Average Court Score', 4210.5], ['Synced progress rows', 154], ['Accounts synced last 24h', 12], ['Achievement unlock rows', 1364]]),
  simulation: metrics([['Career records', 182], ['Career GMs', 41], ['Career seasons', 2310], ['Average career length', 12.69], ['Average career PPG', 19.84], ['Career championships', 402], ['PvP series stored', 9], ['PvP pending series', 2], ['PvP average combined points', 221.4], ['Franchise-wide FG%', null, 'Not uploaded; local-only games excluded']]),
  modes: metrics([['Wins · total', 48_211], ['Wins · average', 319.28], ['Hunt runs · total', 402], ['Hunt runs · average', 4.1], ['Hunt wins · total', 131], ['Hunt wins · average', 1.3], ['Weekly score records', 84], ['Daily challenge entries', 26], ['Daily challenges won', 11], ['Highest Hunt rating', 1310]]),
  social: metrics([['Follows', 23], ['Clans', 4], ['Clan members', 13], ['Gifts sent', 192], ['Gifts claimed', 141], ['Gifts pending', 51], ['Coins gifted', 96_500], ['Gems gifted', 1210], ['Spins gifted', 844], ['CourtChat messages', 37]]),
  careers: Array.from({ length: 100 }, (_, i) => { const seasons = whole(6, 21), ppg = +(9 + roll() * 24).toFixed(1); return { name: `Sample Player ${i + 1}`, gm: gm(i * 3), legacy: Math.round(412 * 0.975 ** i), seasons, titles: whole(0, 7), mvps: whole(0, 6), all_stars: whole(0, seasons), ppg, rpg: +(2 + roll() * 11).toFixed(1), apg: +(1 + roll() * 9).toFixed(1), points: Math.round(ppg * seasons * 74) }; }),
  careerRecords: [['Points', 38_420], ['PPG', 33.1], ['RPG', 14.2], ['APG', 11.8], ['MVPs', 9], ['Titles', 11], ['Seasons', 22], ['All-Stars', 18], ['Legacy', 412]].map(([label, value], i) => ({ label: label as string, value: value as number, name: `Sample Player ${i + 1}`, gm: gm(i) })),
  giftHistory: Array.from({ length: 74 }, (_, i) => ({ sender: i % 4 ? gm(i) : gm(0), recipient: gm(i + 7), coins: whole(1, 8) * 250, gems: whole(0, 5) * 5, spins: whole(0, 4), lucky: whole(0, 1), items: [], cosmetics: [], claimed: roll() > 0.27, created_at: `${addDays(TODAY, -Math.floor(i / 2.6))}T1${i % 10}:20:00Z` })),
  audit: [
    { gm: gm(9), action: 'rename', reason: 'Asked for a new name', before_value: { username: 'Demo_Old', banned: false }, after_value: { username: gm(9), banned: false }, created_at: `${addDays(TODAY, -2)}T10:05:00Z` },
    { gm: gm(31), action: 'ban', reason: 'Edited scores', before_value: { username: gm(31), banned: false }, after_value: { username: gm(31), banned: true }, created_at: `${addDays(TODAY, -6)}T18:40:00Z` },
    { gm: 'Whole community', action: 'player_boost', reason: 'Lucky Hour', before_value: null, after_value: { kind: 'luck', amount: 500 }, created_at: `${addDays(TODAY, -9)}T16:00:00Z` },
  ],
  inventory: ['activity', 'clubs', 'gifts', 'profiles', 'progress', 'weekly_scores'].map((table_name, i) => ({ table_name, columns: 4 + i })),
};

const MB = 1024 ** 2;
const hourly = Array.from({ length: 168 }, (_, slot) => { const h = slot % 24, evening = Math.exp(-(((h + 24 - 21) % 24 > 12 ? 24 - (h + 24 - 21) % 24 : (h + 24 - 21) % 24) ** 2) / 14); return Math.round((evening * 17 + (h > 11 ? 3 : 0)) * (slot >= 96 ? 1.35 : 0.8) * (0.7 + roll() * 0.5)); });
const kept = [1, 0.41, 0.33, 0.27, 0.24, 0.21, 0.23, 0.2, 0.17, 0.18, 0.16, 0.15, 0.17, 0.15, 0.14, 0.13, 0.14, 0.12, 0.13];
export const insights: DevInsights = {
  asOf: NOW, visitsFrom: VISITS_FROM,
  storage: { total: 31.6 * MB, saves: 9.1 * MB, tables: [['public.progress', 9.1 * MB], ['auth.audit_log_entries', 1.4 * MB], ['cron.job_run_details', 0.9 * MB], ['public.profiles', 0.4 * MB], ['cv_dev_private.gm_xp_marks', 0.33 * MB], ['public.user_achievements', 0.26 * MB], ['public.game_saves', 0.23 * MB], ['public.activity', 0.21 * MB], ['public.game_summaries', 0.2 * MB], ['public.gifts', 0.19 * MB]] },
  saves: { count: 154, largest: 2.4 * MB, total: 24.7 * MB, buckets: [76, 28, 22, 18, 7, 4] },
  history: series.filter(d => d.day >= VISITS_FROM && d.day < TODAY).map((d, i) => [d.day, d.total, d.active, engagement.series.find(e => e.day === d.day)!.seconds, i >= 6 ? 24 + Math.round(i * 0.6) : null, null, i >= 8 ? (28.4 + i * 0.16) * MB : null, i >= 8 ? (8 + i * 0.055) * MB : null]),
  curve: Array.from({ length: 30 }, (_, i) => { const eligible = Math.max(0, 44 - i * 2 - (i > 17 ? 40 : 0)); return [eligible, Math.round(eligible * (kept[i + 1] ?? 0.12))]; }),
  cohorts: [{ week: '2026-11-30', size: 9, back: [9, 4, 3, 2] }, { week: '2026-12-07', size: 13, back: [13, 5, 4] }, { week: '2026-12-14', size: 21, back: [21, 8] }, { week: '2026-12-21', size: 14, back: [14] }],
  status: { fresh: 14, active: 22, cooling: 31, quiet: 90 },
  levels: [92, 21, 17, 9, 11, 6, 2], played: [38, 47, 36, 22, 9, 5], hours: hourly,
  starts: Object.fromEntries([['perfect', 9], ['career', 6], ['franchise', 3], ['hunt', 4], ['ranked', 2], ['draft', 1.4], ['survival', 1.2], ['story', 0.8]].map(([mode, size]) => [mode, Array.from({ length: 30 }, (_, i) => Math.round((size as number) * (0.4 + roll()) * (i > 20 ? 1.3 : 0.9)))])),
  startsTo: TODAY,
  boards: ['2026-W46', '2026-W47', '2026-W48', '2026-W49', '2026-W50', '2026-W51', '2026-W52'].flatMap(week => ['perfect', 'career', 'bracket', 'hunt', 'guess', 'hilo', 'category'].map((board): [string, string, number] => [week, board, whole(0, board === 'hilo' ? 7 : 4)])).filter(b => b[2] > 0),
  work: Array.from({ length: 21 }, (_, i): DevInsights['work'][number] => [addDays(TODAY, i - 20), whole(18, 64), whole(0, 3) === 3 ? 1 : 0, i === 14 ? 4 : whole(0, 6) === 6 ? 1 : 0, i === 14 ? 4 : 0, whole(1550, 2150)]),
  features: { accounts: 157, careers: 41, weekly: 58, ranked: 33, codes: 29, gifts: 47, follows: 15, clans: 13, leagues: 6, chat: 12, battles: 7, polls: 21, push: 9, feedback: 8 },
};

const step = (mode: string, start: number, choice: number, result: number, finish: number): ModeMilestone[] => [{ mode, step: 'start', hits: start }, { mode, step: 'first_decision', hits: choice }, { mode, step: 'first_result', hits: result }, { mode, step: 'finish', hits: finish }];
export const modes: ModeMilestone[] = [...step('perfect', 241, 220, 212, 196), ...step('career', 164, 121, 98, 61), ...step('franchise', 72, 58, 44, 23), ...step('hunt', 96, 84, 70, 18), ...step('ranked', 41, 39, 38, 36), ...step('draft', 28, 25, 22, 20)];
export const operations: OperationReport = {
  cohorts: [{ mode: 'perfect', players: 22, eligible_1: 21, eligible_7: 14, returned_1: 9, returned_7: 4 }, { mode: 'career', players: 14, eligible_1: 13, eligible_7: 9, returned_1: 6, returned_7: 3 }, { mode: 'franchise', players: 8, eligible_1: 8, eligible_7: 5, returned_1: 4, returned_7: 2 }, { mode: 'hunt', players: 5, eligible_1: 5, eligible_7: 0, returned_1: 1, returned_7: 0 }],
  funnels: [{ mode: 'perfect', player_days: 88, stopped_before_decision: 6, stopped_after_decision: 11 }, { mode: 'career', player_days: 61, stopped_before_decision: 9, stopped_after_decision: 24 }, { mode: 'franchise', player_days: 34, stopped_before_decision: 5, stopped_after_decision: 17 }],
  simulations: [{ section: 'career', league_size: 30, runs: 611, median_ms: 1767, p95_ms: 3920 }, { section: 'franchise', league_size: 30, runs: 148, median_ms: 2257, p95_ms: 5410 }, { section: 'rebuild', league_size: 30, runs: 22, median_ms: 1980, p95_ms: 4100 }],
  saves: { failed: 9, retry: 12, recovered: 5 },
};
export const giveaways: Giveaways = { eligible: 160, campaigns: [{ title: 'Update 51 thank you', created_at: '2026-12-25T11:00:00Z', sent: 158, claimed: 21 }, { title: 'Holiday pack', created_at: '2026-12-20T11:00:00Z', sent: 151, claimed: 64 }, { title: 'Sorry for the outage', created_at: '2026-12-08T11:00:00Z', sent: 132, claimed: 71 }], failures: [] };
export const presence = {
  asOf: NOW, online: 4, offline: 64, unknown: 89, total: 4,
  rows: Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, username: gm(i + 2), status: 'online' as const, last_online: `${TODAY}T15:29:0${i}Z`, last_account_activity: `${TODAY}T15:2${i}:00Z`, activity_source: 'Cloud sync' })),
};
export const players = { total: 160, rows: Array.from({ length: 14 }, (_, i) => ({ id: `u${i}`, username: gm(i), level: 97 - i * 4, xp: Math.round(184_220 * 0.8 ** i), banned: i === 11, role: i === 0 ? 'owner' : null, created_at: '2026-11-02T10:00:00Z', last_seen: `${TODAY}T12:00:00Z`, play_seconds: 90_000 - i * 5000, titles: 12, wins: 640, seasons: 88, careers: 5, hunt_wins: 9, perfect_titles: 2 })) };

/** Every database call the panel makes to read, by name. */
export const answers: Record<string, unknown> = {
  cv_dev_dashboard: dashboard, cv_dev_engagement: engagement, cv_dev_console_details: details, cv_dev_insights: insights, cv_dev_mode_snapshot: modes, cv_dev_operation_report: operations,
  cv_dev_giveaway_desk: giveaways, cv_dev_presence: presence, cv_dev_players: players, cv_dev_get_luck: null, cv_dev_get_spin_bonus: 10, cv_dev_rewards_command: [], cv_dev_reward_schedule: [],
};
export const desk: Record<string, unknown> = { overview: { cases: 2, reports: 1, appeals: 0, nominations: 1 }, cases: { cases: [{ id: 'c1', category: 'Bug', subject: 'Career missing on my phone', message: 'It shows on my PC only.', username: gm(5), status: 'Open', priority: 'Normal', tags: 'sync', duplicate_of: null, created_at: `${TODAY}T09:00:00Z` }], replies: [] }, calendar: [], roadmap_list: [], moderation: { reports: [], appeals: [] } };
