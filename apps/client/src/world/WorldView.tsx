import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  decodeFog,
  FACTIONS,
  generateWorld,
  isRevealed,
  revealTiles,
  WORLD,
  worldResponseSchema,
  zoneAt,
  type MarchKind,
  type TilePoint,
  type WorldFogEvent,
  type WorldResponse,
} from '@nusantarax/shared';
import { api, ApiError } from '../api/client';
import { useCity } from '../city/CityContext';
import { CityHud } from '../city/CityHud';
import { eruptionCycles } from '../city/hooks';
import type { PanelTarget } from '../city/panelTarget';
import { worldBridge, type CameraRect, type MarchViewModel, type WorldFind, type WorldViewModel } from '../game/worldBridge';
import { findOnMap } from '../quests/questView';
import { socket } from '../net/socket';
import { FormError } from '../ui/FormError';
import { HudSlot } from '../ui/HudLayout';
import { NoticeToast } from '../ui/NoticeToast';
import { markerViews } from './markers';
import { MiniMap } from './MiniMap';
import { SendMarchPanel } from './SendMarchPanel';
import { TileInfoPanel } from './TileInfoPanel';

const hexToNumber = (css: string) => Number.parseInt(css.replace('#', ''), 16);
/** Batch object refreshes after fog/march changes. */
const REFRESH_DEBOUNCE_MS = 1500;
/** Other players' marches appear on the next refresh at the latest. DESIGN-TODO: push instead of poll. */
const REFRESH_INTERVAL_MS = 10_000;

