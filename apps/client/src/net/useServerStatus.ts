import { useEffect, useState } from 'react';
import { healthResponseSchema } from '@nusantarax/shared';
import { useAuth } from '../auth/AuthContext';
import { socket } from './socket';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

export interface ServerStatus {
  state: ConnectionState;
  /** From GET /health; the client never reads TIME_SCALE itself. */
  timeScale: number | null;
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

/**
 * Opens the authenticated socket while mounted (only rendered when logged in).
 * "connected" means a full ping -> pong round trip succeeded, not just that the transport opened.
 * If the server rejects the session, auth state is refreshed (falls back to the login screen).
 */
export function useServerStatus(): ServerStatus {
  const { refresh } = useAuth();
  const [state, setState] = useState<ConnectionState>('connecting');
  const [timeScale, setTimeScale] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    const onConnect = () => socket.emit('ping');
    const onPong = () => {
      setState('connected');
      void fetchTimeScale().then((value) => {
        if (active) setTimeScale(value);
      });
    };
    const onDisconnect = () => setState('disconnected');
    const onConnectError = (error: Error) => {
      setState('disconnected');
      if (error.message === 'unauthorized') void refresh();
    };

    socket.on('connect', onConnect);
    socket.on('pong', onPong);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.connect();

    return () => {
      active = false;
      socket.off('connect', onConnect);
      socket.off('pong', onPong);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.disconnect();
    };
  }, [refresh]);

  return { state, timeScale };
}
