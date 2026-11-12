import type { FastifyInstance } from 'fastify';
import { checkMigration, findCitySpot, MIGRATION, ZONE_KEYS, levelOf, type ZoneKey } from '@nusantarax/shared';
import { grantNewcomerShield } from '../city/shield';
import { loadOccupancy, putCityAt } from '../world/cities';
import { revealCircle } from '../world/fog';
import { createCityHandler, refused, type CityRouteDeps } from './cityMutation';

const isZoneKey = (value: string): value is ZoneKey => (ZONE_KEYS as readonly string[]).includes(value);

/**
 * Migration to Sumbawa (GDD §10): HQ lv6, once, no marches out and no attack heading for the
 * city. The city moves to a random valid tile of Sumbawa Barat (normal placement rules), gets the
 * newcomer shield, and the fog around the new tile opens (the old fog stays). Queues keep running.
 */
export function registerMigrationRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);

  app.post('/api/city/migrate', (request, reply) =>
    handle(request, reply, async ({ tx, playerId, cityId, at, state }) => {
      const player = await tx.player.findUniqueOrThrow({ where: { id: playerId }, select: { migrationUsed: true } });
      const city = await tx.city.findUniqueOrThrow({ where: { id: cityId }, select: { zone: true } });
      const check = checkMigration({
        hqLevel: levelOf(state.buildings, 'hq'),
        used: player.migrationUsed,
        zone: isZoneKey(city.zone) ? city.zone : 'lombok_west',
        activeMarches: state.marches.length,
        incomingAttacks: state.incomingAttacks.length,
      });
      if (!check.ok) return refused(409, { error: 'migration_blocked', reason: check.reason });

      const spot = findCitySpot(deps.world, await loadOccupancy(tx, cityId), deps.rng, [MIGRATION.zone]);
      if (!spot) return refused(409, { error: 'placement_failed' });
      await putCityAt(tx, cityId, spot, deps.world);
      const revealed = await revealCircle(tx, playerId, spot, MIGRATION.revealRadius, deps.world);
      const shieldUntil = await grantNewcomerShield(tx, cityId, at, deps.timeScale);
      await tx.player.update({ where: { id: playerId }, data: { migrationUsed: true } });
      if (revealed.length > 0) app.notifyFog(playerId, revealed);
      return { ok: true, extra: { position: spot, shieldUntil: shieldUntil.toISOString() } };
    }),
  );
}
