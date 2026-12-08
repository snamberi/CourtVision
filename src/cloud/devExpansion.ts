import { supa } from './account';
import type { Feedback, FeedbackCategory } from './playerVoice';

export type Priority = 'low' | 'normal' | 'high' | 'urgent';
export type InboxItem = Feedback & { priority: Priority; tags: string[] };
export interface Giveaways {
  eligible: number;
  campaigns: { title: string; created_at: string; sent: number; claimed: number }[];
  failures: { username: string | null; attempted_at: string }[];
}
export interface PollInsight { eligible: number; days: { day: string; votes: number }[] }
export type ModeMilestone = { mode: string; step: 'start' | 'first_result' | 'finish'; hits: number };

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const client = await supa();
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export const loadInboxDesk = (page: number, unread: boolean, search: string, category: FeedbackCategory | '') =>
  rpc<{ rows: InboxItem[]; count: number }>('cv_dev_feedback_desk', { start_at: page * 20, new_only: unread, search_text: search, category_filter: category || null });
export const updateInboxItem = (id: string, priority: Priority, tags: string[]) =>
  rpc('cv_dev_feedback_desk', { action_id: id, action_priority: priority, action_tags: tags });
export const loadGiveaways = () => rpc<Giveaways>('cv_dev_giveaway_desk');
export const loadPollInsights = (ids: string[]) => rpc<Record<string, PollInsight>>('cv_dev_poll_insights', { poll_ids: ids });
export const loadModeMilestones = () => rpc<ModeMilestone[]>('cv_dev_mode_snapshot');
export const noteGiftClaimError = () => rpc('cv_note_gift_claim_error');
