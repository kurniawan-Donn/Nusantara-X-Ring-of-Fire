import { useTranslation } from 'react-i18next';
import { Drawer } from '../ui/Drawer';
import { heldSince, markerOwner } from './markers';
import { HeldSince } from './HeldSince';
import {
  campAttackStaminaCost,
  campReward,
  FACTIONS,
  RESOURCE_KEYS,
  isRevealed,
  TERRAIN,
  terrainAt,
  zoneAt,
  isPassableAt,
  isFortressZone,
  mapMarkerAt,
  type MarchKind,
  type TilePoint,
  type World,
  type WorldResponse,
} from '@nusantarax/shared';
import { attackTargetAt, coversCity } from './attackTarget';

interface Props {
  world: World;
  fog: Uint8Array;
  data: WorldResponse;
  tile: TilePoint;
  onClose: () => void;
  /** Open the send-march panel for this tile. */
  onSend: (kind: MarchKind) => void;
}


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
  const camp = data.camps.find((c) => c.x === tile.x && c.y === tile.y);
  const port = world.ports.flatMap((p) => (['lombok', 'sumbawa'] as const).map((side) => ({ key: p.key, side, ...p[side] }))).find((p) => p.x === tile.x && p.y === tile.y);
  // Fortress marker on this tile: public data (name, zone, owner, zone bonus) even inside the fog.
  const marker = mapMarkerAt(tile.x, tile.y);
  const markerOwnership = marker ? markerOwner(marker, data) : null;
  const landmarks = world.landmarks.filter((l) => Math.hypot(l.x - tile.x, l.y - tile.y) <= l.radius);

  return (
    <Drawer
      className="tile-panel"
      label={t('world.tileInfo')}
      title={t('world.coords', { x: tile.x, y: tile.y })}
      subtitle={t(`zones.${zone}`)}
      onClose={onClose}
    >
      {!revealed && marker && markerOwnership ? (
        <section className="panel-section" data-testid="marker-panel">
          <h3>{t('world.fortress', { zone: t(`zones.${marker.zone}`) })}</h3>
          <p>
            {markerOwnership.tag ? (
              <>
                <span className={`badge ${markerOwnership.owner === 'mine' ? 'badge-ally' : 'badge-enemy'}`}>[{markerOwnership.tag}]</span>{' '}
                {t('world.marker.heldBy', { tag: markerOwnership.tag })}
                <HeldSince since={heldSince(data, marker.zone)} />
              </>
            ) : (
              t('world.marker.unheld')
            )}
          </p>
          {isFortressZone(marker.zone) && <p className="hud-muted small">{t(`territory.bonus.${marker.zone}`)}</p>}
          <p className="fog-note">
            <strong>{t('world.marker.unscouted')}</strong> {t('world.marker.unscoutedNote')}
          </p>
        </section>
      ) : !revealed ? (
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
                {city.allianceTag && <span className="badge badge-alliance">[{city.allianceTag}]</span>} {city.username}{' '}
                {city.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}
                {city.isAlly && <span className="badge badge-ally">{t('world.ally')}</span>}
              </h3>
              <p>
                <span className="badge" style={{ background: FACTIONS[city.faction].color }}>
                  {t(`factions.${city.faction}.name`)}
                </span>{' '}
                {city.isMine && <span className="hud-muted">{t('world.yourCity')}</span>}
                {city.shielded && <span className="badge badge-shield">{t('world.shielded')}</span>}
              </p>
            </section>
          )}
          {node && (
            <section className="panel-section">
              <h3>
                {node.material
                  ? t('eruption.materialPoint', { resource: t(`resources.${node.resource}`) })
                  : t('world.resourcePoint', { resource: t(`resources.${node.resource}`), level: node.level })}
              </h3>
              <p>{t('world.remaining', { amount: fmt.format(node.amount), max: fmt.format(node.maxAmount) })}</p>
              {node.material && <p className="march-warning">{t('eruption.materialExpires', { time: new Date(node.material.expiresAt).toLocaleTimeString(i18n.resolvedLanguage) })}</p>}
              {node.occupiedBy && (
                <p className="hud-muted">
                  {t('world.occupiedBy', { name: node.occupiedBy.username })}
                  {node.occupiedBy.isBot && <> <span className="badge badge-bot">{t('labels.bot')}</span></>}
                  {node.occupiedBy.gathering && <> · {t('world.occupiedGathering')}</>}
                </p>
              )}
            </section>
          )}
          {fortress && (
            <section className="panel-section">
              <h3>{t('world.fortress', { zone: t(`zones.${fortress.zone}`) })}</h3>
              {fortress.owner ? (
                <p>
                  <span className={`badge ${fortress.owner.isMine ? 'badge-ally' : 'badge-enemy'}`}>[{fortress.owner.tag}]</span> {fortress.owner.name}
                  {fortress.owner.isMine && <span className="hud-muted"> · {t('world.fortressMine')}</span>}
                  <HeldSince since={heldSince(data, fortress.zone)} />
                </p>
              ) : (
                <p>
                  <span className="badge badge-npc">{t('labels.npc')}</span> {t(fortress.npcPresent ? 'world.npcGarrisonLong' : 'world.npcAway')}
                </p>
              )}
              {isFortressZone(fortress.zone) && <p className="hud-muted small">{t(`territory.bonus.${fortress.zone}`)}</p>}
              <p className="hud-muted small">{t('world.marker.live')}</p>
              {fortress.garrison && (
                <>
                  <p className="hud-muted small">
                    {t('world.garrisonUnits', { units: fmt.format(fortress.garrisonUnits ?? 0), capacity: fmt.format(fortress.capacity) })}
                  </p>
                  {fortress.garrison.length === 0 ? (
                    <p className="hud-muted">{t('world.garrisonEmpty')}</p>
                  ) : (
                    <ul className="dev-list">
                      {fortress.garrison.map((g) => (
                        <li key={g.marchId}>
                          {g.username}
                          {g.isMine && <span className="hud-muted"> ({t('world.you')})</span>} · {fmt.format(g.units)}
                          {g.status !== 'garrison' && <span className="hud-muted"> · {t('march.status.outbound')}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>
          )}
          {camp && (
            <section className="panel-section">
              <h3>
                <span className="badge badge-npc">{t('labels.npc')}</span> {t('world.camp', { level: camp.level })}
              </h3>
              <p>
                {t('world.campReward', {
                  amount: fmt.format(RESOURCE_KEYS.reduce((sum, r) => sum + campReward(camp.level, camp.zone)[r], 0)),
                  cost: campAttackStaminaCost(camp.level),
                })}
              </p>
              <p className="hud-muted">{t('world.campNote')}</p>
            </section>
          )}
          {!city && !node && !fortress && !camp && <p className="hud-muted">{t('world.empty')}</p>}
        </>
      )}
      {(() => {
        const mine = city?.isMine ?? false;
        const canGather = revealed && !!node;
        // Scouting works into the fog too: walkability is static map data the client already has.
        const canScout = isPassableAt(world, tile.x, tile.y) && !mine;
        const target = revealed ? attackTargetAt(world, data, tile) : null;
        // Shown for every attackable kind; checkMarch in the send panel explains refusals (safe zone, shield…).
        const canAttack =
          !!target && (target.kind === 'camp' || (target.kind === 'fortress' ? !target.ownedByMyAlliance : !target.mine));
        const canGarrison = target?.kind === 'fortress' && target.ownedByMyAlliance;
        if (!canGather && !canScout && !canAttack && !canGarrison) return null;
        return (
          <div className="button-row tile-actions">
            {canAttack && (
              <button type="button" className="button button-danger" onClick={() => onSend('attack')}>
                {t('march.action.attack')}
              </button>
            )}
            {canGarrison && (
              <button type="button" className="button button-primary" onClick={() => onSend('garrison')}>
                {t('march.action.garrison')}
              </button>
            )}
            {canGather && !node?.occupiedBy && (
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
    </Drawer>
  );
}
