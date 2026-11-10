import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@nusantarax/shared';
import type { z } from 'zod';

/** A non-2xx API answer: `code` is the API error code, plus the block reason when there is one. */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly reason?: string,
  ) {
    super(reason ? `${code}:${reason}` : code);
  }

  /** Short key for statistics, e.g. "march_blocked:no_path". */
  get key(): string {
    return this.reason ? `${this.code}:${this.reason}` : this.code;
  }
}

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * HTTP + Socket.IO client for one bot, exactly like the browser client: a session cookie and the
 * public REST API. No database access.
 */
export class GameClient {
  private cookie = '';
  socket: GameSocket | null = null;
  /** Called for every request (statistics). */
  onRequest: (() => void) | null = null;

  constructor(readonly server: string) {}

  get hasSession(): boolean {
    return this.cookie !== '';
  }

  async call<S extends z.ZodType>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, schema: S | null, body?: unknown): Promise<z.infer<S>> {
    this.onRequest?.();
    let res: Response;
    try {
      res = await fetch(this.server + path, {
        method,
        headers: { ...(this.cookie ? { cookie: this.cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiFailure(0, 'network');
    }
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0] ?? '';
      // An expired cookie (logout) clears the session.
      this.cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    const data: unknown = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const err = (data ?? {}) as { error?: string; reason?: string };
      throw new ApiFailure(res.status, err.error ?? `http_${res.status}`, err.reason);
    }
    return (schema ? schema.parse(data) : data) as z.infer<S>;
  }

  connectSocket(): GameSocket {
    this.socket?.close();
    const socket: GameSocket = io(this.server, { transports: ['websocket'], extraHeaders: { cookie: this.cookie }, reconnection: true });
    this.socket = socket;
    return socket;
  }

  close(): void {
    this.socket?.close();
    this.socket = null;
  }
}
