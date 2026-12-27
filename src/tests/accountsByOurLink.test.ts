// @vitest-environment jsdom
/* Everything accounts.test.ts checks, signed in with the link from our own email template. */
(globalThis as { signInBy?: string }).signInBy = 'our link';
await import('./accounts.test');
export {};
