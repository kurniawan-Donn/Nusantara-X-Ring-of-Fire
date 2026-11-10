/** Formatting for the report: game time at TIME_SCALE=1 (release speed), Indonesian number style. */

const MIN = 60_000;
const HOUR = 60 * MIN;

/** "5 j 20 m", "45 m", "< 1 m"; days are written as hours ("52 j 10 m") so rows compare at a glance. */
export function hm(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  if (ms < MIN) return '< 1 m';
  const totalMinutes = Math.round(ms / MIN);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? `${h} j ${m} m` : `${m} m`;
}

export const hours = (ms: number) => ms / HOUR;
export const msFromHours = (h: number) => h * HOUR;
export const msFromMinutes = (m: number) => m * MIN;

const intFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const oneFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const twoFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2, minimumFractionDigits: 2 });

export const n0 = (v: number) => (Number.isFinite(v) ? intFmt.format(v) : '—');
export const n1 = (v: number) => (Number.isFinite(v) ? oneFmt.format(v) : '—');
export const n2 = (v: number) => (Number.isFinite(v) ? twoFmt.format(v) : '—');
export const pct = (v: number) => (Number.isFinite(v) ? `${intFmt.format(Math.round(v * 100))}%` : '—');

/** Markdown table from a header row and body rows. */
export function table(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n');
}

/** Indonesian names used in the report (same as the id locale and the GDD). */
export const RESOURCE_NAME = { food: 'Pangan', obsidian: 'Obsidian', sulfur: 'Sulfur', geothermal: 'Geotermal' } as const;
/** Unit names as in the game (id locale), with their class for readers of the GDD tables. */
export const UNIT_NAME = { infantry: 'Penjaga Kaldera', vehicle: 'Rover Abu', artillery: 'Pelontar Sulfur', scout: 'Pengintai Abu' } as const;
export const UNIT_CLASS = { infantry: 'Infanteri', vehicle: 'Kendaraan', artillery: 'Artileri', scout: 'Pengintai' } as const;
export const BUILDING_NAME = {
  hq: 'Markas Kaldera',
  ash_farm: 'Ladang Abu',
  obsidian_mine: 'Tambang Obsidian',
  sulfur_refinery: 'Kilang Sulfur',
  geothermal_well: 'Sumur Geotermal',
  warehouse: 'Gudang',
  barracks: 'Barak',
  field_hospital: 'Rumah Sakit Lapangan',
} as const;
export const FACTION_NAME = { obsidian_order: 'Orde Obsidian', ember_clan: 'Klan Penjaga Bara', krakatau_league: 'Serikat Maritim Krakatau' } as const;
export const ZONE_NAME = {
  lombok_west: 'Lombok Barat',
  lombok_east: 'Lombok Timur',
  alas_strait: 'Selat Alas',
  sumbawa_west: 'Sumbawa Barat',
  sumbawa_east: 'Sumbawa Timur',
  tambora: 'Kaldera Tambora',
} as const;
