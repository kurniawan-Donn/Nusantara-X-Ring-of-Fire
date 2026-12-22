import { defineConfig } from 'vitest/config';

// The simulations run millions of calls through @nusantarax/shared. Vite's module runner turns every
// imported name into a getter call, which made them 5–10 times slower than `npm run balance`; Node
// loads the sources natively here instead, with tsx as in every script of this tool (Phase 11F).
export default defineConfig({
  test: {
    setupFiles: ['./src/test/warmup.ts'],
    // CPU-bound: more workers than this only slow each other (and other suites) down.
    maxWorkers: 3,
    pool: 'forks',
    execArgv: ['--import', 'tsx'],
    experimental: { viteModuleRunner: false },
  },
});
