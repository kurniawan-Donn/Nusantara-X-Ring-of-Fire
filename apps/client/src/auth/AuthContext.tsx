import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  meResponseSchema,
  type FactionKey,
  type Language,
  type LoginRequest,
  type MeResponse,
  type RegisterRequest,
} from '@nusantarax/shared';
import { api, ApiError } from '../api/client';
import { applyLanguage, currentLanguage } from '../i18n';
import { socket } from '../net/socket';

export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; me: MeResponse };

export interface AuthApi {
  state: AuthState;
  register: (input: Omit<RegisterRequest, 'language'>) => Promise<void>;
  login: (input: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  chooseFaction: (faction: FactionKey) => Promise<void>;
  changeLanguage: (language: Language) => Promise<void>;
  /** Re-reads /api/me; falls back to anonymous when the session is gone. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthApi | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const applyMe = useCallback(async (me: MeResponse) => {
    await applyLanguage(me.player.language);
    setState({ status: 'authenticated', me });
  }, []);

  const refresh = useCallback(async () => {
    try {
      await applyMe(await api('GET', '/api/me', meResponseSchema));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      socket.disconnect();
      setState({ status: 'anonymous' });
    }
  }, [applyMe]);

  // Initial session check on page load.
  useEffect(() => {
    let active = true;
    api('GET', '/api/me', meResponseSchema).then(
      (me) => {
        if (active) void applyMe(me);
      },
      () => {
        if (active) setState({ status: 'anonymous' });
      },
    );
    return () => {
      active = false;
    };
  }, [applyMe]);

  const value = useMemo<AuthApi>(
    () => ({
      state,
      refresh,
      register: async (input) => {
        await applyMe(await api('POST', '/api/auth/register', meResponseSchema, { ...input, language: currentLanguage() }));
      },
      login: async (input) => {
        await applyMe(await api('POST', '/api/auth/login', meResponseSchema, input));
      },
      logout: async () => {
        try {
          await api('POST', '/api/auth/logout', null);
        } finally {
          socket.disconnect();
          setState({ status: 'anonymous' });
        }
      },
      chooseFaction: async (faction) => {
        await applyMe(await api('POST', '/api/me/faction', meResponseSchema, { faction }));
      },
      changeLanguage: async (language) => {
        await applyLanguage(language);
        if (state.status === 'authenticated') {
          await applyMe(await api('PATCH', '/api/me/language', meResponseSchema, { language }));
        }
      },
    }),
    [state, refresh, applyMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthApi {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
