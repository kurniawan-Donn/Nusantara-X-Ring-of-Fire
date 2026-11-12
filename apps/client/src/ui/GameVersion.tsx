import { useTranslation } from 'react-i18next';

/** Game version from the root package.json (Vite `define`), shown small on the login screen and in the HUD. */
export const GAME_VERSION: string = __GAME_VERSION__;

export function GameVersion() {
  const { t } = useTranslation();
  return (
    <small className="game-version" data-testid="game-version">
      {t('app.version', { version: GAME_VERSION })}
    </small>
  );
}
