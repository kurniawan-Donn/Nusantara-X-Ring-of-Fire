// Copies .env.example to .env in the current working directory if .env is missing.
// Cross-platform replacement for `cp -n .env.example .env`.
import { copyFileSync, existsSync } from 'node:fs';

if (!existsSync('.env') && existsSync('.env.example')) {
  copyFileSync('.env.example', '.env');
  console.log('[ensure-env] Created .env from .env.example');
}
