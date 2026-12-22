import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateRecipe } from '../src/recipe';
import { RENDER } from '../src/spec';

const palette = RENDER.palette;
const base = { name: 'x', key: 'cityart.b.hq.1' };

describe('validateRecipe', () => {
  it('accepts models and complete shapes', () => {
    const items = [
      { model: 'kenney/a.glb', at: [0, 0], default: 'wood' },
      { shape: 'ring', r: [1, 1.4], h: 0.4, gap: [90, 40], color: 'basalt' },
      { shape: 'cylinder', r: 0.3, h: 2, tip: 0.4, color: 'stone', copies: [{ at: [0.5, 0] }, { at: [-0.5, 0], h: 1 }] },
      { shape: 'gable', size: [1, 0.6], h: 0.5, roof: 0.5, color: 'wood', roofColor: 'ijuk' },
      { shape: 'sphere', r: 0.2, color: 'glow_ember', emit: 2 },
      { shape: 'box', size: [0.05, 0.05], h: 1.5, color: 'wood', copies: [{ at: [0.3, 0], tilt: [-12, 0] }, { at: [-0.3, 0], tilt: [12, 0] }] },
    ];
    expect(validateRecipe({ ...base, items }, palette)).toEqual([]);
  });

  it('rejects broken items', () => {
    const items = [
      { model: 'a.glb', shape: 'box' },
      { shape: 'tower', color: 'stone' },
      { shape: 'ring', r: [1.4, 1], h: 0.4, color: 'stone' },
      { shape: 'box', size: [1], h: 1, color: 'stone' },
      { shape: 'cylinder', r: 0.3, h: 1, color: 'magenta' },
      { shape: 'sphere', r: 0.2, color: 'steam', emit: -1 },
      { shape: 'ring', r: [1, 1.4], h: 0.4, color: 'stone', gap: [0, 360] },
      { shape: 'box', size: [0.1, 0.1], h: 1, color: 'wood', tilt: [95, 0] },
    ];
    const errors = validateRecipe({ ...base, items }, palette);
    expect(errors).toHaveLength(8);
    expect(validateRecipe({ name: '', key: 'b.hq', items: [] }, palette)).toEqual(['name missing', 'key must start with cityart.', 'items missing']);
  });

  it('every recipe in tools/render/recipes is valid', () => {
    const dir = join(__dirname, '..', 'recipes');
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
      expect([f, validateRecipe(JSON.parse(readFileSync(join(dir, f), 'utf8')), palette)]).toEqual([f, []]);
    }
  });
});
