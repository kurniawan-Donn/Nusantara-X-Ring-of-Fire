import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  devCreateAllianceResponseSchema,
  devOpponentSchema,
  devOpponentsResponseSchema,
  FORTRESS_ZONES,
  ZONE_KEYS,
  type DevOpponent,
  type FortressZone,
  type ZoneKey,
} from '@nusantarax/shared';
import { api } from '../api/client';
import { useCity } from '../city/CityContext';
import { useAction } from '../city/panelParts';
import { FormError } from '../ui/FormError';
import { Drawer } from '../ui/Drawer';
import { HudSlot } from '../ui/HudLayout';
import { DevPlotTools } from './DevPlotTools';
import { DevItemTools } from './DevItemTools';
import { DevServerTools } from './DevServerTools';
import { DevSurvivorTools } from './DevSurvivorTools';
import { DevMarketTools } from './DevMarketTools';
import { DevQuestTools } from './DevQuestTools';

const LAND_ZONES = ZONE_KEYS.filter((z) => z !== 'alas_strait');
/** Defaults for a quick test opponent. */
const DEFAULT_OPPONENT = { troops: 30, resources: 20_000 };

/**
 * Development-only panel (rendered only in Vite dev builds; the server registers these endpoints
 * only when NODE_ENV=development): move my city, create test opponents [BOT], shields, and
 * logging in as a bot to see its side. Moving and switching accounts reload the page.
 */
