import { rmSync } from 'node:fs';
import { dirname } from 'node:path';
import type { TestProject } from 'vitest/node';
import { buildTestTemplates, type TestTemplates } from './templates';

declare module 'vitest' {
  export interface ProvidedContext {
    nxTemplates: TestTemplates;
  }
}

/** Runs once before all server test files: builds the template databases and hands their paths to every worker. */
export default async function setup(project: TestProject) {
  const templates = await buildTestTemplates();
  project.provide('nxTemplates', templates);
  return () => {
    try {
      rmSync(dirname(templates.migrated), { recursive: true, force: true });
    } catch {
      // Windows may still hold a file briefly; the OS temp dir is cleaned eventually.
    }
  };
}
