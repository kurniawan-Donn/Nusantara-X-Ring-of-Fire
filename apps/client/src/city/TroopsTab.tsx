import { useTranslation } from 'react-i18next';
import { armyPower, UNITS, unitPower, type CityState } from '@nusantarax/shared';

/** List of every unit stack the city has. */
export function TroopsTab({ city }: { city: CityState }) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });

  if (city.troops.length === 0) return <p className="hud-muted">{t('military.noTroops')}</p>;

  return (
    <>
      <table className="effects troops-table">
        <thead>
          <tr>
            <th scope="col">{t('military.unit')}</th>
            <th scope="col">{t('military.healthy')}</th>
            <th scope="col">{t('military.wounded')}</th>
            <th scope="col">{t('military.stats.power')}</th>
          </tr>
        </thead>
        <tbody>
          {city.troops.map((row) => (
            <tr key={`${row.unitType}-${row.tier}`}>
              <th scope="row">
                {t(`units.${row.unitType}.name`)} T{row.tier}
              </th>
              <td>{fmt.format(row.count)}</td>
              <td>{row.wounded > 0 ? fmt.format(row.wounded) : '—'}</td>
              <td>{UNITS[row.unitType].combat ? fmt.format(row.count * unitPower(row.unitType, row.tier)) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {t('hud.power')}: <strong>{fmt.format(armyPower(city.troops))}</strong>
      </p>
      <p className="hud-muted small">{t('military.powerNote')}</p>
    </>
  );
}
