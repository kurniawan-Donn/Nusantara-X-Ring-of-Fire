import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { io as connectClient, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@nusantarax/shared';
import { attachSocket, type GameSocketServer } from './socket';
import { createTestContext, registerPlayer, type TestContext } from './test/context';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let ctx: TestContext;
let io: GameSocketServer;
let url: string;
const clients: ClientSocket[] = [];

beforeEach(async () => {
  ctx = await createTestContext();
  io = attachSocket(ctx.app, ctx.prisma);
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  url = `http://127.0.0.1:${(ctx.app.server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const client of clients.splice(0)) client.close();
  await io.close();
  await ctx.close();
});

function connect(cookie?: string): ClientSocket {
  const client: ClientSocket = connectClient(url, {
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: cookie ? { cookie } : {},
  });
  clients.push(client);
  return client;
}

/** Resolves "connected" or the connect_error message. */
function outcome(client: ClientSocket): Promise<string> {
  return new Promise((resolve) => {
    client.on('connect', () => resolve('connected'));
    client.on('connect_error', (error) => resolve(error.message));
  });
}

describe('socket auth', () => {
  it('refuses connections without a session cookie', async () => {
    expect(await outcome(connect())).toBe('unauthorized');
    expect(await outcome(connect('nx_session=garbage'))).toBe('unauthorized');
  });

  it('accepts a valid session and answers ping with pong', async () => {
    const { cookie } = await registerPlayer(ctx.app);
    const client = connect(cookie);
    expect(await outcome(client)).toBe('connected');
    const payload = await new Promise<{ serverTime: number }>((resolve) => {
      client.on('pong', resolve);
      client.emit('ping');
    });
    expect(typeof payload.serverTime).toBe('number');
  });

  it('logout disconnects live sockets and the old token can no longer connect', async () => {
    const { cookie } = await registerPlayer(ctx.app);
    const client = connect(cookie);
    expect(await outcome(client)).toBe('connected');

    const disconnected = new Promise<string>((resolve) => client.on('disconnect', resolve));
    await ctx.app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie } });
    expect(await disconnected).toBe('io server disconnect');

    expect(await outcome(connect(cookie))).toBe('unauthorized');
  });
});
