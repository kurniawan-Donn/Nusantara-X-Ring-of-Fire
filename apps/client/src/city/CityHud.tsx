import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { armyPower, UNITS, type CityState } from '@nusantarax/shared';
import { FormError } from '../ui/FormError';
import { HudSlot, isNarrowWindow, useCollapsed } from '../ui/HudLayout';
import { ResourceBar } from '../ui/ResourceBar';
import { useCity } from './CityContext';
import { CompletionToast } from './CompletionToast';
import { EruptionStatus, EruptionToast } from './EruptionStatus';
import { formatClock, predictResources, useServerNow } from './hooks';
import { useAction } from './panelParts';
import type { PanelTarget } from './panelTarget';
import { firstPlot } from './plots';
import { isUrgent, recallableMarches } from './incoming';
import { MarchList } from './MarchList';
import { QueueList } from './QueueList';

/** Development only: amount added to every resource by the dev button. */
const DEV_RESOURCE_GRANT = 10_000;

/**
 * Top-right HUD shared by the City and Map views: resources, army summary, the three queues,
 * the dev shortcut, and completion toasts. `onOpen` opens a building panel (in the city view).
 */
export function CityHud({
  onOpen,
  onFocusMarch,
  onGoHome,
}: {
  onOpen: (target: PanelTarget) => void;
  /** Show a march on the map (switches to the map view when needed). */
  onFocusMarch: (tile: { x: number; y: number }) => void;
  /** "Ke kota" in the incoming-attack banner (Phase 11C-UI): the map centres on my city, the city view on the HQ. */
  onGoHome: () => void;
}) {
  const { t } = useTranslation();
  const { city, clockOffsetMs, loadError, lastCompleted, lastEruption } = useCity();
  const [collapsed, setCollapsed] = useCollapsed('cityHud', isNarrowWindow());
  const serverNow = useServerNow(clockOffsetMs);
  const amounts = city ? predictResources(city, serverNow) : null;

  return (
    <>
      <HudSlot name="right">
        {city && amounts && (
          <div className="hud hud-top-right" data-collapsed={collapsed ? 'true' : 'false'}>
            <div className="hud-top-row">
              <ResourceBar city={city} amounts={amounts} />
              <button
                type="button"
                className="icon-button hud-fold"
                onClick={() => setCollapsed(!collapsed)}
                aria-expanded={!collapsed}
                aria-label={t(collapsed ? 'common.expand' : 'common.collapse')}
                title={t(collapsed ? 'common.expand' : 'common.collapse')}
              >
                {collapsed ? '▸' : '▾'}
              </button>
            </div>
            {/* Folded: resources plus anything that needs attention right now. */}
            <EruptionStatus city={city} serverNow={serverNow} onFocus={onFocusMarch} />
            {!collapsed && (
              <>
                <ArmySummary
                  city={city}
                  onOpen={() => onOpen({ plotId: firstPlot('barracks'), tab: 'troops' })}
                  onOpenWounded={() => onOpen({ plotId: firstPlot('field_hospital'), tab: 'heal' })}
                />
                <ShieldStatus city={city} serverNow={serverNow} />
                <QueueList city={city} amounts={amounts} serverNow={serverNow} onOpen={onOpen} />
                <MarchList city={city} serverNow={serverNow} onFocus={onFocusMarch} />
                {import.meta.env.DEV && <DevResourcesButton />}
              </>
            )}
          </div>
        )}
        {!city && (
          <div className="hud hud-top-right">
            {loadError ? <FormError messageKey={loadError} /> : <p className="hud-muted">{t('common.loading')}</p>}
          </div>
        )}
      </HudSlot>
      {city && city.incomingAttacks.length > 0 && (
        <HudSlot name="notices">
          <IncomingAttacks city={city} serverNow={serverNow} onFocus={onFocusMarch} onGoHome={onGoHome} />
        </HudSlot>
      )}
      <CompletionToast notice={lastCompleted} />
      <EruptionToast notice={lastEruption} timeScale={city?.timeScale ?? 1} />
    </>
  );
}

/** Own city's shield with a countdown (hidden when there is none). */
function ShieldStatus({ city, serverNow }: { city: CityState; serverNow: number }) {
  const { t } = useTranslation();
  if (!city.shieldUntil) return null;
  const left = Date.parse(city.shieldUntil) - serverNow;
  if (left <= 0) return null;
  return <div className="shield-status">{t('hud.shield', { time: formatClock(left) })}</div>;
}

/** Warning banner: enemy attacks heading for this city, with countdowns. Click = show the attacker's city. */
/**
 * Incoming attacks (Phase 8; strengthened in 11C-UI): shown in the City and Map views while any
 * attack is on its way. "Ke kota", "Tarik pasukan" (recalls every own march still out, after a
 * confirmation; fortress garrisons stay, decision K5), "N march di luar", and an urgent colour
 * when an attack lands within a minute (real time).
 */
