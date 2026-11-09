import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FACTIONS, type MeResponse } from '@nusantarax/shared';
import { useAuth } from '../auth/AuthContext';
import { PhaserGame } from '../game/PhaserGame';
import { ConnectionStatus } from '../ui/ConnectionStatus';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { ResourceBar } from '../ui/ResourceBar';
import { FactionSelectScreen } from './FactionSelectScreen';

export function GameScreen({ me }: { me: MeResponse }) {
  const { t } = useTranslation();
  const auth = useAuth();
  const [changingFaction, setChangingFaction] = useState(false);
  const { player, city } = me;
  const faction = player.faction ? FACTIONS[player.faction] : null;

  return (
    <>
      <PhaserGame />

      <div className="hud hud-left">
        <h1 className="hud-title">{t('app.title')}</h1>
        <div className="hud-row">
          <strong data-testid="player-name">{player.username}</strong>
          {player.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}
        </div>
        {faction && (
          <div className="hud-row">
            <span className="badge" style={{ background: faction.color }} data-testid="player-faction">
              {t(`factions.${faction.key}.name`)}
            </span>
          </div>
        )}
        {city && <div className="hud-row hud-muted">{t('hud.cityIn', { zone: t(`zones.${city.zone}`) })}</div>}
        <ConnectionStatus />
        <LanguageSwitcher />
        <div className="button-row">
          {player.canChangeFaction && (
            <button type="button" className="button button-small" onClick={() => setChangingFaction(true)}>
              {t('hud.changeFaction')}
            </button>
          )}
          <button type="button" className="button button-small" onClick={() => void auth.logout()}>
            {t('hud.logout')}
          </button>
        </div>
      </div>

      {city && (
        <div className="hud hud-top-right">
          <ResourceBar resources={city.resources} />
        </div>
      )}

      {changingFaction && (
        <FactionSelectScreen
          mode="change"
          currentFaction={player.faction}
          onDone={() => setChangingFaction(false)}
          onCancel={() => setChangingFaction(false)}
        />
      )}
    </>
  );
}
