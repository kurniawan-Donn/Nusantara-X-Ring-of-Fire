import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { FACTION_KEYS, FACTIONS, type FactionKey } from '@nusantarax/shared';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { describeBonuses } from '../ui/factionBonuses';
import { FormError } from '../ui/FormError';

interface Props {
  /** "choose" right after registering; "change" for the one free change. */
  mode: 'choose' | 'change';
  currentFaction?: FactionKey | null;
  onDone?: () => void;
  onCancel?: () => void;
}

export function FactionSelectScreen({ mode, currentFaction = null, onDone, onCancel }: Props) {
  const { t } = useTranslation();
  const auth = useAuth();
  const [pending, setPending] = useState<FactionKey | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function confirm(faction: FactionKey) {
    setBusy(true);
    setError(undefined);
    try {
      await auth.chooseFaction(faction);
      onDone?.();
    } catch (err) {
      setError(`errors.${err instanceof ApiError ? err.code : 'internal'}`);
      setBusy(false);
    }
  }

  return (
    <div className={mode === 'change' ? 'screen screen-overlay' : 'screen'}>
      <div className="faction-screen">
        <h1 className="screen-title">{t(`faction.${mode}.title`)}</h1>
        <p className="screen-subtitle">{t(`faction.${mode}.subtitle`)}</p>

        <div className="faction-cards">
          {FACTION_KEYS.map((key) => {
            const faction = FACTIONS[key];
            const isCurrent = key === currentFaction;
            return (
              <article key={key} className="faction-card" style={{ '--faction-color': faction.color } as CSSProperties}>
                <div className="faction-swatch" aria-hidden="true" />
                <h2>{t(`factions.${key}.name`)}</h2>
                <p className="faction-lore">{t(`factions.${key}.lore`)}</p>
                <ul className="faction-bonuses">
                  {describeBonuses(faction.bonuses).map((line) => (
                    <li key={line.key}>{t(`factionBonus.${line.key}`, { value: line.value })}</li>
                  ))}
                </ul>
                {isCurrent ? (
                  <span className="faction-current">{t('faction.current')}</span>
                ) : pending === key ? (
                  <div className="confirm">
                    <p>{t(`faction.${mode}.confirm`, { name: t(`factions.${key}.name`) })}</p>
                    <div className="button-row">
                      <button type="button" className="button button-primary" disabled={busy} onClick={() => void confirm(key)}>
                        {busy ? t('common.loading') : t('common.confirm')}
                      </button>
                      <button type="button" className="button" disabled={busy} onClick={() => setPending(null)}>
                        {t('common.cancel')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="button button-primary" disabled={busy} onClick={() => setPending(key)}>
                    {t('faction.select')}
                  </button>
                )}
              </article>
            );
          })}
        </div>

        <FormError messageKey={error} />
        {onCancel && (
          <button type="button" className="button" onClick={onCancel} disabled={busy}>
            {t('common.back')}
          </button>
        )}
      </div>
    </div>
  );
}
