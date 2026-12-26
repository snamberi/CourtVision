import { handleAwards } from '../../server/awards';
import { supaEnv } from '../../server/supabase';
import type { PagesContext } from '../env';

/* /api/awards on Cloudflare Pages (the Vercel version is server/api-awards.ts). */
export const onRequestGet = ({ request, env }: PagesContext) => handleAwards(request, supaEnv(env));