function IncomingAttacks({ city, serverNow, onFocus, onGoHome }: { city: CityState; serverNow: number; onFocus: (tile: { x: number; y: number }) => void; onGoHome: () => void }) {
  const { t } = useTranslation();
  const { recallMarch } = useCity();
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const recallable = recallableMarches(city);
  const out = city.marches.filter((m) => m.status !== 'garrison').length;
  const urgent = city.incomingAttacks.some((a) => isUrgent(a, serverNow));
  return (
    <div className={`hud incoming-banner${urgent ? ' incoming-urgent' : ''}`} role="alert" data-testid="incoming-banner">
      <strong>{t('hud.incoming.title')}</strong>
      {out > 0 && <span className="incoming-out">{t('hud.incoming.marchesOut', { count: out })}</span>}
      {city.incomingAttacks.map((a) => (
        <button key={a.id} type="button" className={`incoming-item${isUrgent(a, serverNow) ? ' incoming-item-urgent' : ''}`} onClick={() => onFocus(a.from)}>
          {t(a.target.kind === 'fortress' ? 'hud.incoming.fortress' : 'hud.incoming.item', {
            fortress: a.target.kind === 'fortress' ? t('world.fortress', { zone: t('zones.' + a.target.zone) }) : '',
            name: a.attacker.isBot ? `${a.attacker.username} ${t('labels.bot')}` : a.attacker.username,
            time: formatClock(Date.parse(a.arrivesAt) - serverNow),
          })}
        </button>
      ))}
      <div className="incoming-actions">
        <button type="button" className="button button-small" onClick={onGoHome}>
          {t('hud.incoming.goHome')}
        </button>
        {recallable.length > 0 &&
          (confirming ? (
            <>
              <button
                type="button"
                className="button button-small button-danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    // One recall per march (existing endpoint); a march that already turned is skipped.
                    for (const m of recallable) await recallMarch(m.id).catch(() => undefined);
                    setConfirming(false);
                  })
                }
              >
                {t('hud.incoming.recallConfirm', { count: recallable.length })}
              </button>
              <button type="button" className="button button-small" disabled={busy} onClick={() => setConfirming(false)}>
                {t('common.cancel')}
              </button>
            </>
          ) : (
            <button type="button" className="button button-small" onClick={() => setConfirming(true)}>
              {t('hud.incoming.recall')}
            </button>
          ))}
      </div>
      <FormError messageKey={error} />
    </div>
  );
}


/** Power (combat units only) and unit counts; the wounded lead to the Hospital's healing tab (v1.1.1). */
function ArmySummary({ city, onOpen, onOpenWounded }: { city: CityState; onOpen: () => void; onOpenWounded: () => void }) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  // Troops on marches are not in city.troops; power counts every healthy unit the player owns.
  const away = city.marches.flatMap((m) => m.troops);
  const inCity = city.troops.reduce((sum, row) => sum + row.count, 0);
  const out = away.reduce((sum, s) => sum + s.count, 0);
  const scouts = [...city.troops, ...away].filter((row) => !UNITS[row.unitType].combat).reduce((sum, row) => sum + row.count, 0);
  const wounded = city.troops.reduce((sum, row) => sum + row.wounded, 0);
  return (
    <div className="army-row">
      <button type="button" className="army-summary" onClick={onOpen}>
        <span>
          {t('hud.power')}: <strong data-testid="army-power">{fmt.format(armyPower([...city.troops, ...away]))}</strong>
        </span>
        <span className="hud-muted">{t('hud.inCity', { value: fmt.format(inCity) })}</span>
        {out > 0 && <span className="hud-muted">{t('hud.outside', { value: fmt.format(out) })}</span>}
        {scouts > 0 && <span className="hud-muted">{t('hud.scouts', { value: fmt.format(scouts) })}</span>}
      </button>
      {wounded > 0 && (
        <button type="button" className="army-summary army-wounded" onClick={onOpenWounded} data-testid="army-wounded">
          {t('hud.wounded', { value: fmt.format(wounded) })}
        </button>
      )}
    </div>
  );
}

/** Development only: +10,000 of every resource (server refuses outside development). */
function DevResourcesButton() {
  const { t, i18n } = useTranslation();
  const { devAddResources } = useCity();
  const { busy, error, run } = useAction();
  const amount = new Intl.NumberFormat(i18n.resolvedLanguage).format(DEV_RESOURCE_GRANT);
  return (
    <div className="dev-row">
      <button
        type="button"
        className="button button-small dev-button"
        disabled={busy}
        onClick={() =>
          void run(() =>
            devAddResources({ food: DEV_RESOURCE_GRANT, obsidian: DEV_RESOURCE_GRANT, sulfur: DEV_RESOURCE_GRANT, geothermal: DEV_RESOURCE_GRANT }),
          )
        }
      >
        {t('dev.addResources', { amount })}
      </button>
      <FormError messageKey={error} />
    </div>
  );
}