/** World map screen: fetches fog + visible objects, feeds the Phaser scene, shows HUD panels. */
export function WorldView({ onOpenInCity }: { onOpenInCity: (target: PanelTarget) => void }) {
  const { t } = useTranslation();
  const { city, clockOffsetMs } = useCity();
  const [data, setData] = useState<WorldResponse | null>(null);
  const [fog, setFog] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<TilePoint | null>(null);
  const [sending, setSending] = useState<{ kind: MarchKind; target: TilePoint } | null>(null);
  const [hover, setHover] = useState<TilePoint | null>(null);
  const [camera, setCamera] = useState<CameraRect | null>(null);
  /** A quest's "Pergi" found nothing of its kind in the revealed area. */
  const [notFound, setNotFound] = useState<{ find: WorldFind; id: number } | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await api('GET', '/api/world', worldResponseSchema);
      // Terrain is regenerated locally: both sides must run the same generator.
      if (response.seed !== WORLD.seed || response.generatorVersion !== WORLD.generatorVersion) {
        setError('world.versionMismatch');
        return;
      }
      setData(response);
      setFog(decodeFog(response.fog, generateWorld(response.seed)));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
    }
  }, []);

  // Phase 11E: a quest's "Pergi" asks for the nearest camp / resource point once the map data is in.
  useEffect(() => {
    if (!data) return;
    const apply = (find: WorldFind) => {
      const tile = findOnMap(data, find);
      if (!tile) {
        setNotFound({ find, id: Date.now() });
        return;
      }
      worldBridge.requestFocus(tile);
      setSending(null);
      setSelected(tile);
    };
    const pending = worldBridge.takePendingFind();
    if (pending) apply(pending);
    return worldBridge.find.on((find) => {
      worldBridge.takePendingFind();
      apply(find);
    });
  }, [data]);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) return;
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      void load();
    }, REFRESH_DEBOUNCE_MS);
  }, [load]);

  useEffect(() => {
    // Another tile was clicked: leave the send panel, which would still show the old target.
    const pickTile = (tile: TilePoint | null) => {
      setSelected(tile);
      setSending((current) => (current && tile && current.target.x === tile.x && current.target.y === tile.y ? current : null));
    };
    const first = setTimeout(() => void load(), 0);
    const offs = [worldBridge.select.on(pickTile), worldBridge.hover.on(setHover), worldBridge.camera.on(setCamera)];
    // Fog opens immediately (only the touched chunks redraw); new objects come with the next refresh.
    const onFog = (event: WorldFogEvent) => {
      setFog((current) => {
        if (!current) return current;
        const next = Uint8Array.from(current);
        revealTiles(next, WORLD, event.tiles.map(([x, y]) => ({ x, y })));
        return next;
      });
      scheduleRefresh();
    };
    socket.on('world:fog', onFog);
    // Joining/leaving changes the shared fog and who counts as an ally.
    const onAlliance = () => void load();
    socket.on('alliance:changed', onAlliance);
    // Eruption Material appears / vanishes with the stage changes.
    socket.on('eruption:changed', onAlliance);
    // Reconnected after a lost connection: reload fog and objects.
    socket.on('connect', onAlliance);
    const poll = setInterval(() => void load(), REFRESH_INTERVAL_MS);
    return () => {
      for (const off of offs) off();
      socket.off('world:fog', onFog);
      socket.off('alliance:changed', onAlliance);
      socket.off('eruption:changed', onAlliance);
      socket.off('connect', onAlliance);
      clearInterval(poll);
      clearTimeout(first);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = null;
    };
  }, [load, scheduleRefresh]);

  // Own marches changing (sent, arrived, recalled, home) → refresh visible objects too.
  const marchSignature = (city?.marches ?? []).map((m) => `${m.id}:${m.status}`).join('|');
  useEffect(() => {
    if (marchSignature !== '') scheduleRefresh();
  }, [marchSignature, scheduleRefresh]);

  const world = useMemo(() => (data ? generateWorld(data.seed) : null), [data]);

  const view = useMemo<WorldViewModel | null>(() => {
    if (!data || !world || !fog || !city) return null;
    const own: MarchViewModel[] = city.marches.map((m) => ({
      id: m.id,
      isMine: true,
      isAlly: false,
      color: hexToNumber(FACTIONS[city.faction].color),
      path: m.status === 'garrison' ? m.path.slice(-1) : m.path,
      times: m.status === 'garrison' ? [0] : m.times,
      startsAt: Date.parse(m.startsAt),
      stationary: m.status === 'gathering' || m.status === 'garrison',
      target: m.target,
      label: t(`march.kind.${m.kind}`),
    }));
    // Own marches come from the (fresher) city state; others from /api/world.
    const others: MarchViewModel[] = data.marches
      .filter((m) => !m.isMine)
      .map((m) => ({
        id: m.id,
        isMine: false,
        isAlly: m.isAlly,
        color: hexToNumber(FACTIONS[m.faction].color),
        path: m.status === 'garrison' ? m.path.slice(-1) : m.path,
        times: m.status === 'garrison' ? [0] : m.times,
        startsAt: Date.parse(m.startsAt),
        stationary: m.status === 'gathering' || m.status === 'garrison',
        target: m.target,
        label: m.isBot ? `${m.username} ${t('labels.bot')}` : m.username,
      }));
    return {
      world,
      fog,
      selected,
      myCity: data.myCity,
      clockOffsetMs,
      marches: [...own, ...others],
      cities: data.cities.map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        isMine: c.isMine,
        isAlly: c.isAlly,
        shielded: c.shielded,
        color: hexToNumber(FACTIONS[c.faction].color),
        label: [c.allianceTag ? `[${c.allianceTag}]` : '', c.username, c.isBot ? t('labels.bot') : ''].filter(Boolean).join(' '),
      })),
      nodes: data.resourceNodes.map((node) => ({
        id: node.id,
        x: node.x,
        y: node.y,
        resource: node.resource,
        level: node.level,
        label: node.material ? t('eruption.materialShort') : t('city.levelShort', { level: node.level }),
        material: node.material !== null,
      })),
      eruptionCycles: eruptionCycles(city.eruption),
      camps: data.camps.map((camp) => ({
        id: camp.id,
        x: camp.x,
        y: camp.y,
        level: camp.level,
        label: `${t('labels.npc')} ${t('world.campShort', { level: camp.level })}`,
      })),
      fortresses: data.fortresses.map((fort) => ({
        id: fort.id,
        x: fort.x,
        y: fort.y,
        owner: fort.owner ? (fort.owner.isMine ? ('mine' as const) : ('other' as const)) : ('npc' as const),
        label: `${t('world.fortress', { zone: t(`zones.${fort.zone}`) })}\n${fort.owner ? `[${fort.owner.tag}]` : t(fort.npcPresent ? 'world.npcGarrison' : 'world.npcAwayShort')}`,
      })),
      territories: data.territories.map((tr) => ({ zone: tr.zone, isMine: tr.isMine })),
      markers: markerViews(world, fog, data, t),
    };
  }, [data, world, fog, city, selected, clockOffsetMs, t]);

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

  const notFoundText = notFound ? t(`world.notFound.${notFound.find.kind === 'camp' ? 'camp' : notFound.find.material ? 'material' : 'resource'}`, { level: notFound.find.kind === 'camp' ? notFound.find.minLevel : 0 }) : '';

  return (
    <>
      <NoticeToast className="toast-quests" notice={notFound ? { text: notFoundText, id: notFound.id } : null} />
      <CityHud onOpen={onOpenInCity} onFocusMarch={(tile) => worldBridge.centerOnTile.emit(tile)} onGoHome={() => data?.myCity && worldBridge.centerOnTile.emit(data.myCity)} />

      <HudSlot name="leftBottom">
      {data && world && fog && <MiniMap world={world} fog={fog} data={data} markers={view?.markers ?? []} camera={camera} />}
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
        {!data && !error && <span className="hud-muted">{t('common.loading')}</span>}
      </div>
      </HudSlot>

      {data && world && fog && (
        <>
          {sending ? (
            <SendMarchPanel
              key={`${sending.kind}:${sending.target.x},${sending.target.y}`}
              kind={sending.kind}
              target={sending.target}
              world={world}
              fog={fog}
              data={data}
              onOpenHospital={() => onOpenInCity({ plotId: 'field_hospital', tab: 'building' })}
              onClose={() => setSending(null)}
              onSent={() => {
                setSending(null);
                setSelected(null);
                scheduleRefresh();
              }}
            />
          ) : (
            selected && (
              <TileInfoPanel
                world={world}
                fog={fog}
                data={data}
                tile={selected}
                onClose={() => setSelected(null)}
                onSend={(kind) => setSending({ kind, target: selected })}
              />
            )
          )}
        </>
      )}
    </>
  );
}
