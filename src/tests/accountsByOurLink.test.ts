// @vitest-environment jsdom
/* What accounts.test.ts checks about signing in, done with the link from our own email template. */
(globalThis as { signInBy?: string }).signInBy = 'our link';
await import('./accounts.test');
export {};
