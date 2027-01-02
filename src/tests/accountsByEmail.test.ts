// @vitest-environment jsdom
/* What accounts.test.ts checks about signing in, done with Supabase's own email link. */
(globalThis as { signInBy?: string }).signInBy = 'supabase link';
await import('./accounts.test');
export {};
