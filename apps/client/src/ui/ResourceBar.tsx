import { useTranslation } from 'react-i18next';
import { RESOURCE_KEYS, type ResourcesView } from '@nusantarax/shared';

export function ResourceBar({ resources }: { resources: ResourcesView }) {
  const { t, i18n } = useTranslation();
  const format = new Intl.NumberFormat(i18n.resolvedLanguage);

  return (
    <ul className="resource-bar" aria-label={t('hud.resources')}>
      {RESOURCE_KEYS.map((key) => (
        <li key={key} className={`resource resource-${key}`}>
          <span className="resource-dot" aria-hidden="true" />
          <span className="resource-name">{t(`resources.${key}`)}</span>
          <strong data-testid={`resource-${key}`}>{format.format(resources[key])}</strong>
        </li>
      ))}
    </ul>
  );
}
