import { describe, expect, it } from 'vitest';
import { CITY_PLOTS, cityGroundAt } from '@nusantarax/shared';
import { clearOfPlots, groundProps, PROP_KINDS, PROP_RULES } from '../src/props';
import { RENDER } from '../src/spec';

describe('ground props (Fase Aset-3)', () => {
  const props = groundProps();

  it('places most of the planned props, in every district', () => {
    const planned = Object.values(PROP_KINDS).reduce((s, k) => s + Object.values(k.count).reduce((a, b) => a + b, 0), 0);
    expect(props.length).toBeGreaterThanOrEqual(planned * 0.85);
    expect(new Set(props.map((p) => p.kind)).size).toBe(Object.keys(PROP_KINDS).length);
  });

  it('keeps the whole picture of a prop off every plot, hidden ones included', () => {
    for (const p of props) {
      // Independent of clearOfPlots: sample the picture from the foot to the top (1 BU up = 78.4 px = 1.225 tiles back).
      for (let t = 0; t <= 1; t += 0.05)
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const x = p.x - t * p.height * 1.2247 + dx * p.radius;
          const y = p.y - t * p.height * 1.2247 + dy * p.radius;
          const hit = CITY_PLOTS.find((q) => x > q.tileX && x < q.tileX + q.size && y > q.tileY && y < q.tileY + q.size);
          expect(hit?.id, `${p.kind} at ${p.x},${p.y}`).toBeUndefined();
        }
    }
  });

  it('a tall prop just in front of a plot is refused, a low one further away is not', () => {
    const p = CITY_PLOTS[0]!;
    expect(clearOfPlots(p.tileX + 1, p.tileY + p.size + 0.4, 0.1, 0.6)).toBe(false);
    expect(clearOfPlots(p.tileX + 1, p.tileY + p.size + 0.4, 0.1, 0.05)).toBe(true);
  });

  it('stays off the wheel tracks: never on the ring road or the wall, on avenues only at the edge', () => {
    for (const p of props) {
      const kind = cityGroundAt(Math.floor(p.x), Math.floor(p.y));
      expect(['ring_road', 'wall', 'outside'], `${p.kind} at ${p.x},${p.y}`).not.toContain(kind);
      if (kind !== 'avenue') continue;
      const e = PROP_RULES.avenueEdge;
      const sides = [[e, 0], [-e, 0], [0, e], [0, -e]].map(([dx, dy]) => cityGroundAt(Math.floor(p.x + dx!), Math.floor(p.y + dy!)));
      expect(sides.some((s) => s !== 'avenue'), `${p.kind} in the middle of an avenue`).toBe(true);
    }
  });

  it('is low, does not overlap itself, and uses palette colours without a glow', () => {
    for (const [i, p] of props.entries()) {
      expect(p.height).toBeLessThanOrEqual(PROP_RULES.maxHeight);
      expect(Object.keys(RENDER.palette)).toContain(p.color);
      expect(p.color).not.toMatch(/glow|ember/);
      for (const q of props.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(p.radius + q.radius);
    }
  });
});
