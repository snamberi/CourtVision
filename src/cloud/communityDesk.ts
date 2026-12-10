import { supa } from './account';

export const CASE_STATUSES = ['Open', 'Investigating', 'Resolved'] as const;
export const PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'] as const;
export const ROADMAP_STATUSES = ['Under review', 'Planned', 'In development', 'Shipped'] as const;
export const SPOTLIGHT_CATEGORIES = ['Rebuild', 'Career', 'Clan'] as const;
export type CaseStatus = typeof CASE_STATUSES[number];
export type RoadmapStatus = typeof ROADMAP_STATUSES[number];
export type SpotlightCategory = typeof SPOTLIGHT_CATEGORIES[number];

export interface SupportCase {
  id: string;
  user_id?: string;
  username?: string | null;
  category: string;
  subject: string;
  message: string;
  status: CaseStatus;
  priority: typeof PRIORITIES[number];
  tags: string;
  duplicate_of: string | null;
  created_at: string;
}
export interface CaseReply { id: string; staff: boolean; body: string; created_at: string; username?: string | null }
export interface SavedReply { id: string; label: string; body: string }
export interface RoadmapCard {
  poll_id: string; question: string; choice: string; status: RoadmapStatus; note: string; release: string | null; updated_at: string;
}
export interface Spotlight {
  id: string; username: string; category: SpotlightCategory; title: string; story: string; link: string | null; featured_at: string | null;
}
export interface CommunityFeed { roadmap: RoadmapCard[]; spotlights: Spotlight[] }
export interface ModerationAction {
  id: string; kind: string; reason: string; created_at: string; ends_at: string | null; revoked_at: string | null;
  appeal: string | null; decision: 'Upheld' | 'Overturned' | null; decision_note: string | null;
}
export interface DeskReport {
  id: string; kind: 'chat' | 'clan'; context_title: string; context_body: string; reason: string;
  created_at: string; subject_user: string | null; reporter: string | null; subject_name: string | null;
}

async function call<T>(rpc: string, args?: Record<string, unknown>): Promise<T> {
  const client = await supa();
  const { data, error } = await client.rpc(rpc, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export function deskOwner<T = unknown>(operation: string, data: Record<string, unknown> = {}): Promise<T> {
  return call<T>('cv_desk_owner', { operation, data });
}
export function deskPlayer<T = unknown>(operation: string, data: Record<string, unknown> = {}): Promise<T> {
  return call<T>('cv_desk_player', { operation, data });
}
export const loadCommunityFeed = () => call<CommunityFeed>('cv_desk_public');
export const deskDate = (value: string | Date) => new Date(value).toLocaleString();
