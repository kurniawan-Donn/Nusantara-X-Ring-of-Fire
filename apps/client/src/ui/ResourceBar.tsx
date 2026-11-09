import { useTranslation } from 'react-i18next';
import { RESOURCE_KEYS, type CityState, type ResourceAmounts } from '@nusantarax/shared';

interface Props {
  city: CityState;
  /** Locally predicted amounts (smoothly increasing between server snapshots). */
  amounts: ResourceAmounts;
}

export function ResourceBar({ city, amounts }: Props) {
  const { t, i18n } = useTranslation();
  const whole = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });

  return (
    <ul className="resource-bar" aria-label={t('hud.resources')}>
      {RESOURCE_KEYS.map((key) => {
        const value = Math.floor(amounts[key]);
        const full = value >= city.capacity;
        return (
          <li key={key} className={`resource resource-${key}${full ? ' resource-full' : ''}`}>
            <span className="resource-dot" aria-hidden="true" />
            <span className="resource-name">{t(`resources.${key}`)}</span>
            <strong data-testid={`resource-${key}`}>{whole.format(value)}</strong>
            <span className="resource-cap">/ {whole.format(city.capacity)}</span>
            <span className="resource-rate" title={full ? t('hud.warehouseFull') : undefined}>
              {full ? t('hud.full') : t('hud.perHour', { value: whole.format(city.productionPerHour[key]) })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
