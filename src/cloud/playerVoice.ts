import { supa } from './account';

export const FEEDBACK_CATEGORIES = ['Idea', 'Bug', 'Support'] as const;
export type FeedbackCategory = typeof FEEDBACK_CATEGORIES[number];
export type FeedbackStatus = 'New' | 'Resolved';
export interface Feedback {
  id: string;
  category: FeedbackCategory;
  subject: string;
  message: string;
  status: FeedbackStatus;
  created_at: string;
  player: { username: string | null } | null;
}
export interface Poll {
  id: string;
  question: string;
  options: string[];
  created_at: string;
  closed_at: string | null;
  scheduled_close_at: string | null;
  publish_results: boolean;
}
export interface FeedbackReply { id: string; body: string; from_developer: boolean; created_at: string }
export const PAGE_SIZE = 20;
export const pollClosed = (poll: Poll, now = Date.now()) => !!poll.closed_at || (!!poll.scheduled_close_at && Date.parse(poll.scheduled_close_at) <= now);

export async function submitFeedback(category: FeedbackCategory, subject: string, message: string) {
  const client = await supa();
  const { error } = await client.from('player_feedback').insert({ category, subject: subject.trim(), message: message.trim() });
  if (error) throw new Error(error.code === '23505' ? 'Please wait a minute before sending another message.' : 'Could not send your message. Try again.');
}

export async function loadFeedback(page: number, unreadOnly: boolean, filters: { category?: FeedbackCategory; userId?: string } = {}) {
  const client = await supa();
  const query = client.from('player_feedback').select('id,category,subject,message,status,created_at,player:profiles(username)', { count: 'exact' })
    .order('created_at', { ascending: false }).order('id').range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
  if (unreadOnly) query.eq('status', 'New');
  if (filters.category) query.eq('category', filters.category);
  if (filters.userId) query.eq('user_id', filters.userId);
  const { data, error, count } = await query;
  if (error) throw error;
  return { rows: data as unknown as Feedback[], count: count ?? 0 };
}

export async function loadFeedbackReplies(id: string) {
  const client = await supa();
  const { data, error } = await client.from('player_feedback_replies').select('id,body,from_developer,created_at')
    .eq('feedback_id', id).order('created_at').order('id').limit(100);
  if (error) throw error;
  return data as FeedbackReply[];
}

export async function sendFeedbackReply(id: string, body: string) {
  const client = await supa();
  const { error } = await client.from('player_feedback_replies').insert({ feedback_id: id, body: body.trim() });
  if (error) throw error;
}

export async function reviewFeedback(id: string, status: FeedbackStatus) {
  const client = await supa();
  const { error } = await client.from('player_feedback').update({ status }).eq('id', id).select('id').single();
  if (error) throw error;
}

export async function loadPolls(page: number, openOnly = false) {
  const client = await supa();
  const query = client.from('community_polls').select('id,question,options,created_at,closed_at,scheduled_close_at,publish_results', { count: 'exact' })
    .order('created_at', { ascending: false }).order('id').range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
  if (openOnly) query.or(`publish_results.eq.true,and(closed_at.is.null,or(scheduled_close_at.is.null,scheduled_close_at.gt.${new Date().toISOString()}))`);
  const { data, error, count } = await query;
  if (error?.code === '42703' || error?.code === 'PGRST204') {
    const legacy = client.from('community_polls').select('id,question,options,created_at,closed_at', { count: 'exact' })
      .order('created_at', { ascending: false }).order('id').range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    if (openOnly) legacy.is('closed_at', null);
    const old = await legacy;
    if (old.error) throw old.error;
    return { rows: old.data.map(poll => ({ ...poll, scheduled_close_at: null, publish_results: false })) as Poll[], count: old.count ?? 0 };
  }
  if (error) throw error;
  return { rows: data as Poll[], count: count ?? 0 };
}

export async function loadBallots(playerId: string, pollIds: string[]) {
  if (!pollIds.length) return {};
  const client = await supa();
  const { data, error } = await client.from('community_poll_votes').select('poll_id,option_number').eq('user_id', playerId).in('poll_id', pollIds);
  if (error) throw error;
  return Object.fromEntries(data.map(row => [row.poll_id, row.option_number as number]));
}

export async function castVote(pollId: string, option: number) {
  const client = await supa();
  const { error } = await client.from('community_poll_votes').insert({ poll_id: pollId, option_number: option });
  if (error) throw new Error(error.code === '23505' ? 'A vote is already recorded for this poll.' : 'Could not save your vote. The poll may have closed.');
}

export async function publishPoll(question: string, options: string[], scheduledClose: string | null = null, publishResults = false) {
  const client = await supa();
  const { error } = await client.from('community_polls').insert({ question, options, scheduled_close_at: scheduledClose, publish_results: publishResults });
  if ((error?.code === '42703' || error?.code === 'PGRST204') && scheduledClose === null && !publishResults) {
    const legacy = await client.from('community_polls').insert({ question, options });
    if (legacy.error) throw legacy.error;
    return;
  }
  if (error) throw error;
}

export async function closePoll(id: string) {
  const client = await supa();
  const { error } = await client.from('community_polls').update({ closed_at: new Date().toISOString() }).eq('id', id).select('id').single();
  if (error) throw error;
}

export async function loadPollResults(ids: string[]) {
  if (!ids.length) return {};
  const client = await supa();
  const { data, error } = await client.rpc('cv_community_poll_results', { poll_ids: ids });
  if (error) throw error;
  const results: Record<string, Record<number, number>> = {};
  for (const row of data as { poll_id: string; option_number: number; vote_count: number }[]) {
    (results[row.poll_id] ??= {})[row.option_number] = Number(row.vote_count);
  }
  return results;
}
