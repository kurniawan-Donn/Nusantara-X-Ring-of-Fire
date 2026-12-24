import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FACTIONS, type AllianceChangedEvent, type AllianceMessage, type MeResponse } from '@nusantarax/shared';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { CityProvider, useCity } from '../city/CityContext';
import { StaminaStatus } from '../city/StaminaStatus';
import { CityView } from '../city/CityView';
import type { PanelTarget } from '../city/panelTarget';
import { PhaserGame, type GameView } from '../game/PhaserGame';
import { worldBridge } from '../game/worldBridge';
import { ReportsScreen } from '../reports/ReportsScreen';
import { AllianceScreen } from '../alliance/AllianceScreen';
import { MigrationButton } from '../city/MigrationButton';
import { socket } from '../net/socket';
import { ServerStatusProvider } from '../net/useServerStatus';
import { ReconnectBanner } from '../ui/ReconnectBanner';
import { WorldView } from '../world/WorldView';
import { ConnectionStatus } from '../ui/ConnectionStatus';
import { HudLayout, HudSlot, isNarrowWindow, useCollapsed } from '../ui/HudLayout';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { NoticeToast } from '../ui/NoticeToast';
import { DevPanel } from '../dev/DevPanel';
import { FactionSelectScreen } from './FactionSelectScreen';
import { GameVersion } from '../ui/GameVersion';
import { InventoryProvider, useInventory } from '../inventory/InventoryContext';
import { InventoryDrawer, useItemList } from '../inventory/InventoryDrawer';
import { SpeedupPickerProvider, useSpeedupPicker } from '../city/SpeedupPicker';
import { QuestProvider, useQuests } from '../quests/QuestContext';
import { QuestDrawer } from '../quests/QuestDrawer';
import { QuestTracker } from '../quests/QuestTracker';
import { speedupQueue, type GoTarget } from '../quests/questView';

type Screen = GameView | 'reports' | 'alliance';

export function GameScreen({ me }: { me: MeResponse }) {
  return (
    <ServerStatusProvider>
      <CityProvider>
        <InventoryProvider>
          <QuestProvider>
            <HudLayout>
              <SpeedupPickerProvider>
                <GameScreenInner me={me} />
              </SpeedupPickerProvider>
              <ReconnectBanner />
            </HudLayout>
          </QuestProvider>
        </InventoryProvider>
      </CityProvider>
    </ServerStatusProvider>
  );
}

