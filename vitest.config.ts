import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.{ts,tsx}'],
    setupFiles: ['fake-indexeddb/auto'],
    // Several whole-season simulations take 4-5 s alone and hit the 5 s default when the machine is busy.
    testTimeout: 20_000,
    // Keeps the files it has already read, so the next run starts faster.
    experimental: { fsModuleCache: true },
    // Tests that play seasons or open the whole game: `npm run test:quick` leaves them out, `npm test` runs everything.
    tags: [{ name: 'long', description: 'plays seasons or opens the whole game', timeout: 300_000 }],
  },
});
