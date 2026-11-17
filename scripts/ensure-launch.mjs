// Prepares .claude/launch.json (preview configurations of the Claude desktop app), like ensure-env:
// - the repository keeps the generic .claude/launch.example.json;
// - .claude/launch.json is local (git-ignored) and may hold machine-specific configurations,
//   e.g. an npm from another Node install; it is created from the example when missing.
import { copyFileSync, existsSync } from 'node:fs';

const example = '.claude/launch.example.json';
const local = '.claude/launch.json';
if (!existsSync(local) && existsSync(example)) {
  copyFileSync(example, local);
  console.log(`[ensure-launch] Created ${local} from ${example}`);
}
