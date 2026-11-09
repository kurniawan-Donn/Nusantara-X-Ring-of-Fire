import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@nusantarax/shared';

export type GameSocketServer = Server<ClientToServerEvents, ServerToClientEvents>;

export function attachSocket(httpServer: HttpServer): GameSocketServer {
  // The client reaches us through the Vite dev proxy (same origin), so no CORS config is needed.
  const io: GameSocketServer = new Server(httpServer);

  io.on('connection', (socket) => {
    socket.on('ping', () => {
      socket.emit('pong', { serverTime: Date.now() });
    });
  });

  return io;
}
