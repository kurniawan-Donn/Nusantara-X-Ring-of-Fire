import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { devItemLedgerResponseSchema, ITEM_IDS, type ItemId, type ItemLedgerEntry } from '@nusantarax/shared';
import { api } from '../api/client';
import { useInventory } from '../inventory/InventoryContext';

/**
 * Panel Dev (Phase 11B-1): add or remove items of my account or another one (bots included),
 * give the starter pack again, and read the item ledger.
 */
export function DevItemTools({ busy, run }: { busy: boolean; run: (fn: () => Promise<unknown>) => Promise<boolean> }) {
  const { t } = useTranslation();
  const { reload } = useInventory();
  const [itemId, setItemId] = useState<ItemId>('speed_any_5m');
  const [amount, setAmount] = useState(1);
  const [username, setUsername] = useState('');
  const [ledger, setLedger] = useState<ItemLedgerEntry[] | null>(null);
  const who = username.trim() ? { username: username.trim() } : {};

  const change = (delta: number) =>
    void run(async () => {
      await api('POST', '/api/dev/items', null, { ...who, itemId, delta });
      await reload();
    });

  return (
    <section className="panel-section">
      <h3>{t('dev.panel.items')}</h3>
      <div className="dev-row">
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder={t('dev.panel.itemUser')} aria-label={t('dev.panel.itemUser')} />
      </div>
      <div className="dev-row">
        <select value={itemId} onChange={(e) => setItemId(e.target.value as ItemId)} aria-label={t('dev.panel.item')}>
          {ITEM_IDS.map((id) => (
            <option key={id} value={id}>
              {t(`items.${id}.name`)}
            </option>
          ))}
        </select>
        <input
          type="number"
          className="number-input"
          min={1}
          max={10000}
          value={amount}
          onChange={(e) => setAmount(Math.max(1, Math.min(10000, Math.floor(Number(e.target.value)) || 1)))}
          aria-label={t('dev.panel.itemAmount')}
        />
        <button type="button" className="button button-small" disabled={busy} onClick={() => change(amount)}>
          {t('dev.panel.itemAdd')}
        </button>
        <button type="button" className="button button-small" disabled={busy} onClick={() => change(-amount)}>
          {t('dev.panel.itemRemove')}
        </button>
      </div>
      <div className="dev-row">
        <button
          type="button"
          className="button button-small"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api('POST', '/api/dev/items/starter-pack', null, who);
              await reload();
            })
          }
        >
          {t('dev.panel.starterPack')}
        </button>
        <button
          type="button"
          className="button button-small"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const query = username.trim() ? `?username=${encodeURIComponent(username.trim())}` : '';
              setLedger((await api('GET', `/api/dev/items/ledger${query}`, devItemLedgerResponseSchema)).entries);
            })
          }
        >
          {t('dev.panel.itemLedger')}
        </button>
      </div>
      {ledger && (
        <ul className="dev-plot-status small">
          {ledger.length === 0 && <li className="hud-muted">{t('dev.panel.itemLedgerEmpty')}</li>}
          {ledger.map((e, i) => (
            <li key={`${e.at}-${i}`}>
              {new Date(e.at).toLocaleTimeString()} · {t(`items.${e.itemId}.name`)} {e.delta > 0 ? `+${e.delta}` : e.delta} → {e.balance}{' '}
              <span className="hud-muted">{t(`dev.panel.itemSource.${e.source}`)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
