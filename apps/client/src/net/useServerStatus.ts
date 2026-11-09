import { useEffect, useState } from 'react';
import { healthResponseSchema } from '@nusantarax/shared';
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
 * Tracks the server connection. "connected" means a full ping -> pong round trip succeeded,
 * not just that the transport opened.
 */
export function useServerStatus(): ServerStatus {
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

    socket.on('connect', onConnect);
    socket.on('pong', onPong);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);
    socket.connect();

    return () => {
      active = false;
      socket.off('connect', onConnect);
      socket.off('pong', onPong);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.disconnect();
    };
  }, []);

  return { state, timeScale };
}
