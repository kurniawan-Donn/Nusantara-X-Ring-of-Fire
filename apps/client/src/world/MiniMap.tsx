import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { FACTIONS, isRevealed, terrainAt, tileToScreen, type World, type WorldResponse } from '@nusantarax/shared';
import { assetManifest, cssColor } from '../assets/manifest';
import { worldBridge, type CameraRect } from '../game/worldBridge';

const style = assetManifest.placeholders.world;
const TW = style.tile.width;
const TH = style.tile.height;
const S = style.minimap.scale;

interface Props {
  world: World;
  fog: Uint8Array;
  data: WorldResponse;
  camera: CameraRect | null;
}

/**
 * The isometric map shrunk (each tile ≈ 2×1 px): revealed terrain, cities, and the camera
 * rectangle. Click to move the camera there.
 */
export function MiniMap({ world, fog, data, camera }: Props) {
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
        ctx.fillStyle = isRevealed(fog, world, x, y) ? cssColor(style.terrain[terrainAt(world, x, y)]) : cssColor(style.fog.color);
        ctx.fillRect(Math.floor((p.x - extent.minX) * S) - 1, Math.floor((p.y + TH / 2) * S), 2, 1);
      }
    }
    for (const city of data.cities) {
      const p = tileToScreen(city.x + 0.5, city.y + 0.5, TW, TH);
      ctx.fillStyle = city.isMine ? cssColor(style.minimap.ownCity) : FACTIONS[city.faction].color;
      ctx.fillRect(Math.round((p.x - extent.minX) * S) - 2, Math.round((p.y + TH / 2) * S) - 2, city.isMine ? 5 : 4, city.isMine ? 5 : 4);
    }
  }, [world, fog, data, extent, w, h]);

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
