import { defineConfig } from 'vitest/config';

// Default timeouts (5 s per test). One-time costs are moved out of the tests: template databases
// are built once in the global setup, and each file warms up in a beforeAll hook (see src/test/).
export default defineConfig({
  test: {
    globalSetup: ['./src/test/globalSetup.ts'],
    setupFiles: ['./src/test/warmup.ts'],
  },
});
