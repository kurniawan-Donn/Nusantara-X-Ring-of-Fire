import type { FastifyInstance } from 'fastify';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@nusantarax/shared';
import type { PrismaClient } from './generated/prisma/client';
import { allianceRoom } from './alliance/store';
import { verifyCookieHeader } from './auth/session';

export interface SocketData {
  playerId: string;
}

export type GameSocketServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

declare module 'fastify' {
  interface FastifyInstance {
    /** Set once Socket.IO is attached; used e.g. to drop a player's sockets on logout. */
    io?: GameSocketServer;
  }
}

/** Room every socket of one player joins. */
export function playerRoom(playerId: string): string {
  return `player:${playerId}`;
}

export function attachSocket(app: FastifyInstance, prisma: PrismaClient): GameSocketServer {
  // The client reaches us through the Vite dev proxy (same origin), so no CORS config is needed.
  const io: GameSocketServer = new Server(app.server);

  // Only sessions with a valid, non-revoked token may connect.
  io.use((socket, next) => {
    verifyCookieHeader(app, prisma, socket.handshake.headers.cookie)
      .then((playerId) => {
        if (!playerId) return next(new Error('unauthorized'));
        socket.data.playerId = playerId;
        next();
      })
      .catch(() => next(new Error('unauthorized')));
  });

  io.on('connection', (socket) => {
    void socket.join(playerRoom(socket.data.playerId));
    // Alliance chat / events room (kept in sync on join/leave by setAllianceRoom).
    void prisma.allianceMember
      .findUnique({ where: { playerId: socket.data.playerId }, select: { allianceId: true } })
      .then((row) => row && socket.join(allianceRoom(row.allianceId)))
      .catch(() => undefined);
    socket.on('ping', () => {
      socket.emit('pong', { serverTime: Date.now() });
    });
  });

  app.io = io;
  return io;
}

/** Moves every socket of a player into the room of an alliance (or out of all alliance rooms when null). */
export async function setAllianceRoom(app: FastifyInstance, playerId: string, allianceId: string | null): Promise<void> {
  const io = app.io;
  if (!io) return;
  const sockets = await io.in(playerRoom(playerId)).fetchSockets();
  for (const socket of sockets) {
    for (const room of socket.rooms) if (room.startsWith('alliance:')) socket.leave(room);
    if (allianceId) socket.join(allianceRoom(allianceId));
  }
}
