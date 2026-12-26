import { handleAwards } from './awards';
import { supaEnv } from './supabase';

/* The Vercel Function behind /api/awards (bundled to api/awards.js by scripts/build-api.mjs). */
export const GET = (request: Request) => handleAwards(request, supaEnv());
