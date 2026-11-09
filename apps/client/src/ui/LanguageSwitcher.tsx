import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from '@nusantarax/shared';
import { useAuth } from '../auth/AuthContext';

/** Before login: saved in this browser. After login: also saved to the player's account. */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();

  return (
    <div className="hud-row" role="group" aria-label={t('language.label')}>
      <span className="hud-muted">{t('language.label')}:</span>
      {SUPPORTED_LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          className="lang-button"
          aria-pressed={i18n.resolvedLanguage === language}
          title={t(`language.${language}Name`)}
          onClick={() => void auth.changeLanguage(language).catch(() => undefined)}
        >
          {t(`language.${language}`)}
        </button>
      ))}
    </div>
  );
}
