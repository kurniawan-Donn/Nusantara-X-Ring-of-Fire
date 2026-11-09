import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { io as connectClient, type Socket } from 'socket.io-client';
import {
  healthResponseSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@nusantarax/shared';
import { buildApp } from './app';
import { attachSocket } from './socket';

describe('GET /health', () => {
  it('reports ok and the time scale when the database is reachable', async () => {
    const app = buildApp({ timeScale: 60, checkDb: async () => true });
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    const body = healthResponseSchema.parse(response.json());
    expect(body).toMatchObject({ status: 'ok', db: 'ok', timeScale: 60 });
    await app.close();
  });

  it('reports degraded with 503 when the database check fails', async () => {
    const app = buildApp({
      timeScale: 1,
      checkDb: async () => {
        throw new Error('db down');
      },
    });
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ status: 'degraded', db: 'error' });
    await app.close();
  });
});

describe('socket ping/pong', () => {
  let cleanup: (() => Promise<void>) | undefined;

  afterEach(async () => {
    await cleanup?.();
    cleanup = undefined;
  });

  it('answers "ping" with "pong"', async () => {
    const app = buildApp({ timeScale: 1, checkDb: async () => true });
    const io = attachSocket(app.server);
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;

    const client: Socket<ServerToClientEvents, ClientToServerEvents> = connectClient(
      `http://127.0.0.1:${port}`,
      { transports: ['websocket'] },
    );
    cleanup = async () => {
      client.close();
      await io.close();
      await app.close();
    };

    const payload = await new Promise<{ serverTime: number }>((resolve, reject) => {
      client.on('connect_error', reject);
      client.on('pong', resolve);
      client.on('connect', () => client.emit('ping'));
    });
    expect(typeof payload.serverTime).toBe('number');
  });
});
