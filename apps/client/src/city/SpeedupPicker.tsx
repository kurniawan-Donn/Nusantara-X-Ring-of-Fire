import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { speedupPreviewSchema, speedupStock, type CityState, type ItemStack, type SpeedupMode, type SpeedupPreview, type SpeedupQueue } from '@nusantarax/shared';
import { ApiError } from '../api/client';
import { ItemIcon } from '../inventory/InventoryDrawer';
import { newRequestKey, useInventory } from '../inventory/InventoryContext';
import { formatGameDuration } from '../inventory/format';
import { Drawer } from '../ui/Drawer';
import { FormError } from '../ui/FormError';
import { useCity } from './CityContext';
import { formatClock, useServerNow } from './hooks';
import { plotName } from './plots';
import { manualPreview, queueKey, queueRow, showFreeFinish } from './speedupView';

/**
 * Speedup picker (Phase 11B-2): matching items with counts and a local preview, or "Pakai otomatis"
 * with a mode (server preview, then confirm). Real-time countdown, everything else in GAME time
 * (decision K3). One picker for the whole game screen.
 */

interface PickerApi {
  open: (queue: SpeedupQueue) => void;
}
const PickerContext = createContext<PickerApi | null>(null);

export function SpeedupPickerProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<SpeedupQueue | null>(null);
  const api = useMemo<PickerApi>(() => ({ open: setQueue }), []);
  return (
    <PickerContext.Provider value={api}>
      {children}
      {queue && <SpeedupPicker key={queueKey(queue)} queue={queue} onClose={() => setQueue(null)} />}
    </PickerContext.Provider>
  );
}

export function useSpeedupPicker(): PickerApi {
  const value = useContext(PickerContext);
  if (!value) throw new Error('useSpeedupPicker must be used inside <SpeedupPickerProvider>');
  return value;
}

/** Name of what a queue is doing ("Markas → Lv 5", "Latih 50 Penjaga Kaldera T1", "Rawat 20 pasukan"). */
export function useQueueTitle() {
  const { t } = useTranslation();
  return (city: CityState, queue: SpeedupQueue): string => {
    if (queue.kind === 'build') {
      const row = city.queues.find((q) => q.slot === queue.slot);
      return row ? t('city.queue.item', { name: plotName(t, row.plotId), level: row.toLevel }) : t('speedup.slotEmpty', { slot: queue.slot });
    }
    if (queue.kind === 'train') {
      const q = city.trainingQueue;
      return q ? t('military.queue.training', { count: q.count, name: t(`units.${q.unitType}.name`), tier: q.tier }) : t('military.queue.trainingEmpty');
    }
    const h = city.healingQueue;
    return h ? t('military.queue.healing', { count: h.items.reduce((s, i) => s + i.count, 0) }) : t('military.queue.healingEmpty');
  };
}

