import { defineConfig } from 'vitest/config';

// Leaves cores for the other suites when several run at once (Phase 11F).
export default defineConfig({ test: { maxWorkers: 3 } });
