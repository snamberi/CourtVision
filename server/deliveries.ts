import { rest, type SupaEnv, type Fetch } from './supabase';
import { applyDeliveries, type Delivery } from '../src/relics/deliveries';
import { loadRelics } from '../src/relics/relics';
import { isMemberCosmetic, memberReceipts } from '../src/profile/memberPerks';
/** Puts a player's receipts in their vault: the ones in the database, and the ones an account earns by its age (memberPerks.ts). */
export async function addServerDeliveries(storage: Record<string, string>, userId: string, env: SupaEnv, f: Fetch, createdAt?: string, now = new Date()): Promise<Record<string, string>> {
  let vault = loadRelics(key => storage[key] ?? null);
  const passCosmetics = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const rows = await rest(env, 'GET', `reward_receipts?user_id=eq.${userId}&select=id,coins,spins,lucky,gems,items,cosmetics,label&order=id&limit=1000&offset=${offset}`, undefined, undefined, f) as Delivery[];
    vault = applyDeliveries(vault, rows);
    for (const receipt of rows) {
      if (!receipt.id.startsWith(`ranked-pass-cosmetic:${userId}:`)) continue;
      for (const id of receipt.cosmetics ?? []) passCosmetics.add(id);
    }
    if (rows.length < 1000) break;
  }
  const member = memberReceipts(createdAt, now);
  vault = applyDeliveries(vault, member);
  // Pass and member cosmetics are only ever the server's to give.
  const cosmetics = [...(vault.cosmetics ?? []).filter(id => !id.startsWith('ranked-pass-') && !(createdAt && isMemberCosmetic(id))), ...passCosmetics, ...member.flatMap(r => r.cosmetics)];
  return { ...storage, 'cv-relics': JSON.stringify({ ...vault, cosmetics }) };
}
/** Puts more receipts in a vault that addServerDeliveries has already been through. */
export function addReceipts(storage: Record<string, string>, receipts: Delivery[]): Record<string, string> {
  return receipts.length ? { ...storage, 'cv-relics': JSON.stringify(applyDeliveries(loadRelics(key => storage[key] ?? null), receipts)) } : storage;
}