function SpeedupPicker({ queue, onClose }: { queue: SpeedupQueue; onClose: () => void }) {
  const { t } = useTranslation();
  const { city, clockOffsetMs, speedup, autoSpeedup, previewSpeedup } = useCity();
  const { items: owned } = useInventory();
  const serverNow = useServerNow(clockOffsetMs);
  const title = useQueueTitle();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [mode, setMode] = useState<SpeedupMode>('finish');
  const [auto, setAuto] = useState<SpeedupPreview | null>(null);
  const [requestKey, setRequestKey] = useState(newRequestKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();

  const row = city ? queueRow(city, queue) : null;
  // The queue finished (timer, speedup, free finish): nothing left to speed up.
  useEffect(() => {
    if (city && !row) onClose();
  }, [city, row, onClose]);

  const stock = useMemo(() => speedupStock(owned, queue.kind), [owned, queue.kind]);
  const chosen: ItemStack[] = stock.map((s) => ({ itemId: s.itemId, count: Math.min(counts[s.itemId] ?? 0, s.count) })).filter((s) => s.count > 0);
  if (!city || !row) return null;
  const manual = manualPreview(city, queue, chosen, serverNow);
  const remainingReal = Date.parse(row.endsAt) - serverNow;
  const fresh = () => setRequestKey(newRequestKey());

  const change = (itemId: string, delta: number, max: number) => {
    setCounts((c) => ({ ...c, [itemId]: Math.max(0, Math.min(max, (c[itemId] ?? 0) + delta)) }));
    setAuto(null);
    setNote(undefined);
    fresh();
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      if (err instanceof ApiError && err.reason === 'plan_changed') {
        // The server's choice changed since the preview: show the new one to confirm again.
        const parsed = speedupPreviewSchema.safeParse(err.preview);
        if (parsed.success) setAuto(parsed.data);
        setNote('speedup.planChanged');
        fresh();
      } else setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
    } finally {
      setBusy(false);
    }
  };

  const applyManual = () =>
    run(async () => {
      await speedup(queue, chosen, requestKey);
      setCounts({});
      fresh();
    });
  const previewAuto = () =>
    run(async () => {
      setNote(undefined);
      setAuto(await previewSpeedup(queue, { mode }));
      fresh();
    });
  const confirmAuto = () =>
    run(async () => {
      if (!auto) return;
      await autoSpeedup(queue, mode, auto.items, requestKey);
      setAuto(null);
      fresh();
    });

  return (
    <Drawer className="speedup-drawer" title={t('speedup.title')} subtitle={title(city, queue)} onClose={onClose}>
      <p className="speedup-remaining">
        <span>{t('speedup.remainingReal', { time: formatClock(remainingReal) })}</span>
        <span className="hud-muted">{t('speedup.remainingGame', { time: formatGameDuration(t, Math.max(0, remainingReal) * city.timeScale / 1000) })}</span>
      </p>
      {showFreeFinish(city, queue, serverNow) && <p className="hud-muted small">{t('speedup.freeHint')}</p>}

      <section className="panel-section">
        <h3>{t('speedup.items')}</h3>
        {stock.length === 0 && <p className="hud-muted">{t('speedup.noItems')}</p>}
        <ul className="speedup-items">
          {stock.map((s) => (
            <li key={s.itemId} className="speedup-item">
              <ItemIcon itemId={s.itemId} size={28} />
              <span className="speedup-item-name">
                {t(`items.${s.itemId}.name`)}
                <span className="hud-muted small">{t('speedup.owned', { count: s.count })}</span>
              </span>
              <span className="stepper">
                <button type="button" className="icon-button" disabled={busy || !(counts[s.itemId] ?? 0)} onClick={() => change(s.itemId, -1, s.count)} aria-label={t('speedup.less')}>
                  −
                </button>
                <span className="stepper-value">{Math.min(counts[s.itemId] ?? 0, s.count)}</span>
                <button type="button" className="icon-button" disabled={busy || (counts[s.itemId] ?? 0) >= s.count} onClick={() => change(s.itemId, 1, s.count)} aria-label={t('speedup.more')}>
                  +
                </button>
              </span>
            </li>
          ))}
        </ul>
        {manual && chosen.length > 0 && <PreviewLines preview={manual} />}
        <button type="button" className="button button-primary" disabled={busy || chosen.length === 0} onClick={() => void applyManual()}>
          {busy ? t('common.loading') : t('speedup.use')}
        </button>
      </section>

      <section className="panel-section">
        <h3>{t('speedup.auto')}</h3>
        <div className="speedup-modes" role="radiogroup" aria-label={t('speedup.auto')}>
          {(['finish', 'no_waste'] as const).map((m) => (
            <label key={m} className="speedup-mode">
              <input
                type="radio"
                name="speedup-mode"
                checked={mode === m}
                onChange={() => {
                  setMode(m);
                  setAuto(null);
                  setNote(undefined);
                }}
              />
              <span>
                {t(`speedup.mode.${m}`)}
                <span className="hud-muted small">{t(`speedup.modeHint.${m}`)}</span>
              </span>
            </label>
          ))}
        </div>
        {!auto && (
          <button type="button" className="button" disabled={busy || stock.length === 0} onClick={() => void previewAuto()}>
            {t('speedup.autoPreview')}
          </button>
        )}
        {auto && (
          <>
            {note && <p className="blocked-reason">{t(note)}</p>}
            {auto.items.length === 0 ? (
              <p className="hud-muted">{t('speedup.autoNothing')}</p>
            ) : (
              <>
                <p className="small">{auto.items.map((s) => `${s.count}× ${t(`items.${s.itemId}.name`)}`).join(', ')}</p>
                <PreviewLines preview={auto} />
              </>
            )}
            <div className="button-row">
              <button type="button" className="button button-primary" disabled={busy || auto.items.length === 0} onClick={() => void confirmAuto()}>
                {t('speedup.confirm')}
              </button>
              <button type="button" className="button" disabled={busy} onClick={() => setAuto(null)}>
                {t('common.back')}
              </button>
            </div>
          </>
        )}
      </section>
      <FormError messageKey={error} />
    </Drawer>
  );
}

/** Game-time preview: total, left after, waste (with the warning). */
function PreviewLines({ preview }: { preview: SpeedupPreview }) {
  const { t } = useTranslation();
  const game = (ms: number) => formatGameDuration(t, ms / 1000);
  return (
    <div className="speedup-preview">
      <p className="small">{t('speedup.total', { time: game(preview.totalGameMs) })}</p>
      <p className="small">{preview.finishes ? t('speedup.finishes') : t('speedup.after', { time: game(preview.remainingGameMsAfter) })}</p>
      {preview.wasteGameMs >= 60_000 && (
        <p className={preview.wasteful ? 'blocked-reason' : 'hud-muted small'}>
          {t(preview.wasteful ? 'speedup.wasteWarning' : 'speedup.waste', { time: game(preview.wasteGameMs) })}
        </p>
      )}
    </div>
  );
}
