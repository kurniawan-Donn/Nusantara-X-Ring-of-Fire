import type { CityUpdatedEvent } from './city';

/** Events the server pushes to clients. */
export interface ServerToClientEvents {
  pong: (payload: PongPayload) => void;
  /** City changed outside a request of this client (e.g. an upgrade finished). */
  'city:updated': (payload: CityUpdatedEvent) => void;
}

/** Events (intents) clients send to the server. */
export interface ClientToServerEvents {
  ping: () => void;
}

export interface PongPayload {
  /** Server clock in epoch milliseconds. */
  serverTime: number;
}
