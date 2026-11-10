import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FACTIONS, type MeResponse } from '@nusantarax/shared';
import { useAuth } from '../auth/AuthContext';
import { CityProvider, useCity } from '../city/CityContext';
import { CityView } from '../city/CityView';
import type { PanelTarget } from '../city/panelTarget';
import { PhaserGame, type GameView } from '../game/PhaserGame';
import { worldBridge } from '../game/worldBridge';
import { ReportsScreen } from '../reports/ReportsScreen';
import { AllianceScreen } from '../alliance/AllianceScreen';
import { MigrationButton } from '../city/MigrationButton';
import { socket } from '../net/socket';
import { WorldView } from '../world/WorldView';
import { ConnectionStatus } from '../ui/ConnectionStatus';
import { HudLayout, HudSlot, isNarrowWindow, useCollapsed } from '../ui/HudLayout';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { DevPanel } from '../dev/DevPanel';
import { FactionSelectScreen } from './FactionSelectScreen';

type Screen = GameView | 'reports' | 'alliance';

export function GameScreen({ me }: { me: MeResponse }) {
  return (
    <CityProvider>
      <HudLayout>
        <GameScreenInner me={me} />
      </HudLayout>
    </CityProvider>
  );
}

function GameScreenInner({ me }: { me: MeResponse }) {
  const { t } = useTranslation();
  const auth = useAuth();
  const { city: cityState } = useCity();
  const [changingFaction, setChangingFaction] = useState(false);
  const [leftCollapsed, setLeftCollapsed] = useCollapsed('leftHud', isNarrowWindow());
  const [screen, setScreen] = useState<Screen>('city');
  // Reports cover the canvas; the scene underneath stays whatever was shown last.
  const [scene, setScene] = useState<GameView>('city');
  // A building panel to open when switching to the city from the map HUD (queues, army).
  const [cityPanel, setCityPanel] = useState<PanelTarget | null>(null);
  const { player, city } = me;
  const faction = player.faction ? FACTIONS[player.faction] : null;
  const unread = cityState?.unreadReports ?? 0;
  // New chat messages / alliance changes since the Alliance tab was last open.
  const [allianceNews, setAllianceNews] = useState(0);
  useEffect(() => {
    const bump = () => setAllianceNews((n) => n + 1);
    socket.on('alliance:message', bump);
    socket.on('alliance:changed', bump);
    return () => {
      socket.off('alliance:message', bump);
      socket.off('alliance:changed', bump);
    };
  }, []);
  const allianceBadge = screen === 'alliance' ? 0 : allianceNews;

  const show = (next: Screen) => {
    setCityPanel(null);
    setScreen(next);
    if (next === 'alliance') setAllianceNews(0);
    if (next === 'city' || next === 'world') setScene(next);
  };
  /** Look at a tile on the map, from any screen. */
  const showOnMap = (tile: { x: number; y: number }) => {
    worldBridge.requestFocus(tile);
    show('world');
  };

  return (
    <>
      <PhaserGame view={scene} />
      {screen === 'city' && <CityView initialPanel={cityPanel} onFocusMarch={showOnMap} />}
      {screen === 'world' && (
        <WorldView
          onOpenInCity={(target) => {
            setCityPanel(target);
            setScreen('city');
            setScene('city');
          }}
        />
      )}
      {screen === 'reports' && <ReportsScreen onShowOnMap={showOnMap} onClose={() => show(scene)} />}
      {screen === 'alliance' && <AllianceScreen onClose={() => show(scene)} />}

      <HudSlot name="left">
      <div className="hud hud-left" data-collapsed={leftCollapsed ? 'true' : 'false'}>
        <div className="hud-top-row">
          <h1 className="hud-title">{t('app.title')}</h1>
          <button
            type="button"
            className="icon-button hud-fold"
            onClick={() => setLeftCollapsed(!leftCollapsed)}
            aria-expanded={!leftCollapsed}
            aria-label={t(leftCollapsed ? 'common.expand' : 'common.collapse')}
            title={t(leftCollapsed ? 'common.expand' : 'common.collapse')}
          >
            {leftCollapsed ? '▸' : '▾'}
          </button>
        </div>
        <div className="view-switch" role="tablist" aria-label={t('world.viewSwitch')}>
          {(['city', 'world', 'reports', 'alliance'] as const).map((id) => (
            <button key={id} type="button" role="tab" className="tab" aria-selected={screen === id} onClick={() => show(id)}>
              {t(`world.view.${id}`)}
              {id === 'reports' && unread > 0 && <span className="tab-badge">{unread}</span>}
              {id === 'alliance' && allianceBadge > 0 && <span className="tab-badge">{allianceBadge}</span>}
            </button>
          ))}
        </div>
        {!leftCollapsed && (
        <>
        <div className="hud-row">
          <strong data-testid="player-name">{player.username}</strong>
          {player.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}
          {cityState?.alliance && <span className="badge badge-alliance">[{cityState.alliance.tag}]</span>}
        </div>
        {faction && (
          <div className="hud-row">
            <span className="badge" style={{ background: faction.color }} data-testid="player-faction">
              {t(`factions.${faction.key}.name`)}
            </span>
          </div>
        )}
        {city && <div className="hud-row hud-muted">{t('hud.cityIn', { zone: t(`zones.${cityState?.zone ?? city.zone}`) })}</div>}
        <LanguageSwitcher />
        <div className="button-row">
          {player.canChangeFaction && (
            <button type="button" className="button button-small" onClick={() => setChangingFaction(true)}>
              {t('hud.changeFaction')}
            </button>
          )}
          <MigrationButton />
          <button type="button" className="button button-small" onClick={() => void auth.logout()}>
            {t('hud.logout')}
          </button>
        </div>
        </>
        )}
        <ConnectionStatus compact={leftCollapsed} />
      </div>
      </HudSlot>

      {import.meta.env.DEV && <DevPanel onShowOnMap={showOnMap} />}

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
