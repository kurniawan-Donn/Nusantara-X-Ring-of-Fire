// Prepares .env in the current working directory (cross-platform, no shell tricks):
// - copies .env.example to .env if .env is missing
// - fills an empty JWT_SECRET (or adds one if missing) with a random value
import { randomBytes } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

if (!existsSync('.env') && existsSync('.env.example')) {
  copyFileSync('.env.example', '.env');
  console.log('[ensure-env] Created .env from .env.example');
}

if (existsSync('.env')) {
  const content = readFileSync('.env', 'utf8');
  const secret = randomBytes(32).toString('hex');
  if (/^JWT_SECRET=\s*$/m.test(content)) {
    writeFileSync('.env', content.replace(/^JWT_SECRET=\s*$/m, `JWT_SECRET=${secret}`));
    console.log('[ensure-env] Generated JWT_SECRET');
  } else if (!/^JWT_SECRET=/m.test(content)) {
    const separator = content.endsWith('\n') ? '' : '\n';
    appendFileSync('.env', `${separator}\n# Session signing key (generated)\nJWT_SECRET=${secret}\n`);
    console.log('[ensure-env] Added generated JWT_SECRET');
  }
}
