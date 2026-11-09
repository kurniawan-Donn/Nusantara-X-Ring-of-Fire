import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  generateWorld,
  isPassableAt,
  planResourceNodes,
  RESOURCE_KEYS,
  terrainAt,
  TERRAIN_KEYS,
  WORLD,
  SUPPORTED_LANGUAGES,
  ZONE_KEYS,
  zoneAt,
  type TilePoint,
  type ZoneKey,
} from '@nusantarax/shared';
import { assetManifest, cssColor } from '../assets/manifest';
import { applyLanguage } from '../i18n';

const style = assetManifest.placeholders.world;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LabelSpec {
  text: string;
  /** Anchor (pixel centre of the labelled thing). */
  x: number;
  y: number;
  size: number;
  /** Distance from the anchor for the non-centred candidate spots. */
  gap: number;
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Draws labels in order, each at the first candidate spot (centre, above, below, right, left, further
 * above/below) that stays on the canvas and overlaps nothing placed so far. Returns labels that did not fit.
 */
function placeLabels(ctx: CanvasRenderingContext2D, specs: LabelSpec[], blocked: Rect[], width: number, height: number): string[] {
  const placed: Rect[] = [...blocked];
  const hidden: string[] = [];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const spec of specs) {
    ctx.font = `600 ${spec.size}px system-ui, "Segoe UI", sans-serif`;
    const w = ctx.measureText(spec.text).width + 6;
    const h = spec.size + 4;
    const g = spec.gap;
    const candidates: [number, number][] = [
      [0, -g],
      [0, g],
      [g + w / 2, 0],
      [-g - w / 2, 0],
      [0, -2 * g],
      [0, 2 * g],
      [0, 0],
    ];
    const spot = candidates
      .map(([dx, dy]) => ({ cx: spec.x + dx, cy: spec.y + dy }))
      .map(({ cx, cy }) => ({ cx, cy, rect: { x: cx - w / 2, y: cy - h / 2, w, h } }))
      .find(({ rect }) => rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= width && rect.y + rect.h <= height && !placed.some((p) => overlaps(p, rect)));
    if (!spot) {
      hidden.push(spec.text);
      continue;
    }
    placed.push(spot.rect);
    ctx.lineWidth = 4;
    ctx.strokeStyle = style.label.stroke;
    ctx.strokeText(spec.text, spot.cx, spot.cy);
    ctx.fillStyle = style.label.color;
    ctx.fillText(spec.text, spot.cx, spot.cy);
  }
  return hidden;
}

/**
 * Development-only top-down preview of the generated world (no login needed): terrain colours,
 * zone borders, labels for zones/landmarks/ports/fortresses, and the planned resource points.
 */
