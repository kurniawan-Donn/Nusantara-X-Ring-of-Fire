import { defineConfig } from 'vitest/config';

// Server tests build a fresh SQLite database and seed the world per test; under a full parallel
// run some take longer than Vitest's 5 s default, so allow more.
export default defineConfig({
  test: {
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
