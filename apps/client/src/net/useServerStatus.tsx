import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { healthResponseSchema } from '@nusantarax/shared';
import { useAuth } from '../auth/AuthContext';
import { socket } from './socket';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

export interface ServerStatus {
  state: ConnectionState;
  /** From GET /health; the client never reads TIME_SCALE itself. */
  timeScale: number | null;
  /** Automatic reconnect attempts since the connection was lost (0 while connected). */
  attempts: number;
  /** The connection worked at least once in this visit (a later loss is a reconnect, not a first connect). */
  wasConnected: boolean;
}

async function fetchTimeScale(): Promise<number | null> {
  try {
    const response = await fetch('/health');
    const parsed = healthResponseSchema.safeParse(await response.json());
    return parsed.success ? parsed.data.timeScale : null;
  } catch {
    return null;
  }
}

const ServerStatusContext = createContext<ServerStatus>({ state: 'connecting', timeScale: null, attempts: 0, wasConnected: false });

/**
 * Owns the authenticated socket while mounted (only rendered when logged in). Socket.IO reconnects
 * by itself after a lost connection; attempts are counted for the HUD banner, and every
 * screen reloads its data on `connect`. "connected" means a full ping → pong round trip
 * succeeded, not just that the transport opened. If the server rejects the session, auth state is
 * refreshed (falls back to the login screen).
 */
export function ServerStatusProvider({ children }: { children: ReactNode }) {
  const { refresh } = useAuth();
  const [status, setStatus] = useState<ServerStatus>({ state: 'connecting', timeScale: null, attempts: 0, wasConnected: false });

  useEffect(() => {
    let active = true;

    const onConnect = () => socket.emit('ping');
    const onPong = () => {
      setStatus((s) => ({ ...s, state: 'connected', attempts: 0, wasConnected: true }));
      void fetchTimeScale().then((value) => {
        if (active) setStatus((s) => ({ ...s, timeScale: value }));
      });
    };
    const onDisconnect = () => setStatus((s) => ({ ...s, state: 'disconnected' }));
    const onConnectError = (error: Error) => {
      setStatus((s) => ({ ...s, state: 'disconnected' }));
      if (error.message === 'unauthorized') void refresh();
    };
    const onAttempt = (attempt: number) => setStatus((s) => ({ ...s, state: 'connecting', attempts: attempt }));

    socket.on('connect', onConnect);
    socket.on('pong', onPong);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.io.on('reconnect_attempt', onAttempt);
    socket.connect();

    return () => {
      active = false;
      socket.off('connect', onConnect);
      socket.off('pong', onPong);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.io.off('reconnect_attempt', onAttempt);
      socket.disconnect();
    };
  }, [refresh]);

  return <ServerStatusContext.Provider value={status}>{children}</ServerStatusContext.Provider>;
}

export function useServerStatus(): ServerStatus {
  return useContext(ServerStatusContext);
}
