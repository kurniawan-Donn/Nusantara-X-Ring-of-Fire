import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FACTIONS, type MeResponse } from '@nusantarax/shared';
import { useAuth } from '../auth/AuthContext';
import { CityProvider } from '../city/CityContext';
import { CityView } from '../city/CityView';
import type { PanelTarget } from '../city/panelTarget';
import { PhaserGame, type GameView } from '../game/PhaserGame';
import { WorldView } from '../world/WorldView';
import { ConnectionStatus } from '../ui/ConnectionStatus';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { FactionSelectScreen } from './FactionSelectScreen';

export function GameScreen({ me }: { me: MeResponse }) {
  const { t } = useTranslation();
  const auth = useAuth();
  const [changingFaction, setChangingFaction] = useState(false);
  const [view, setView] = useState<GameView>('city');
  // A building panel to open when switching to the city from the map HUD (queues, army).
  const [cityPanel, setCityPanel] = useState<PanelTarget | null>(null);
  const { player, city } = me;
  const faction = player.faction ? FACTIONS[player.faction] : null;

  return (
    <CityProvider>
      <PhaserGame view={view} />
      {view === 'city' ? (
        <CityView initialPanel={cityPanel} />
      ) : (
        <WorldView
          onOpenInCity={(target) => {
            setCityPanel(target);
            setView('city');
          }}
        />
      )}

      <div className="hud hud-left">
        <h1 className="hud-title">{t('app.title')}</h1>
        <div className="view-switch" role="tablist" aria-label={t('world.viewSwitch')}>
          {(['city', 'world'] as const).map((id) => (
            <button key={id} type="button" role="tab" className="tab" aria-selected={view === id} onClick={() => {
                setCityPanel(null);
                setView(id);
              }}>
              {t(`world.view.${id}`)}
            </button>
          ))}
        </div>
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

      {changingFaction && (
        <FactionSelectScreen
          mode="change"
          currentFaction={player.faction}
          onDone={() => setChangingFaction(false)}
          onCancel={() => setChangingFaction(false)}
        />
      )}
    </CityProvider>
  );
}
