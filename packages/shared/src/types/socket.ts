import type { CityUpdatedEvent } from './city';
import type { WorldFogEvent } from './march';

/** Events the server pushes to clients. */
export interface ServerToClientEvents {
  pong: (payload: PongPayload) => void;
  /** City changed outside a request of this client (e.g. an upgrade finished). */
  'city:updated': (payload: CityUpdatedEvent) => void;
  /** Tiles just revealed for this player (marches moving, scouting). */
  'world:fog': (payload: WorldFogEvent) => void;
}

/** Events (intents) clients send to the server. */
export interface ClientToServerEvents {
  ping: () => void;
}

export interface PongPayload {
  /** Server clock in epoch milliseconds. */
  serverTime: number;
}
