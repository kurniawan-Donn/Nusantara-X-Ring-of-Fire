import { readFileSync } from 'node:fs';

/**
 * Game version = `version` of the root package.json (raised by npm run release for every
 * workspace together). Read once at start; reported by GET /health.
 */
export const GAME_VERSION: string = (JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string }).version;
