import { handleLogin } from '../../server/login';
import { supaEnv } from '../../server/supabase';
import type { PagesContext } from '../env';

/* /api/login on Cloudflare Pages (the Vercel version is server/api-login.ts). */
export const onRequestGet = ({ request, env }: PagesContext) => handleLogin(request, supaEnv(env));
export const onRequestPost = ({ request, env }: PagesContext) => handleLogin(request, supaEnv(env));
