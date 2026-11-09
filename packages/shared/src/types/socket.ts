/** Events the server pushes to clients. */
export interface ServerToClientEvents {
  pong: (payload: PongPayload) => void;
}

/** Events (intents) clients send to the server. */
export interface ClientToServerEvents {
  ping: () => void;
}

export interface PongPayload {
  /** Server clock in epoch milliseconds. */
  serverTime: number;
}
