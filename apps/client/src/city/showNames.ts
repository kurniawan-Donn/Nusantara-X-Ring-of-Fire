import { useCallback, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { readShowNames, writeShowNames } from './showNamesSetting';

/** Hook for the toolbar "Show names" setting (Phase 11A-3 fix); storage rules in showNamesSetting.ts. */
const browserStorage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function useShowNames(): [boolean, (on: boolean) => void] {
  const { state } = useAuth();
  const playerId = state.status === 'authenticated' ? state.me.player.id : null;
  const [value, setValue] = useState(() => readShowNames(browserStorage(), playerId));
  const [forPlayer, setForPlayer] = useState(playerId);
  if (forPlayer !== playerId) {
    // Another account signed in on this page: load its own choice.
    setForPlayer(playerId);
    setValue(readShowNames(browserStorage(), playerId));
  }
  const set = useCallback(
    (on: boolean) => {
      setValue(on);
      writeShowNames(browserStorage(), playerId, on);
    },
    [playerId],
  );
  return [value, set];
}
