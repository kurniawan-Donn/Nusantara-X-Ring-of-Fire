import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Saved bot accounts (git-ignored), reused on the next run. */
export interface SavedBot {
  username: string;
  password: string;
}

export const CREDENTIALS_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', '.bots.local.json');

export function loadCredentials(file = CREDENTIALS_FILE): Record<string, SavedBot> {
  if (!existsSync(file)) return {};
  try {
    const data = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    return data && typeof data === 'object' ? (data as Record<string, SavedBot>) : {};
  } catch {
    return {};
  }
}

export function saveCredentials(all: Record<string, SavedBot>, file = CREDENTIALS_FILE): void {
  writeFileSync(file, `${JSON.stringify(all, null, 2)}\n`, { mode: 0o600 });
}
