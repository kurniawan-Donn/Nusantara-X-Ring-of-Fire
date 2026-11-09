import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PhaserGame } from './game/PhaserGame';
import { ConnectionStatus } from './ui/ConnectionStatus';
import { LanguageSwitcher } from './ui/LanguageSwitcher';

export function App() {
  const { t } = useTranslation();

  useEffect(() => {
    document.title = t('app.title');
  }, [t]);

  return (
    <>
      <PhaserGame />
      <div className="hud">
        <h1 className="hud-title">{t('app.title')}</h1>
        <ConnectionStatus />
        <LanguageSwitcher />
      </div>
    </>
  );
}
