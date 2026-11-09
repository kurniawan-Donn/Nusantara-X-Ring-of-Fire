import { isLanguage, DEFAULT_LANGUAGE, type FactionKey, type MeResponse, type ZoneKey } from '@nusantarax/shared';
import type { City, Player, Resources } from '../generated/prisma/client';

export type PlayerWithCity = Player & { city: (City & { resources: Resources | null }) | null };

/** Prisma include that loads everything toMeResponse needs. */
export const ME_INCLUDE = { city: { include: { resources: true } } } as const;

/** Maps database rows to the public /api/me shape (never exposes hash or token version). */
export function toMeResponse(player: PlayerWithCity): MeResponse {
  const { city } = player;
  return {
    player: {
      id: player.id,
      username: player.username,
      faction: player.faction as FactionKey | null,
      language: isLanguage(player.language) ? player.language : DEFAULT_LANGUAGE,
      isBot: player.isBot,
      canChangeFaction: player.faction !== null && !player.factionChangeUsed,
    },
    city:
      city && city.resources
        ? {
            id: city.id,
            zone: city.zone as ZoneKey,
            x: city.x,
            y: city.y,
            resources: {
              food: city.resources.food,
              obsidian: city.resources.obsidian,
              sulfur: city.resources.sulfur,
              geothermal: city.resources.geothermal,
              lastUpdatedAt: city.resources.lastUpdatedAt.toISOString(),
            },
          }
        : null,
  };
}
