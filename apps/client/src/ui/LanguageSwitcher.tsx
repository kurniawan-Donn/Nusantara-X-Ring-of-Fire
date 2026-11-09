import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, setLanguage } from '../i18n';

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();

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
          onClick={() => void setLanguage(language)}
        >
          {t(`language.${language}`)}
        </button>
      ))}
    </div>
  );
}
