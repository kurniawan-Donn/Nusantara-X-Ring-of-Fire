import { describe, expect, it } from 'vitest';
import { PRODUCTION_TABLES } from '../config/productionTables';
import { RESOURCE_KEYS } from '../config/resources';
import { checkProductionTables, paybackTable, ratio, standardPath, TABLE_CONDITIONS } from './productionTables';

describe('production tables (Phase 11A-1)', () => {
  it('meet every condition: production ±10%, investment 0.9–1.25×, increasing, 10 levels', () => {
    expect(checkProductionTables()).toEqual([]);
  });

  it('standard path: production and build time within the bands at every HQ level', () => {
    for (const row of standardPath()) {
      for (const r of RESOURCE_KEYS) {
        const value = ratio(row.v11.production[r], row.v10.production[r]);
        if (value === null) continue;
        expect(value).toBeGreaterThanOrEqual(TABLE_CONDITIONS.production[0]);
        expect(value).toBeLessThanOrEqual(TABLE_CONDITIONS.production[1]);
      }
      // v10 = curved v1.0 reference (11B-1b); the 11A-1 band holds up to HQ 5, the looser curve band after.
      const band = row.hq <= 5 ? TABLE_CONDITIONS.investment : TABLE_CONDITIONS.curvedInvestment;
      const time = row.v11.seconds / row.v10.seconds;
      expect(time).toBeGreaterThanOrEqual(band[0]);
      expect(time).toBeLessThanOrEqual(band[1]);
    }
  });

  it('detects broken tables', () => {
    const broken = { ...PRODUCTION_TABLES, ash_farm: PRODUCTION_TABLES.ash_farm.map((row, i) => (i === 4 ? { ...row, perHour: 1 } : row)) };
    const errors = checkProductionTables(broken);
    expect(errors).toContain('ash_farm: production not increasing');
    expect(errors.some((e) => e.startsWith('HQ 5: food production'))).toBe(true);
    const slow = { ...PRODUCTION_TABLES, obsidian_mine: PRODUCTION_TABLES.obsidian_mine.map((row) => ({ ...row, durationSec: row.durationSec * 3 })) };
    expect(checkProductionTables(slow).some((e) => e.includes('build time'))).toBe(true);
  });

  it('flags payback far from v1.0 for the report', () => {
    const rows = paybackTable();
    expect(rows).toHaveLength(40);
    for (const row of rows) expect(row.flagged).toBe(row.ratio < 0.75 || row.ratio > 1.25);
  });
});
