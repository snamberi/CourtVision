import { MILESTONE_TEMPLATES, milestoneFromTemplate, type MilestoneTemplate } from './templates';
import type { HuntConfig } from './model';

/*
 * Hunt of the Day (Update 51): one goal, seed and attempt count for everyone each UTC day, so friends who hunt it with
 * the same player get the same timelines. Playing it keeps a day streak on this device.
 */
export const DAILY_HUNT_ATTEMPTS = 1000;
const KEY = 'cv-hunt-of-the-day';

const dayKey = (now = new Date()) => now.toISOString().slice(0, 10);
function hash(text: string) { let h = 2166136261; for (const ch of text) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export interface DailyHunt { day: string; template: MilestoneTemplate; seed: number }
export function dailyHunt(now = new Date()): DailyHunt {
  const day = dayKey(now), h = hash(`hunt-of-the-day|${day}`);
  return { day, template: MILESTONE_TEMPLATES[h % MILESTONE_TEMPLATES.length], seed: h % 1_000_000_000 };
}

/** The day's settings on top of your current player and options. */
export function applyDailyHunt(config: HuntConfig, daily: DailyHunt): HuntConfig {
  return { ...config, seed: daily.seed, mode: 'independent', sample: 'first', attempts: DAILY_HUNT_ATTEMPTS, continuous: false,
    milestones: [milestoneFromTemplate(daily.template, 1)] };
}

export const isDailyHunt = (config: HuntConfig, daily = dailyHunt()) => config.seed === daily.seed && config.attempts === DAILY_HUNT_ATTEMPTS
  && config.milestones.length === 1 && JSON.stringify(config.milestones[0].groups) === JSON.stringify(daily.template.groups);

interface DailyLog { days: string[] }
export function readDailyLog(): DailyLog {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v && Array.isArray(v.days) ? { days: v.days.filter((d: unknown) => typeof d === 'string') } : { days: [] }; }
  catch { return { days: [] }; }
}
export function markDailyPlayed(day: string) {
  const log = readDailyLog();
  if (log.days.includes(day)) return;
  try { localStorage.setItem(KEY, JSON.stringify({ days: [...log.days, day].slice(-400) })); } catch { /* storage blocked */ }
}
/** Days in a row up to today (or yesterday, when today isn't played yet). */
export function dailyStreak(days: string[], today = dayKey()): number {
  const set = new Set(days);
  let d = new Date(`${today}T12:00:00Z`);
  if (!set.has(today)) d = new Date(d.getTime() - 86_400_000);
  let n = 0;
  while (set.has(d.toISOString().slice(0, 10))) { n++; d = new Date(d.getTime() - 86_400_000); }
  return n;
}
