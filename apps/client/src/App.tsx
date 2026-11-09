import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from './auth/AuthContext';
import { AuthScreen } from './screens/AuthScreen';
import { FactionSelectScreen } from './screens/FactionSelectScreen';
import { GameScreen } from './screens/GameScreen';

export function App() {
  const { t } = useTranslation();
  const { state } = useAuth();

  useEffect(() => {
    document.title = t('app.title');
  }, [t]);

  if (state.status === 'loading') {
    return <div className="screen screen-center hud-muted">{t('common.loading')}</div>;
  }
  if (state.status === 'anonymous') return <AuthScreen />;
  if (state.me.player.faction === null) return <FactionSelectScreen mode="choose" />;
  return <GameScreen me={state.me} />;
}
