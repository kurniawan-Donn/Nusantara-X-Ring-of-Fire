/**
 * Recipe checks (Fase Aset-0): every item is either an imported model or a procedural shape
 * (blender/nx_shapes.py), shape fields are complete, and every colour exists in the palette.
 * Run before Blender starts, so a typo fails in a second instead of after a render.
 */

export const SHAPE_KINDS = ['ring', 'cylinder', 'box', 'gable', 'sphere'] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/** Required numeric fields per shape (arrays: required length). */
const REQUIRED: Record<ShapeKind, Record<string, number>> = {
  ring: { r: 2, h: 0 },
  cylinder: { r: 0, h: 0 },
  box: { size: 2, h: 0 },
  gable: { size: 2, h: 0 },
  sphere: { r: 0 },
};

type Item = Record<string, unknown>;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function checkField(item: Item, field: string, len: number): string | null {
  const v = item[field];
  if (len === 0) return isNum(v) && v > 0 ? null : `${field} must be a positive number`;
  return Array.isArray(v) && v.length === len && v.every(isNum) ? null : `${field} must be ${len} numbers`;
}

/** Problems in a recipe (empty = valid). */
export function validateRecipe(recipe: { name?: unknown; key?: unknown; items?: unknown }, palette: Readonly<Record<string, string>>): string[] {
  const errors: string[] = [];
  if (typeof recipe.name !== 'string' || !recipe.name) errors.push('name missing');
  if (typeof recipe.key !== 'string' || !recipe.key.startsWith('cityart.')) errors.push('key must start with cityart.');
  if (!Array.isArray(recipe.items) || recipe.items.length === 0) return [...errors, 'items missing'];
  const colorOk = (c: unknown) => typeof c === 'string' && (c in palette || /^#[0-9a-f]{6}$/i.test(c));
  recipe.items.forEach((raw, n) => {
    const item = raw as Item;
    const at = `item ${n}`;
    const hasModel = typeof item.model === 'string';
    const hasShape = typeof item.shape === 'string';
    if (hasModel === hasShape) {
      errors.push(`${at}: needs exactly one of model or shape`);
      return;
    }
    const copies = Array.isArray(item.copies) ? (item.copies as Item[]) : [item];
    for (const c of copies) {
      const p = c.at ?? item.at;
      if (p !== undefined && !(Array.isArray(p) && p.length === 2 && p.every(isNum))) errors.push(`${at}: at must be [x, y]`);
    }
    for (const field of ['default', 'color', 'roofColor']) if (item[field] !== undefined && !colorOk(item[field])) errors.push(`${at}: unknown colour ${String(item[field])}`);
    if (item.materials !== undefined) for (const c of Object.values(item.materials as Record<string, unknown>)) if (!colorOk(c)) errors.push(`${at}: unknown colour ${String(c)}`);
    if (hasShape) {
      const kind = item.shape as ShapeKind;
      if (!SHAPE_KINDS.includes(kind)) {
        errors.push(`${at}: unknown shape ${kind}`);
        return;
      }
      if (item.color === undefined) errors.push(`${at}: shape needs a color`);
      for (const [field, len] of Object.entries(REQUIRED[kind])) {
        // A copy may override a size (e.g. one tower per copy), so check the merged fields.
        for (const c of copies) {
          const e = checkField({ ...item, ...c }, field, len);
          if (e) errors.push(`${at}: ${e}`);
        }
      }
      if (kind === 'ring') {
        const r = item.r as number[];
        if (Array.isArray(r) && !(r[0]! >= 0 && r[0]! < r[1]!)) errors.push(`${at}: ring needs 0 ≤ inner < outer`);
        const gap = item.gap;
        if (gap !== undefined && !(Array.isArray(gap) && gap.length === 2 && gap.every(isNum) && (gap[1] as number) > 0 && (gap[1] as number) < 360)) errors.push(`${at}: gap must be [direction°, width° in (0, 360)]`);
      }
      for (const c of copies) {
        const tilt = (c.tilt ?? item.tilt) as unknown;
        if (tilt !== undefined && !(Array.isArray(tilt) && tilt.length === 2 && tilt.every((v) => isNum(v) && Math.abs(v) <= 80))) {
          errors.push(`${at}: tilt must be [x°, y°] within ±80°`);
          break;
        }
      }
      const emit = item.emit;
      if (emit !== undefined && emit !== true && emit !== false && !(isNum(emit) && emit > 0)) errors.push(`${at}: emit must be true or a positive strength`);
    }
  });
  return errors;
}