export function DevMapPage() {
  const { t, i18n } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cell, setCell] = useState(8);
  const [showNodes, setShowNodes] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [showZones, setShowZones] = useState(true);
  const [hover, setHover] = useState<TilePoint | null>(null);
  const [hiddenLabels, setHiddenLabels] = useState<string[]>([]);

  const world = useMemo(() => generateWorld(), []);
  const nodes = useMemo(() => planResourceNodes(world), [world]);

  const stats = useMemo(() => {
    const terrainCounts = Object.fromEntries(TERRAIN_KEYS.map((key) => [key, 0])) as Record<string, number>;
    const zones = Object.fromEntries(ZONE_KEYS.map((zone) => [zone, { tiles: 0, land: 0, walkable: 0, sx: 0, sy: 0 }])) as Record<
      ZoneKey,
      { tiles: number; land: number; walkable: number; sx: number; sy: number }
    >;
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const terrain = terrainAt(world, x, y);
        terrainCounts[terrain] = (terrainCounts[terrain] ?? 0) + 1;
        const z = zones[zoneAt(world, x, y)];
        z.tiles++;
        if (terrain !== 'sea') {
          z.land++;
          z.sx += x;
          z.sy += y;
        }
        if (isPassableAt(world, x, y)) z.walkable++;
      }
    }
    return { terrainCounts, zones };
  }, [world]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = world.width * cell;
    canvas.height = world.height * cell;

    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        ctx.fillStyle = cssColor(style.terrain[terrainAt(world, x, y)]);
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }

    if (showGrid) {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= world.width; x++) {
        ctx.beginPath();
        ctx.moveTo(x * cell + 0.5, 0);
        ctx.lineTo(x * cell + 0.5, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y <= world.height; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * cell + 0.5);
        ctx.lineTo(canvas.width, y * cell + 0.5);
        ctx.stroke();
      }
    }

    if (showZones) {
      ctx.strokeStyle = cssColor(style.zoneLine);
      ctx.lineWidth = Math.max(1, cell / 5);
      ctx.setLineDash([cell / 2, cell / 3]);
      ctx.beginPath();
      for (let y = 0; y < world.height; y++) {
        for (let x = 0; x < world.width; x++) {
          const zone = zoneAt(world, x, y);
          if (x + 1 < world.width && zoneAt(world, x + 1, y) !== zone) {
            ctx.moveTo((x + 1) * cell, y * cell);
            ctx.lineTo((x + 1) * cell, (y + 1) * cell);
          }
          if (y + 1 < world.height && zoneAt(world, x, y + 1) !== zone) {
            ctx.moveTo(x * cell, (y + 1) * cell);
            ctx.lineTo((x + 1) * cell, (y + 1) * cell);
          }
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (showNodes) {
      for (const node of nodes) {
        const radius = Math.max(1.5, cell * (0.18 + node.level * 0.035));
        ctx.beginPath();
        ctx.arc(node.x * cell + cell / 2, node.y * cell + cell / 2, radius, 0, Math.PI * 2);
        ctx.fillStyle = cssColor(style.resources[node.resource]);
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Ports, fortresses
    for (const pair of world.ports) {
      for (const p of [pair.lombok, pair.sumbawa]) {
        ctx.fillStyle = cssColor(style.terrain.port);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x * cell - cell / 2, p.y * cell - cell / 2, cell * 2, cell * 2);
        ctx.fillRect(p.x * cell - cell / 2, p.y * cell - cell / 2, cell * 2, cell * 2);
      }
      ctx.strokeStyle = cssColor(style.terrain.port);
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(pair.lombok.x * cell + cell, pair.lombok.y * cell + cell / 2);
      ctx.lineTo(pair.sumbawa.x * cell, pair.sumbawa.y * cell + cell / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const fort of world.fortresses) {
      const cx = fort.x * cell + cell / 2;
      const cy = fort.y * cell + cell / 2;
      ctx.fillStyle = cssColor(style.fortress);
      ctx.beginPath();
      ctx.moveTo(cx, cy - cell * 1.2);
      ctx.lineTo(cx + cell * 1.1, cy + cell * 0.8);
      ctx.lineTo(cx - cell * 1.1, cy + cell * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.stroke();
    }

    // Labels: placed greedily by priority at the first candidate spot that collides with nothing
    // already placed (markers included). Labels that fit nowhere are listed in the hover bar instead.
    const specs: LabelSpec[] = [];
    const small = style.label.fontSize - 1;
    if (showZones) {
      for (const zone of ZONE_KEYS) {
        const z = stats.zones[zone];
        // Tambora's zone label would repeat the landmark name.
        if (world.landmarks.some((l) => t(`landmarks.${l.key}`) === t(`zones.${zone}`))) continue;
        const [cx, cy] = z.land === 0 ? [62.5, 32] : [z.sx / z.land + 0.5, z.sy / z.land + 0.5];
        specs.push({ text: t(`zones.${zone}`).toUpperCase(), x: cx * cell, y: cy * cell, size: Math.max(11, cell * 1.5), gap: cell * 5 });
      }
    }
    for (const landmark of world.landmarks) {
      specs.push({ text: t(`landmarks.${landmark.key}`), x: (landmark.x + 0.5) * cell, y: (landmark.y + 0.5) * cell, size: style.label.fontSize, gap: cell * 2.5 });
    }
    for (const fort of world.fortresses) {
      specs.push({ text: t('world.fortress', { zone: t(`zones.${fort.zone}`) }), x: (fort.x + 0.5) * cell, y: (fort.y + 0.5) * cell, size: small, gap: cell * 1.8 });
    }
    for (const pair of world.ports) {
      specs.push({ text: t(`ports.${pair.key}.lombok`), x: (pair.lombok.x + 0.5) * cell, y: (pair.lombok.y + 0.5) * cell, size: small, gap: cell * 1.6 });
      specs.push({ text: t(`ports.${pair.key}.sumbawa`), x: (pair.sumbawa.x + 0.5) * cell, y: (pair.sumbawa.y + 0.5) * cell, size: small, gap: cell * 1.6 });
    }
    const markers: Rect[] = [
      ...world.ports.flatMap((p) => [p.lombok, p.sumbawa]).map((p) => ({ x: p.x * cell - cell / 2, y: p.y * cell - cell / 2, w: cell * 2, h: cell * 2 })),
      ...world.fortresses.map((f) => ({ x: f.x * cell - cell * 0.6, y: f.y * cell - cell * 0.7, w: cell * 2.2, h: cell * 2 })),
    ];
    const hidden = placeLabels(ctx, specs, markers, canvas.width, canvas.height);
    setHiddenLabels(hidden);
  }, [world, nodes, stats, cell, showGrid, showNodes, showZones, t, i18n.resolvedLanguage]);

  function onMove(event: MouseEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / cell);
    const y = Math.floor((event.clientY - rect.top) / cell);
    setHover(x >= 0 && y >= 0 && x < world.width && y < world.height ? { x, y } : null);
  }

  const hoverNode = hover ? nodes.find((n) => n.x === hover.x && n.y === hover.y) : undefined;
  // Named things near the cursor (always available, also for labels that did not fit).
  const nearby = hover
    ? [
        ...world.landmarks.filter((l) => Math.hypot(l.x - hover.x, l.y - hover.y) <= l.radius).map((l) => t(`landmarks.${l.key}`)),
        ...world.fortresses
          .filter((f) => Math.max(Math.abs(f.x - hover.x), Math.abs(f.y - hover.y)) <= 1)
          .map((f) => t('world.fortress', { zone: t(`zones.${f.zone}`) })),
        ...world.ports.flatMap((p) =>
          (['lombok', 'sumbawa'] as const)
            .filter((side) => Math.max(Math.abs(p[side].x - hover.x), Math.abs(p[side].y - hover.y)) <= 1)
            .map((side) => t(`ports.${p.key}.${side}`)),
        ),
      ]
    : [];
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);

  return (
    <div className="dev-map-page">
      <header className="dev-map-header">
        <h1>{t('devMap.title')}</h1>
        <span className="hud-muted">
          {t('devMap.meta', { seed: world.seed, version: world.generatorVersion, width: world.width, height: world.height })}
        </span>
        <label>
          {t('devMap.cell')}{' '}
          <input type="range" min={4} max={12} value={cell} onChange={(e) => setCell(Number(e.target.value))} /> {cell}px
        </label>
        <label>
          <input type="checkbox" checked={showZones} onChange={(e) => setShowZones(e.target.checked)} /> {t('devMap.showZones')}
        </label>
        <label>
          <input type="checkbox" checked={showNodes} onChange={(e) => setShowNodes(e.target.checked)} /> {t('devMap.showNodes')}
        </label>
        <label>
          <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> {t('devMap.showGrid')}
        </label>
        <span className="hud-row">
          {SUPPORTED_LANGUAGES.map((language) => (
            <button
              key={language}
              type="button"
              className="lang-button"
              aria-pressed={i18n.resolvedLanguage === language}
              onClick={() => void applyLanguage(language)}
            >
              {t(`language.${language}`)}
            </button>
          ))}
        </span>
      </header>

      <div className="dev-map-hover">
        {hover ? (
          <>
            <strong>
              ({hover.x}, {hover.y})
            </strong>{' '}
            · {t(`zones.${zoneAt(world, hover.x, hover.y)}`)} · {t(`terrain.${terrainAt(world, hover.x, hover.y)}`)}
            {hoverNode && (
              <>
                {' '}
                · {t(`resources.${hoverNode.resource}`)} Lv {hoverNode.level} ({fmt.format(hoverNode.amount)})
              </>
            )}
            {nearby.length > 0 && (
              <>
                {' '}
                · <strong>{nearby.join(' · ')}</strong>
              </>
            )}
          </>
        ) : (
          <span className="hud-muted">
            {t('devMap.hoverHint')}
            {hiddenLabels.length > 0 && <> {t('devMap.hiddenLabels', { count: hiddenLabels.length, names: hiddenLabels.join(', ') })}</>}
          </span>
        )}
      </div>

      <div className="dev-map-canvas-wrap">
        <canvas ref={canvasRef} onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
      </div>

      <div className="dev-map-panels">
        <section>
          <h2>{t('devMap.terrainLegend')}</h2>
          <ul className="legend">
            {TERRAIN_KEYS.map((key) => (
              <li key={key}>
                <span className="swatch" style={{ background: cssColor(style.terrain[key]) }} />
                {t(`terrain.${key}`)} <span className="hud-muted">({fmt.format(stats.terrainCounts[key] ?? 0)})</span>
              </li>
            ))}
            <li>
              <span className="swatch swatch-fort" style={{ background: cssColor(style.fortress) }} />
              {t('devMap.fortressLegend')}
            </li>
          </ul>
          <h2>{t('devMap.resourceLegend')}</h2>
          <ul className="legend">
            {RESOURCE_KEYS.map((key) => (
              <li key={key}>
                <span className="swatch swatch-round" style={{ background: cssColor(style.resources[key]) }} />
                {t(`resources.${key}`)} ({nodes.filter((n) => n.resource === key).length})
              </li>
            ))}
          </ul>
          <p className="hud-muted small">{t('devMap.nodeSizeNote')}</p>
        </section>

        <section>
          <h2>{t('devMap.zoneStats')}</h2>
          <table className="effects">
            <thead>
              <tr>
                <th scope="col">{t('devMap.zone')}</th>
                <th scope="col">{t('devMap.land')}</th>
                <th scope="col">{t('devMap.walkable')}</th>
                <th scope="col">{t('devMap.nodes')}</th>
                <th scope="col">{t('devMap.levels')}</th>
              </tr>
            </thead>
            <tbody>
              {ZONE_KEYS.map((zone) => {
                const zoneNodes = nodes.filter((n) => n.zone === zone);
                const levels = zoneNodes.map((n) => n.level);
                return (
                  <tr key={zone}>
                    <th scope="row">{t(`zones.${zone}`)}</th>
                    <td>{fmt.format(stats.zones[zone].land)}</td>
                    <td>{fmt.format(stats.zones[zone].walkable)}</td>
                    <td>{zoneNodes.length}</td>
                    <td>{levels.length ? `${Math.min(...levels)}–${Math.max(...levels)}` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section>
          <h2>{t('devMap.ports')}</h2>
          <ul className="legend">
            {world.ports.map((pair) => (
              <li key={pair.key}>
                {t(`ports.${pair.key}.lombok`)} ({pair.lombok.x}, {pair.lombok.y}) ↔ {t(`ports.${pair.key}.sumbawa`)} ({pair.sumbawa.x},{' '}
                {pair.sumbawa.y})
              </li>
            ))}
          </ul>
          <h2>{t('devMap.fortresses')}</h2>
          <ul className="legend">
            {world.fortresses.map((fort) => (
              <li key={fort.zone}>
                {t('world.fortress', { zone: t(`zones.${fort.zone}`) })} ({fort.x}, {fort.y})
              </li>
            ))}
          </ul>
          <p className="hud-muted small">{t('devMap.orientationNote', { radius: WORLD.fog.cityRevealRadius })}</p>
        </section>
      </div>
    </div>
  );
}
