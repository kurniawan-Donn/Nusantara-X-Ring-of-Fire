import { createImage, type Rgba } from './image';

/**
 * Flat icons from small SVG files (tools/render/icons, Fase Aset-3). Supported on purpose only:
 * `<g>` (one layer: it gets its own outline), `<polygon points>`, `<circle cx cy r>` and
 * `<rect x y width height>` with `fill="#rrggbb"`, viewBox "0 0 64 64". Anything else is refused.
 */
interface Shape {
  fill: [number, number, number];
  inside: (x: number, y: number) => boolean;
}
const ATTRS: Record<string, readonly string[]> = {
  svg: ['xmlns', 'viewBox'],
  g: [],
  polygon: ['points', 'fill'],
  circle: ['cx', 'cy', 'r', 'fill'],
  rect: ['x', 'y', 'width', 'height', 'fill'],
};

function inPolygon(p: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i] as readonly [number, number];
    const [xj, yj] = p[j] as readonly [number, number];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function shape(tag: string, a: Record<string, string>): Shape {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(a.fill ?? '');
  if (!hex) throw new Error(`<${tag}> needs fill="#rrggbb"`);
  const fill = hex.slice(1).map((h) => parseInt(h, 16)) as [number, number, number];
  const num = (k: string) => {
    const v = Number(a[k]);
    if (a[k] === undefined || !Number.isFinite(v)) throw new Error(`<${tag}> needs a number ${k}`);
    return v;
  };
  if (tag === 'circle') {
    const [cx, cy, r] = [num('cx'), num('cy'), num('r')];
    return { fill, inside: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 < r * r };
  }
  if (tag === 'rect') {
    const [x0, y0, w, h] = [num('x'), num('y'), num('width'), num('height')];
    return { fill, inside: (x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h };
  }
  const n = (a.points ?? '').trim().split(/[\s,]+/).map(Number);
  if (n.length < 6 || n.length % 2 || !n.every(Number.isFinite)) throw new Error('<polygon> needs at least three x,y points');
  const points = Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i] as number, n[2 * i + 1] as number] as const);
  return { fill, inside: (x, y) => inPolygon(points, x, y) };
}

/** The `<g>` layers of an SVG icon, back to front, drawn `size` px wide. */
export function rasterizeSvg(source: string, size: number): Rgba[] {
  const text = source.replace(/<!--[\s\S]*?-->/g, '');
  const layers: Shape[][] = [];
  let open = false;
  let seenSvg = false;
  let at = 0;
  for (const m of text.matchAll(/<(\/?)([\w:?!-]+)([^>]*?)(\/?)>/g)) {
    if (text.slice(at, m.index).trim()) throw new Error('text is not supported');
    at = (m.index as number) + m[0].length;
    const [, close, tag, rest] = m as unknown as [string, string, string, string];
    const allowed = ATTRS[tag];
    if (!allowed) throw new Error(`<${tag}> is not supported`);
    if (close) {
      if (tag === 'g') open = false;
      continue;
    }
    const attrs = Object.fromEntries([...rest.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map((r) => [r[1] as string, r[2] as string]));
    for (const k of Object.keys(attrs)) if (!allowed.includes(k)) throw new Error(`<${tag}> attribute ${k} is not supported`);
    if (tag === 'svg') {
      if (attrs.viewBox !== '0 0 64 64') throw new Error('viewBox must be "0 0 64 64"');
      seenSvg = true;
    } else if (tag === 'g') {
      if (open) throw new Error('nested <g> is not supported');
      open = true;
      layers.push([]);
    } else {
      if (!open) throw new Error(`<${tag}> must be inside a <g>`);
      (layers.at(-1) as Shape[]).push(shape(tag, attrs));
    }
  }
  if (!seenSvg || !layers.length || layers.some((l) => !l.length)) throw new Error('needs <svg> with filled <g> layers');
  return layers.map((shapes) => {
    const img = createImage(size, size);
    const unit = 64 / size;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        for (const s of shapes) if (s.inside((x + 0.5) * unit, (y + 0.5) * unit)) img.data.set([...s.fill, 255], (y * size + x) * 4);
    return img;
  });
}
