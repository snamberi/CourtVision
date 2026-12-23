import { getAccount, supa } from './account';
import { persistDeliveries } from './deliveries';
import type { Delivery } from '../relics/deliveries';

export interface ClutchRound {
  id: string;
  step: number;
  correct: number;
  points: number;
  question: { situation: string; choices: string[] } | null;
  last: { correct: boolean; answer: string; explanation: string } | null;
  /** Update 51 server: the round's difficulty and how many right calls it needs. Older servers leave these out. */
  tier?: ClutchTier;
  need?: number;
}

/** Normal: four of five right for 5 Ranked points. Pro: all five right for 8. */
export type ClutchTier = 'normal' | 'pro';
export const CLUTCH_TIERS: Record<ClutchTier, { label: string; need: number; points: number }> = {
  normal: { label: 'Normal', need: 4, points: 5 }, pro: { label: 'Pro', need: 5, points: 8 },
};

export interface RankedPassReward {
  tier: number;
  xp: number;
  coins: number;
  spins: number;
  lucky: number;
  gems: number;
  cosmetic: string | null;
  claimed: boolean;
}

export interface RankedPassState {
  xp: number;
  rewards: RankedPassReward[];
  receipts: Delivery[];
}

function rpcError(error: { code?: string; message: string }) {
  return new Error(error.code === 'PGRST202' || error.code === '42883'
    ? 'This Ranked feature is waiting for the server update.'
    : error.message);
}

export async function callClutch(action: 'status' | 'start' | 'answer', answer?: { round: string; step: number; pick: number }, tier: ClutchTier = 'normal') {
  const client = await supa();
  // Only a Pro start sends the tier, so Normal rounds keep working before the server update.
  const { data, error } = await client.rpc('cv_clutch_calls', {
    p_action: action, ...(answer ? { p_round: answer.round, p_step: answer.step, p_pick: answer.pick } : {}),
    ...(action === 'start' && tier === 'pro' ? { p_tier: tier } : {}),
  });
  if (error) throw rpcError(error);
  return data as ClutchRound | null;
}

export async function rankedPass(season: string, claim = false): Promise<RankedPassState> {
  const userId = getAccount().userId;
  if (!userId) throw new Error('Sign in to check your Ranked Pass.');
  const client = await supa();
  const { data, error } = await client.rpc('cv_ranked_pass', { p_season: season, p_claim: claim });
  if (error) throw rpcError(error);
  const pass = data as RankedPassState;
  if (!Number.isFinite(pass?.xp)) throw new Error('Ranked Pass XP is waiting for the server update.');
  if (pass.receipts.length) {
    const owner = localStorage.getItem('cv-cloud-owner');
    if (owner && owner !== userId) {
      const { syncNow } = await import('./sync');
      await syncNow();
    }
    if (!localStorage.getItem('cv-cloud-owner') || localStorage.getItem('cv-cloud-owner') === userId) {
      persistDeliveries(pass.receipts, userId);
    } else if (claim) throw new Error('Your rewards are saved to your account. Sync this device to see them in your vault.');
  }
  return pass;
}