function GameScreenInner({ me }: { me: MeResponse }) {
  const { t } = useTranslation();
  const auth = useAuth();
  const { city: cityState, refresh } = useCity();
  const inventory = useInventory();
  const quests = useQuests();
  const speedupPicker = useSpeedupPicker();
  const itemList = useItemList();
  const [changingFaction, setChangingFaction] = useState(false);
  const [leftCollapsed, setLeftCollapsed] = useCollapsed('leftHud', isNarrowWindow());
  const [screen, setScreen] = useState<Screen>('city');
  // Reports cover the canvas; the scene underneath stays whatever was shown last.
  const [scene, setScene] = useState<GameView>('city');
  // A building panel to open when switching to the city from the map HUD (queues, army).
  const [cityPanel, setCityPanel] = useState<PanelTarget | null>(null);
  // Phase 11E: a quest's "Pergi" remounts the city view with its panel open.
  const [cityKey, setCityKey] = useState(0);
  const { player, city } = me;
  const faction = player.faction ? FACTIONS[player.faction] : null;
  const unread = cityState?.unreadReports ?? 0;
  // Alliance tab badge (Phase 10A): the server counts unread chat of others and join requests
  // (survives reloads); chat that arrives between city snapshots is added locally until the
  // next snapshot carries it. Other alliance changes only show a toast.
  const serverUnread = cityState?.alliance?.unread ?? 0;
  const [liveChat, setLiveChat] = useState({ base: 0, count: 0 });
  const [allianceEvent, setAllianceEvent] = useState<{ reason: AllianceChangedEvent['reason']; id: number } | null>(null);
  useEffect(() => {
    const onMessage = (message: AllianceMessage) => {
      if (message.playerId === player.id) return;
      setLiveChat((c) => ({ base: serverUnread, count: (c.base === serverUnread ? c.count : 0) + 1 }));
    };
    const onChanged = (event: AllianceChangedEvent) => {
      setAllianceEvent({ reason: event.reason, id: Date.now() });
      if (event.reason === 'requests') void refresh();
    };
    socket.on('alliance:message', onMessage);
    socket.on('alliance:changed', onChanged);
    return () => {
      socket.off('alliance:message', onMessage);
      socket.off('alliance:changed', onChanged);
    };
  }, [player.id, serverUnread, refresh]);
  const allianceBadge = screen === 'alliance' ? 0 : serverUnread + (liveChat.base === serverUnread ? liveChat.count : 0);

  /** Opening or leaving the Alliance tab marks the chat read up to now. */
  const markAllianceRead = () => {
    if (!cityState?.alliance) return;
    void api('POST', '/api/alliance/read', null)
      .then(() => refresh())
      .catch(() => undefined);
    setLiveChat({ base: 0, count: 0 });
  };

  const show = (next: Screen) => {
    setCityPanel(null);
    if (next === 'alliance' || screen === 'alliance') markAllianceRead();
    setScreen(next);
    if (next === 'city' || next === 'world') setScene(next);
  };
  /** Phase 11E: where a quest's "Pergi" goes (a plot panel, the alliance, the migration button, the map). */
  const goTo = (target: GoTarget) => {
    // v1.1.1: the quest panel gets out of the way of what "Pergi" opens.
    quests.setOpen(false);
    if (target.kind === 'plot') {
      setCityPanel({ plotId: target.plotId, tab: target.tab });
      setCityKey((k) => k + 1);
      setScreen('city');
      setScene('city');
    } else if (target.kind === 'alliance') show('alliance');
    else if (target.kind === 'migrate') setLeftCollapsed(false);
    else if (target.kind === 'speedup') {
      const queue = cityState ? speedupQueue(cityState, inventory.items) : null;
      if (queue) speedupPicker.open(queue);
      else inventory.setOpen(true);
    }
    else {
      worldBridge.requestFind(target.find);
      show('world');
    }
  };
  /** Look at a tile on the map, from any screen. */
  const showOnMap = (tile: { x: number; y: number }) => {
    worldBridge.requestFocus(tile);
    show('world');
  };

  return (
    <>
      <PhaserGame view={scene} />
      {screen === 'city' && <CityView key={cityKey} initialPanel={cityPanel} onFocusMarch={showOnMap} />}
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
        <button
          type="button"
          className={`button button-small inventory-button${inventory.open ? ' button-primary' : ''}`}
          aria-pressed={inventory.open}
          onClick={() => inventory.setOpen(!inventory.open)}
        >
          {t('inventory.button')}
          {inventory.unseen > 0 && <span className="tab-badge">{inventory.unseen}</span>}
        </button>
        <button
          type="button"
          className={`button button-small inventory-button${quests.open ? ' button-primary' : ''}`}
          aria-pressed={quests.open}
          onClick={() => quests.setOpen(!quests.open)}
        >
          {t('quests.button')}
          {(quests.view?.claimable ?? 0) > 0 && <span className="tab-badge">{quests.view?.claimable}</span>}
        </button>
        <QuestTracker onGo={goTo} />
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
        <StaminaStatus />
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
        {!leftCollapsed && <GameVersion />}
      </div>
      </HudSlot>

      {import.meta.env.DEV && <DevPanel onShowOnMap={showOnMap} />}

      {inventory.open && <InventoryDrawer />}
      {quests.open && <QuestDrawer onGo={goTo} />}
      <NoticeToast
        className="toast-quests"
        notice={quests.notice ? { text: quests.notice.newlyDone.every((x) => x.kind === 'daily') ? t('quests.toast.daily') : t('quests.toast.done', { count: quests.notice.newlyDone.filter((x) => x.kind !== 'daily').length }), id: quests.notice.id } : null}
      />
      <NoticeToast
        className="toast-items"
        notice={inventory.notice ? { text: t(`inventory.received.${inventory.notice.source}`, { items: itemList(inventory.notice.items) }), id: inventory.notice.id } : null}
      />
      <NoticeToast className="toast-alliance" notice={allianceEvent ? { text: t(`alliance.event.${allianceEvent.reason}`), id: allianceEvent.id } : null} />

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
