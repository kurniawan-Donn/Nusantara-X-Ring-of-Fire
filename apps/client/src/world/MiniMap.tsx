import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { FACTIONS, isRevealed, terrainAt, tileToScreen, type World, type WorldResponse } from '@nusantarax/shared';
import { assetManifest, cssColor } from '../assets/manifest';
import type { MapMarkerView } from '../game/mapMarkers';
import { worldBridge, type CameraRect } from '../game/worldBridge';

const style = assetManifest.placeholders.world;
const TW = style.tile.width;
const TH = style.tile.height;
const S = style.minimap.scale;

/** Mixes `over` onto `base` with the given opacity (0xRRGGBB colours). */
function blend(base: number, over: number, alpha: number): number {
  const mix = (shift: number) => Math.round(((base >> shift) & 0xff) * (1 - alpha) + ((over >> shift) & 0xff) * alpha);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

interface Props {
  world: World;
  fog: Uint8Array;
  data: WorldResponse;
  /** Fortress markers (shown through the fog). */
  markers: readonly MapMarkerView[];
  camera: CameraRect | null;
}

/**
 * The isometric map shrunk (each tile ≈ 2×1 px): revealed terrain, cities, and the camera
 * rectangle. Click to move the camera there.
 */
export function MiniMap({ world, fog, data, markers, camera }: Props) {
  const { t } = useTranslation();
  const baseRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);

  // World-pixel extent of the isometric map.
  const extent = useMemo(() => {
    const minX = -world.height * (TW / 2);
    const width = (world.width + world.height) * (TW / 2);
    const height = (world.width + world.height) * (TH / 2);
    return { minX, width, height };
  }, [world]);
  const w = Math.ceil(extent.width * S);
  const h = Math.ceil(extent.height * S);

  useEffect(() => {
    const ctx = baseRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const p = tileToScreen(x, y, TW, TH);
        const terrain = style.terrain[terrainAt(world, x, y)];
        ctx.fillStyle = cssColor(isRevealed(fog, world, x, y) ? terrain : blend(terrain, style.fog.color, style.minimap.fogAlpha));
        ctx.fillRect(Math.floor((p.x - extent.minX) * S) - 1, Math.floor((p.y + TH / 2) * S), 2, 1);
      }
    }
    // Own city last and larger, with a dark outline so it stands out on any terrain.
    for (const city of [...data.cities].sort((a, b) => Number(a.isMine) - Number(b.isMine))) {
      const p = tileToScreen(city.x + 1, city.y + 1, TW, TH);
      const size = city.isMine ? style.minimap.ownCitySize : style.minimap.citySize;
      const cx = Math.round((p.x - extent.minX) * S);
      const cy = Math.round(p.y * S);
      if (city.isMine) {
        ctx.fillStyle = '#000';
        ctx.fillRect(cx - size / 2 - 1, cy - size / 2 - 1, size + 2, size + 2);
      }
      ctx.fillStyle = city.isMine ? cssColor(style.minimap.ownCity) : FACTIONS[city.faction].color;
      ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
    }
    // Map markers (fortresses): always shown. Hollow while veiled by the fog; the colour is the
    // public owner of the zone (ally / enemy) or the neutral fortress colour.
    const ms = style.marker.minimap;
    for (const marker of markers) {
      const p = tileToScreen(marker.x, marker.y, TW, TH);
      const cx = Math.round((p.x - extent.minX) * S) + 0.5;
      const cy = Math.round((p.y + TH / 2) * S) + 0.5;
      const color = marker.owner === 'mine' ? style.fortressOwned.ally : marker.owner === 'other' ? style.fortressOwned.enemy : marker.veiled ? ms.veiled : ms.neutral;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ms.size);
      ctx.lineTo(cx + ms.size, cy);
      ctx.lineTo(cx, cy + ms.size);
      ctx.lineTo(cx - ms.size, cy);
      ctx.closePath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = ms.outline;
      ctx.stroke();
      if (marker.veiled) {
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = cssColor(color);
        ctx.stroke();
      } else {
        ctx.fillStyle = cssColor(color);
        ctx.fill();
      }
    }
  }, [world, fog, data, markers, extent, w, h]);

  useEffect(() => {
    const ctx = overlayRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (!camera) return;
    ctx.strokeStyle = style.minimap.camera;
    ctx.lineWidth = 1;
    ctx.strokeRect((camera.x - extent.minX) * S + 0.5, camera.y * S + 0.5, camera.width * S, camera.height * S);
  }, [camera, extent, w, h]);

  function jump(event: MouseEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) / rect.width) * w;
    const my = ((event.clientY - rect.top) / rect.height) * h;
    worldBridge.centerOnPoint.emit({ x: mx / S + extent.minX, y: my / S });
  }

  return (
    <div className="hud minimap" aria-label={t('world.minimap')}>
      <div className="minimap-canvas" style={{ width: w, height: h }}>
        <canvas ref={baseRef} width={w} height={h} />
        <canvas ref={overlayRef} width={w} height={h} onClick={jump} title={t('world.minimapHint')} />
      </div>
    </div>
  );
}
