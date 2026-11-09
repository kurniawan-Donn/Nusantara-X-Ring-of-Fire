import { useTranslation } from 'react-i18next';
import {
  FACTIONS,
  isRevealed,
  TERRAIN,
  terrainAt,
  zoneAt,
  isPassableAt,
  type MarchKind,
  type TilePoint,
  type World,
  type WorldResponse,
} from '@nusantarax/shared';

interface Props {
  world: World;
  fog: Uint8Array;
  data: WorldResponse;
  tile: TilePoint;
  onClose: () => void;
  /** Open the send-march panel for this tile. */
  onSend: (kind: MarchKind) => void;
}

/** Cities are 1 tile but drawn 2×2: any of those 4 tiles shows the city. */
const coversCity = (city: TilePoint, tile: TilePoint) => tile.x - city.x >= 0 && tile.x - city.x <= 1 && tile.y - city.y >= 0 && tile.y - city.y <= 1;

/** Info about a clicked tile. Fogged tiles show only their coordinates and zone. */
export function TileInfoPanel({ world, fog, data, tile, onClose, onSend }: Props) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);
  const zone = zoneAt(world, tile.x, tile.y);
  const revealed = isRevealed(fog, world, tile.x, tile.y);
  const terrain = terrainAt(world, tile.x, tile.y);
  const passability = TERRAIN[terrain];

  const city = data.cities.find((c) => coversCity(c, tile));
  const node = data.resourceNodes.find((n) => n.x === tile.x && n.y === tile.y);
  const fortress = data.fortresses.find((f) => f.x === tile.x && f.y === tile.y);
  const port = world.ports.flatMap((p) => (['lombok', 'sumbawa'] as const).map((side) => ({ key: p.key, side, ...p[side] }))).find((p) => p.x === tile.x && p.y === tile.y);
  const landmarks = world.landmarks.filter((l) => Math.hypot(l.x - tile.x, l.y - tile.y) <= l.radius);

  return (
    <aside className="panel building-panel tile-panel" aria-label={t('world.tileInfo')}>
      <header className="panel-header">
        <div>
          <h2>{t('world.coords', { x: tile.x, y: tile.y })}</h2>
          <p className="hud-muted">{t(`zones.${zone}`)}</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </header>

      {!revealed ? (
        <p className="fog-note">{t('world.fogged')}</p>
      ) : (
        <>
          <dl className="info-list">
            <dt>{t('world.terrain')}</dt>
            <dd>{t(`terrain.${terrain}`)}</dd>
            <dt>{t('world.movement')}</dt>
            <dd>
              {passability.passable === 'yes'
                ? t('world.speed', { value: passability.speedMultiplier })
                : passability.passable === 'port_only'
                  ? t('world.portOnly')
                  : t('world.impassable')}
            </dd>
            {port && (
              <>
                <dt>{t('terrain.port')}</dt>
                <dd>{t(`ports.${port.key}.${port.side}`)}</dd>
              </>
            )}
            {landmarks.length > 0 && (
              <>
                <dt>{t('world.landmark')}</dt>
                <dd>{landmarks.map((l) => t(`landmarks.${l.key}`)).join(', ')}</dd>
              </>
            )}
          </dl>

          {city && (
            <section className="panel-section">
              <h3>
                {city.username} {city.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}
              </h3>
              <p>
                <span className="badge" style={{ background: FACTIONS[city.faction].color }}>
                  {t(`factions.${city.faction}.name`)}
                </span>{' '}
                {city.isMine && <span className="hud-muted">{t('world.yourCity')}</span>}
              </p>
            </section>
          )}
          {node && (
            <section className="panel-section">
              <h3>{t('world.resourcePoint', { resource: t(`resources.${node.resource}`), level: node.level })}</h3>
              <p>{t('world.remaining', { amount: fmt.format(node.amount), max: fmt.format(node.maxAmount) })}</p>
            </section>
          )}
          {fortress && (
            <section className="panel-section">
              <h3>{t('world.fortress', { zone: t(`zones.${fortress.zone}`) })}</h3>
              <p>
                <span className="badge badge-npc">{t('labels.npc')}</span> {t('world.npcGarrisonLong')}
              </p>
            </section>
          )}
          {!city && !node && !fortress && <p className="hud-muted">{t('world.empty')}</p>}
        </>
      )}
      {(() => {
        const mine = city?.isMine ?? false;
        const canGather = revealed && !!node;
        // Scouting works into the fog too: walkability is static map data the client already has.
        const canScout = isPassableAt(world, tile.x, tile.y) && !mine;
        if (!canGather && !canScout) return null;
        return (
          <div className="button-row tile-actions">
            {canGather && (
              <button type="button" className="button button-primary" onClick={() => onSend('gather')}>
                {t('march.action.gather')}
              </button>
            )}
            {canScout && (
              <button type="button" className="button" onClick={() => onSend('scout')}>
                {t('march.action.scout')}
              </button>
            )}
          </div>
        );
      })()}
    </aside>
  );
}
