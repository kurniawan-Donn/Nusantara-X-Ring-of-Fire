import type { CityUpdatedEvent } from './city';
import type { IncomingAttackEvent, WorldFogEvent } from './march';

/** Events the server pushes to clients. */
export interface ServerToClientEvents {
  pong: (payload: PongPayload) => void;
  /** City changed outside a request of this client (e.g. an upgrade finished). */
  'city:updated': (payload: CityUpdatedEvent) => void;
  /** Tiles just revealed for this player (marches moving, scouting). */
  'world:fog': (payload: WorldFogEvent) => void;
  /** Enemy attacks now heading for this player's city (sent when one is launched or recalled). */
  'attack:incoming': (payload: IncomingAttackEvent) => void;
}

/** Events (intents) clients send to the server. */
export interface ClientToServerEvents {
  ping: () => void;
}

export interface PongPayload {
  /** Server clock in epoch milliseconds. */
  serverTime: number;
}
