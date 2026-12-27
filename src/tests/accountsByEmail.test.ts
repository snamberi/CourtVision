// @vitest-environment jsdom
/* Everything accounts.test.ts checks, signed in with Supabase's own email link. */
(globalThis as { signInBy?: string }).signInBy = 'supabase link';
await import('./accounts.test');
export {};
