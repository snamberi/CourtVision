import { handleLogin } from './login';
import { supaEnv } from './supabase';

/* The Vercel Function behind /api/login (bundled to api/login.js by scripts/build-api.mjs). */
export const GET = (request: Request) => handleLogin(request, supaEnv());
export const POST = (request: Request) => handleLogin(request, supaEnv());
