import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  decodeFog,
  FACTIONS,
  generateWorld,
  isRevealed,
  WORLD,
  worldResponseSchema,
  zoneAt,
  type TilePoint,
  type WorldResponse,
} from '@nusantarax/shared';
import { api, ApiError } from '../api/client';
import { worldBridge, type CameraRect, type WorldViewModel } from '../game/worldBridge';
import { CityHud } from '../city/CityHud';
import type { PanelTarget } from '../city/panelTarget';
import { FormError } from '../ui/FormError';
import { MiniMap } from './MiniMap';
import { TileInfoPanel } from './TileInfoPanel';

const hexToNumber = (css: string) => Number.parseInt(css.replace('#', ''), 16);

/** World map screen: fetches fog + visible objects, feeds the Phaser scene, shows HUD panels. */
export function WorldView({ onOpenInCity }: { onOpenInCity: (target: PanelTarget) => void }) {
  const { t } = useTranslation();
  const [data, setData] = useState<WorldResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<TilePoint | null>(null);
  const [hover, setHover] = useState<TilePoint | null>(null);
  const [camera, setCamera] = useState<CameraRect | null>(null);

  useEffect(() => {
    let active = true;
    api('GET', '/api/world', worldResponseSchema).then(
      (response) => {
        if (!active) return;
        // Terrain is regenerated locally: both sides must run the same generator.
        if (response.seed !== WORLD.seed || response.generatorVersion !== WORLD.generatorVersion) {
          setError('world.versionMismatch');
          return;
        }
        setData(response);
      },
      (err: unknown) => {
        if (active) setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
      },
    );
    const offs = [worldBridge.select.on(setSelected), worldBridge.hover.on(setHover), worldBridge.camera.on(setCamera)];
    return () => {
      active = false;
      for (const off of offs) off();
    };
  }, []);

  const world = useMemo(() => (data ? generateWorld(data.seed) : null), [data]);
  const fog = useMemo(() => (data && world ? decodeFog(data.fog, world) : null), [data, world]);

  const view = useMemo<WorldViewModel | null>(() => {
    if (!data || !world || !fog) return null;
    return {
      world,
      fog,
      selected,
      myCity: data.myCity,
      cities: data.cities.map((city) => ({
        id: city.id,
        x: city.x,
        y: city.y,
        isMine: city.isMine,
        color: hexToNumber(FACTIONS[city.faction].color),
        label: city.isBot ? `${city.username} ${t('labels.bot')}` : city.username,
      })),
      nodes: data.resourceNodes.map((node) => ({
        id: node.id,
        x: node.x,
        y: node.y,
        resource: node.resource,
        level: node.level,
        label: t('city.levelShort', { level: node.level }),
      })),
      fortresses: data.fortresses.map((fort) => ({
        id: fort.id,
        x: fort.x,
        y: fort.y,
        label: `${t('world.fortress', { zone: t(`zones.${fort.zone}`) })}\n${t('world.npcGarrison')}`,
      })),
    };
  }, [data, world, fog, selected, t]);

  useEffect(() => {
    if (view) worldBridge.view.emit(view);
  }, [view]);

  // "X · Y · Zone[ · Fogged]" — parts are only joined when present, so no stray separators.
  const cursorText =
    hover && world && fog
      ? [
          t('world.coordX', { x: hover.x }),
          t('world.coordY', { y: hover.y }),
          t(`zones.${zoneAt(world, hover.x, hover.y)}`),
          isRevealed(fog, world, hover.x, hover.y) ? '' : t('world.foggedShort'),
        ]
          .filter((part) => part.length > 0)
          .join(' · ')
      : '';

  return (
    <>
      <CityHud onOpen={onOpenInCity} />

      <div className="hud world-bottom-left">
        {data?.myCity && (
          <button
            type="button"
            className="button button-small"
            onClick={() => data.myCity && worldBridge.centerOnTile.emit({ x: data.myCity.x + 0.5, y: data.myCity.y + 0.5 })}
          >
            {t('world.goToMyCity')}
          </button>
        )}
        <div className="world-cursor" aria-live="off">
          {cursorText ? <strong>{cursorText}</strong> : <span className="hud-muted">{t('world.cursorHint')}</span>}
        </div>
        <FormError messageKey={error ?? undefined} />
      </div>

      {data && world && fog && (
        <>
          <MiniMap world={world} fog={fog} data={data} camera={camera} />
          {selected && <TileInfoPanel world={world} fog={fog} data={data} tile={selected} onClose={() => setSelected(null)} />}
        </>
      )}
    </>
  );
}
