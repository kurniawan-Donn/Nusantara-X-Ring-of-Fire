import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@nusantarax/shared';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Single shared connection. Same origin: Vite proxies /socket.io to the server in dev. */
export const socket: GameSocket = io({ autoConnect: false });
