/**
 * i18n audit (Phase 10A): both languages have the same keys, every key the code uses exists,
 * no key is left unused, every enum-driven key family is complete, and no UI text is hardcoded.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ALLIANCE_BLOCK_REASONS,
  AUTO_ASSIGN_PRIORITIES,
  RECOMMEND_REASONS,
  BATTLE_PREVIEW_LABELS,
  SURVIVOR_BLOCK_REASONS,
  MARKET_BLOCK_REASONS,
  NO_TRADE_REASONS,
  QUEST_BLOCK_REASONS,
  QUEST_GOAL_KINDS,
  CHAPTER_IDS,
  SURVIVOR_LEDGER_SOURCES,
  ALLIANCE_ROLES,
  API_ERROR_CODES,
  ATTACK_CANCEL_REASONS,
  BUILDING_KEYS,
  ERUPTION_STAGES,
  FACTION_KEYS,
  HEALING_BLOCK_REASONS,
  ITEM_SOURCES,
  JOIN_MODES,
  MARCH_BLOCK_REASONS,
  MARCH_KINDS,
  MARCH_STATUSES,
  MIGRATION_BLOCK_REASONS,
  RESOURCE_KEYS,
  TERRAIN_KEYS,
  TRAINING_BLOCK_REASONS,
  UNIT_TYPES,
  UPGRADE_BLOCK_REASONS,
  ZONE_KEYS,
} from '@nusantarax/shared';
import { NO_MAX_REASONS } from '../src/market/marketView';
import { BED_WARNINGS, WIN_SENTENCES } from '../src/world/attackAdvice';
import en from '../src/i18n/locales/en.json';
import id from '../src/i18n/locales/id.json';

type Tree = { [key: string]: string | Tree };

const flatten = (tree: Tree, prefix = ''): Map<string, string> => {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(tree)) {
    if (typeof v === 'string') out.set(prefix + k, v);
    else for (const [kk, vv] of flatten(v, `${prefix}${k}.`)) out.set(kk, vv);
  }
  return out;
};

const ID = flatten(id as Tree);
const EN = flatten(en as Tree);
/** i18next plural forms share one base key in the code. */
const PLURAL = /_(zero|one|two|few|many|other)$/;
const base = (key: string) => key.replace(PLURAL, '');
const exists = (key: string) => ID.has(key) || [...ID.keys()].some((k) => base(k) === key);

const here = fileURLToPath(new URL('.', import.meta.url));
const SRC = join(here, '../src');
const SHARED = join(here, '../../../packages/shared/src');

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return files(path, ext);
    return ext.test(e.name) && !/\.test\./.test(e.name) ? [path] : [];
  });
}

const clientSources = files(SRC, /\.(ts|tsx)$/).map((path) => ({ path, text: readFileSync(path, 'utf8') }));
const sharedSources = files(SHARED, /\.ts$/).map((path) => ({ path, text: readFileSync(path, 'utf8') }));
const allCode = [...clientSources, ...sharedSources].map((f) => f.text).join('\n');