export function DevPanel({ onShowOnMap }: { onShowOnMap: (tile: { x: number; y: number }) => void }) {
  const { t } = useTranslation();
  const { city, refresh } = useCity();
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [opponents, setOpponents] = useState<DevOpponent[]>([]);
  const [moveZone, setMoveZone] = useState<ZoneKey>('sumbawa_west');
  const [tile, setTile] = useState({ x: '', y: '' });
  const [opZone, setOpZone] = useState<ZoneKey>('sumbawa_west');
  const [opTroops, setOpTroops] = useState(DEFAULT_OPPONENT.troops);
  const [opResources, setOpResources] = useState(DEFAULT_OPPONENT.resources);
  const [shieldTarget, setShieldTarget] = useState('');
  const [minutes, setMinutes] = useState(20);
  const [hq, setHq] = useState(6);
  const [botMembers, setBotMembers] = useState(3);
  const [botTroops, setBotTroops] = useState(800);
  const [botFortress, setBotFortress] = useState<FortressZone | ''>('');
  const [botGarrison, setBotGarrison] = useState(300);
  const [fortZone, setFortZone] = useState<FortressZone>('sumbawa_west');
  const [fortTag, setFortTag] = useState('');
  const num = (v: string, min = 0) => Math.max(min, Math.floor(Number(v)) || 0);

  const loadOpponents = useCallback(async () => {
    const response = await api('GET', '/api/dev/opponents', devOpponentsResponseSchema);
    setOpponents(response.opponents);
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    api('GET', '/api/dev/opponents', devOpponentsResponseSchema).then(
      (response) => active && setOpponents(response.opponents),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [open]);

  const toggle = (
    <HudSlot name="leftBottom">
      <div className="hud dev-panel-toggle">
        <button type="button" className="button button-small dev-button" aria-pressed={open} onClick={() => setOpen(!open)}>
          {t('dev.panel.open')}
        </button>
      </div>
    </HudSlot>
  );
  if (!open) return toggle;

  const move = (body: object) =>
    run(async () => {
      await api('POST', '/api/dev/city/move', null, body);
      window.location.reload();
    });

  const zoneSelect = (value: ZoneKey, onChange: (z: ZoneKey) => void) => (
    <select className="select-input" value={value} onChange={(e) => onChange(e.target.value as ZoneKey)} aria-label={t('dev.panel.zone')}>
      {LAND_ZONES.map((z) => (
        <option key={z} value={z}>
          {t(`zones.${z}`)}
        </option>
      ))}
    </select>
  );

  return (
    <>
    {toggle}
    <Drawer className="dev-panel" title={t('dev.panel.title')} onClose={() => setOpen(false)}>
      <DevServerTools />

      <section className="panel-section">
        <h3>{t('dev.panel.move')}</h3>
        <div className="dev-row">
          {zoneSelect(moveZone, setMoveZone)}
          <button type="button" className="button button-small" disabled={busy} onClick={() => void move({ zone: moveZone })}>
            {t('dev.panel.toZone')}
          </button>
        </div>
        <div className="dev-row">
          <input className="number-input" placeholder={t('dev.panel.x')} value={tile.x} onChange={(e) => setTile({ ...tile, x: e.target.value })} aria-label={t('dev.panel.x')} />
          <input className="number-input" placeholder={t('dev.panel.y')} value={tile.y} onChange={(e) => setTile({ ...tile, y: e.target.value })} aria-label={t('dev.panel.y')} />
          <button type="button" className="button button-small" disabled={busy} onClick={() => void move({ x: Number(tile.x), y: Number(tile.y) })}>
            {t('dev.panel.toTile')}
          </button>
        </div>
      </section>

      <section className="panel-section">
        <h3>{t('dev.panel.botAlliance')}</h3>
        <div className="dev-row">
          {zoneSelect(opZone, setOpZone)}
          <label className="dev-field">
            {t('dev.panel.members')}
            <input type="number" className="number-input" min={1} max={20} value={botMembers} onChange={(e) => setBotMembers(Math.min(20, num(e.target.value, 1)))} />
          </label>
          <label className="dev-field">
            {t('dev.panel.troopsT2')}
            <input type="number" className="number-input" min={0} value={botTroops} onChange={(e) => setBotTroops(num(e.target.value))} />
          </label>
        </div>
        <div className="dev-row">
          <select className="select-input" value={botFortress} onChange={(e) => setBotFortress(e.target.value as FortressZone | '')} aria-label={t('dev.panel.holdFortress')}>
            <option value="">{t('dev.panel.noFortress')}</option>
            {FORTRESS_ZONES.map((z) => (
              <option key={z} value={z}>
                {t('world.fortress', { zone: t(`zones.${z}`) })}
              </option>
            ))}
          </select>
          <label className="dev-field">
            {t('dev.panel.garrisonT2')}
            <input type="number" className="number-input" min={0} value={botGarrison} onChange={(e) => setBotGarrison(num(e.target.value))} />
          </label>
          <button
            type="button"
            className="button button-small"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const created = await api('POST', '/api/dev/alliances', devCreateAllianceResponseSchema, {
                  members: botMembers,
                  zone: opZone,
                  troops: botTroops > 0 ? [{ unitType: 'infantry', tier: 2, count: botTroops }] : [],
                  resources: { food: 20_000, obsidian: 20_000, sulfur: 5_000, geothermal: 1_000 },
                  ...(botFortress ? { fortressZone: botFortress, garrison: botGarrison > 0 ? [{ unitType: 'infantry', tier: 2, count: botGarrison }] : [] } : {}),
                });
                setMessage(t('dev.panel.botAllianceCreated', { tag: created.alliance.tag, count: created.members.length }));
                await loadOpponents();
              })
            }
          >
            {t('dev.panel.createBotAlliance')}
          </button>
        </div>
      </section>

      <section className="panel-section">
        <h3>{t('dev.panel.fortressOwner')}</h3>
        <div className="dev-row">
          <select className="select-input" value={fortZone} onChange={(e) => setFortZone(e.target.value as FortressZone)} aria-label={t('dev.panel.fortressOwner')}>
            {FORTRESS_ZONES.map((z) => (
              <option key={z} value={z}>
                {t('world.fortress', { zone: t(`zones.${z}`) })}
              </option>
            ))}
          </select>
          <input className="text-input" style={{ width: 80 }} maxLength={4} placeholder={t('dev.panel.tagOrNeutral')} value={fortTag} onChange={(e) => setFortTag(e.target.value.toUpperCase())} />
          <button
            type="button"
            className="button button-small"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await api('POST', '/api/dev/fortress', null, { zone: fortZone, allianceTag: fortTag.trim() ? fortTag.trim() : null });
                setMessage(t('dev.panel.done'));
                await refresh();
              })
            }
          >
            {t('dev.panel.setOwner')}
          </button>
        </div>
      </section>

      <section className="panel-section">
        <h3>{t('dev.panel.hq')}</h3>
        <div className="dev-row">
          <input type="number" className="number-input" min={1} max={10} value={hq} onChange={(e) => setHq(Math.max(1, Math.min(10, Math.floor(Number(e.target.value)) || 1)))} aria-label={t('dev.panel.hq')} />
          <button
            type="button"
            className="button button-small"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await api('POST', '/api/dev/city/hq', null, { level: hq });
                await refresh();
                setMessage(t('dev.panel.done'));
              })
            }
          >
            {t('dev.panel.setHq')}
          </button>
        </div>
      </section>

      <DevItemTools busy={busy} run={run} />
      {city && <DevMarketTools city={city} busy={busy} run={run} onDone={() => setMessage(t('dev.panel.done'))} />}
      {city && <DevQuestTools busy={busy} run={run} onDone={() => setMessage(t('dev.panel.done'))} />}
      {city && <DevSurvivorTools city={city} busy={busy} run={run} onDone={() => setMessage(t('dev.panel.done'))} />}
      {city && <DevPlotTools city={city} busy={busy} run={run} onDone={() => setMessage(t('dev.panel.done'))} onFilled={(count) => setMessage(t('dev.panel.fillPlotsDone', { count }))} />}

      <section className="panel-section">
        <h3>{t('dev.panel.opponents')}</h3>
        <div className="dev-row">
          {zoneSelect(opZone, setOpZone)}
          <label className="dev-field">
            {t('dev.panel.troops')}
            <input type="number" className="number-input" min={0} value={opTroops} onChange={(e) => setOpTroops(Math.max(0, Math.floor(Number(e.target.value)) || 0))} />
          </label>
          <label className="dev-field">
            {t('dev.panel.resources')}
            <input type="number" className="number-input" min={0} value={opResources} onChange={(e) => setOpResources(Math.max(0, Math.floor(Number(e.target.value)) || 0))} />
          </label>
          <button
            type="button"
            className="button button-small"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const created = await api('POST', '/api/dev/opponents', devOpponentSchema, {
                  zone: opZone,
                  troops: opTroops > 0 ? [{ unitType: 'infantry', tier: 1, count: opTroops }] : [],
                  resources: { food: opResources, obsidian: opResources, sulfur: opResources, geothermal: 0 },
                  reveal: true,
                });
                setMessage(t('dev.panel.created', { name: created.username, x: created.x, y: created.y }));
                await loadOpponents();
              })
            }
          >
            {t('dev.panel.create')}
          </button>
        </div>
        {opponents.length === 0 ? (
          <p className="hud-muted">{t('dev.panel.none')}</p>
        ) : (
          <ul className="dev-list">
            {opponents.map((o) => (
              <li key={o.username}>
                <span>
                  {o.username} <span className="badge badge-bot">{t('labels.bot')}</span> · {t(`zones.${o.zone}`)}
                  {o.x !== null && o.y !== null && <> · {t('world.coords', { x: o.x, y: o.y })}</>}
                  {o.shieldUntil && <> · {t('world.shielded')}</>}
                </span>
                {o.x !== null && o.y !== null && (
                  <button type="button" className="button button-small" onClick={() => onShowOnMap({ x: o.x as number, y: o.y as number })}>
                    {t('dev.panel.showOnMap')}
                  </button>
                )}
                <button
                  type="button"
                  className="button button-small"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await api('POST', '/api/dev/impersonate', null, { username: o.username });
                      window.location.reload();
                    })
                  }
                >
                  {t('dev.panel.impersonate')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel-section">
        <h3>{t('dev.panel.shield')}</h3>
        <div className="dev-row">
          <select className="select-input" value={shieldTarget} onChange={(e) => setShieldTarget(e.target.value)} aria-label={t('dev.panel.target')}>
            <option value="">{t('dev.panel.mine')}</option>
            {opponents.map((o) => (
              <option key={o.username} value={o.username}>
                {o.username}
              </option>
            ))}
          </select>
          <label className="dev-field">
            {t('dev.panel.minutes')}
            <input type="number" className="number-input" min={1} value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.floor(Number(e.target.value)) || 1))} />
          </label>
          {([minutes, null] as const).map((value) => (
            <button
              key={value === null ? 'clear' : 'set'}
              type="button"
              className="button button-small"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api('POST', '/api/dev/shield', null, { ...(shieldTarget ? { username: shieldTarget } : {}), minutes: value });
                  setMessage(t('dev.panel.done'));
                  await Promise.all([refresh(), loadOpponents()]);
                })
              }
            >
              {t(value === null ? 'dev.panel.clearShield' : 'dev.panel.setShield')}
            </button>
          ))}
        </div>
      </section>

      {message && <p className="hud-muted small">{message}</p>}
      <FormError messageKey={error} />
    </Drawer>
    </>
  );
}