/** Every quoted string in the code that looks like a dotted i18n key. */
const literalKeys = new Set([...allCode.matchAll(/['"`]([a-zA-Z][\w]*(?:\.[\w]+)+)['"`]/g)].map((m) => m[1] as string));
const TOP_LEVEL = new Set(Object.keys(id));
/**
 * Prefixes of keys built at run time: t(`march.kind.${kind}`) or t('zones.' + zone) → "march.kind.".
 * Only prefixes that start with a top-level i18n namespace count (not e.g. storage keys).
 */
const dynamicPrefixes = new Set(
  [...allCode.matchAll(/`([a-zA-Z][\w]*(?:\.[\w]+)*\.)\$\{/g), ...allCode.matchAll(/['"]([a-zA-Z][\w]*(?:\.[\w]+)*\.)['"]\s*\+/g)]
    .map((m) => m[1] as string)
    .filter((p) => TOP_LEVEL.has(p.split('.')[0] ?? '')),
);

/** Enum-driven key families: every value needs a translation. */
const FAMILIES: [string, readonly string[], string?][] = [
  ['errors.', API_ERROR_CODES],
  ['upgradeBlocked.', UPGRADE_BLOCK_REASONS],
  ['trainingBlocked.', TRAINING_BLOCK_REASONS],
  ['healingBlocked.', HEALING_BLOCK_REASONS],
  ['marchBlocked.', MARCH_BLOCK_REASONS],
  ['allianceBlocked.', ALLIANCE_BLOCK_REASONS],
  ['migrationBlocked.', MIGRATION_BLOCK_REASONS],
  ['survivorsBlocked.', SURVIVOR_BLOCK_REASONS],
  ['marketBlocked.', MARKET_BLOCK_REASONS],
  ['questBlocked.', QUEST_BLOCK_REASONS],
  ['quests.goal.', QUEST_GOAL_KINDS],
  ['quests.chapter.', CHAPTER_IDS, '.title'],
  ['quests.chapter.', CHAPTER_IDS, '.lore'],
  ['recommend.reason.', RECOMMEND_REASONS],
  ['market.noNext.', NO_TRADE_REASONS],
  ['market.noMax.', NO_MAX_REASONS],
  ['battlePreview.label.', BATTLE_PREVIEW_LABELS],
  ['battlePreview.sentence.', WIN_SENTENCES],
  ['battlePreview.beds.', BED_WARNINGS],
  ['survivors.priority.', AUTO_ASSIGN_PRIORITIES],
  ['survivors.priorityHelp.', AUTO_ASSIGN_PRIORITIES],
  ['dev.survivors.source.', SURVIVOR_LEDGER_SOURCES],
  ['reports.cancelled.', ATTACK_CANCEL_REASONS],
  ['reports.itemGrant.', ITEM_SOURCES],
  ['inventory.received.', ITEM_SOURCES],
  ['world.notFound.', ['camp', 'resource', 'material']],
  ['buildings.', BUILDING_KEYS, '.name'],
  ['units.', UNIT_TYPES, '.name'],
  ['factions.', FACTION_KEYS, '.name'],
  ['resources.', RESOURCE_KEYS],
  ['terrain.', TERRAIN_KEYS],
  ['zones.', ZONE_KEYS],
  ['march.kind.', MARCH_KINDS],
  ['march.status.', MARCH_STATUSES],
  ['eruption.stage.', ERUPTION_STAGES],
  ['eruption.toast.', ERUPTION_STAGES],
  ['alliance.role.', ALLIANCE_ROLES],
  ['alliance.joinMode.', JOIN_MODES],
];

describe('i18n', () => {
  it('id and en have exactly the same keys, none empty, same {{placeholders}}', () => {
    expect([...EN.keys()].filter((k) => !ID.has(k))).toEqual([]);
    expect([...ID.keys()].filter((k) => !EN.has(k))).toEqual([]);
    const vars = (s: string) => [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort();
    for (const [key, text] of ID) {
      expect(text.trim(), key).not.toBe('');
      expect(vars(EN.get(key) ?? ''), key).toEqual(vars(text));
    }
  });

  it('every key used literally in t(…) / i18nKey exists', () => {
    const used = new Set<string>();
    for (const { text } of clientSources) {
      for (const m of text.matchAll(/\bt\(\s*['"]([^'"]+)['"]/g)) used.add(m[1] as string);
      for (const m of text.matchAll(/messageKey=["']([^"']+)["']/g)) used.add(m[1] as string);
    }
    // A literal ending in "." is a prefix joined at run time (t('zones.' + zone)), checked as a dynamic prefix.
    expect([...used].filter((k) => !k.endsWith('.') && !exists(k)).sort()).toEqual([]);
  });

  it('every dynamic key prefix exists, and every enum-driven family is complete', () => {
    const subtreeExists = (prefix: string) => [...ID.keys()].some((k) => k.startsWith(prefix));
    expect([...dynamicPrefixes].filter((p) => !subtreeExists(p)).sort()).toEqual([]);
    const missing: string[] = [];
    for (const [prefix, values, suffix = ''] of FAMILIES) for (const v of values) if (!exists(`${prefix}${v}${suffix}`)) missing.push(`${prefix}${v}${suffix}`);
    expect(missing).toEqual([]);
  });

  it('validation keys from the shared schemas exist', () => {
    const keys = new Set<string>();
    for (const { text } of sharedSources) for (const m of text.matchAll(/['"](validation\.[\w.]+)['"]/g)) keys.add(m[1] as string);
    expect([...keys].filter((k) => !exists(k)).sort()).toEqual([]);
  });

  it('has no unused keys', () => {
    const unused = [...ID.keys()].filter((key) => {
      const k = base(key);
      if (literalKeys.has(k)) return false;
      return ![...dynamicPrefixes].some((p) => k.startsWith(p));
    });
    expect(unused.sort()).toEqual([]);
  });

  it('has no hardcoded UI text in components', () => {
    const offenders: string[] = [];
    for (const { path, text } of clientSources.filter((f) => f.path.endsWith('.tsx'))) {
      const name = path.slice(SRC.length + 1);
      // JSX text right after an opening or closing tag that contains letters (symbols such as × ▸ · are
      // fine). TypeScript generics like Promise<void> are skipped by refusing code characters.
      for (const m of text.matchAll(/<\/?[A-Za-z][\w.]*(?:\s[^<>]*)?>([^<>{}\n=();&|]*\p{L}{2,}[^<>{}\n=();&|]*)</gu)) {
        const value = (m[1] as string).trim();
        if (value) offenders.push(`${name}: ${value}`);
      }
      // Literal text in user-facing attributes.
      for (const m of text.matchAll(/\b(title|placeholder|aria-label|alt)="([^"]*\p{L}{2,}[^"]*)"/gu)) offenders.push(`${name}: ${m[1]}="${m[2]}"`);
    }
    expect(offenders).toEqual([]);
  });
});
