import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ITEM_CATEGORIES, ITEMS, INVENTORY, LOOT_TABLES, type ItemCategory, type ItemId, type ItemStack, type ItemUseResult } from '@nusantarax/shared';
import { itemAssets, itemIcon } from '../assets/manifest';
import { ApiError } from '../api/client';
import { useCity } from '../city/CityContext';
import { Drawer } from '../ui/Drawer';
import { FormError } from '../ui/FormError';
import { newRequestKey, useInventory } from './InventoryContext';
import { formatGameDuration, shortDuration } from './format';

/** Item icon with a rarity frame; speedups carry their duration in the corner (v1.1.1). */
export function ItemIcon({ itemId, size = 32 }: { itemId: ItemId; size?: number }) {
  const { t } = useTranslation();
  const item = ITEMS[itemId];
  const image = (
    <img
      className="item-icon"
      src={itemIcon(item.iconKey).url}
      width={size}
      height={size}
      alt=""
      style={{ borderColor: itemAssets.rarity[item.rarity] }}
    />
  );
  if (item.effect.kind !== 'speedup') return image;
  return (
    <span className="item-icon-wrap">
      {image}
      <span className="item-duration">{shortDuration(t, item.effect.seconds)}</span>
    </span>
  );
}

/** "2× Peti Ash Walker, 1× Percepatan 5 menit". */
export function useItemList() {
  const { t } = useTranslation();
  return (stacks: readonly ItemStack[]) => stacks.map((s) => `${s.count}× ${t(`items.${s.itemId}.name`)}`).join(', ');
}

/**
 * Inventory drawer (Phase 11B-1): tabs per category, item detail with its effect, use with a
 * count (resource packs and chests), chest results. Speedups are used on a queue (Phase 11B-2).
 */
export function InventoryDrawer() {
  const { t, i18n } = useTranslation();
  const { items, setOpen, loaded } = useInventory();
  const [tab, setTab] = useState<ItemCategory>('speedup');
  const [selected, setSelected] = useState<ItemId | null>(null);
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);
  const inTab = useMemo(() => items.filter((e) => ITEMS[e.itemId].category === tab), [items, tab]);
  // The selected item stays open at 0 after its last use, so the result (chest contents) stays visible.
  const current = selected ? items.find((e) => e.itemId === selected) ?? { itemId: selected, quantity: 0 } : null;

  return (
    <Drawer className="inventory-drawer" title={t('inventory.title')} onClose={() => setOpen(false)}>
      <div className="tabs" role="tablist">
        {ITEM_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            className="tab"
            aria-selected={tab === c}
            onClick={() => {
              setTab(c);
              setSelected(null);
            }}
          >
            {t(`inventory.category.${c}`)}
          </button>
        ))}
      </div>
      {loaded && inTab.length === 0 && <p className="hud-muted">{t('inventory.empty')}</p>}
      <ul className="item-grid">
        {inTab.map((e) => (
          <li key={e.itemId}>
            <button
              type="button"
              className="item-cell"
              aria-pressed={selected === e.itemId}
              title={t(`items.${e.itemId}.name`)}
              onClick={() => setSelected(e.itemId)}
            >
              <ItemIcon itemId={e.itemId} />
              <span className="item-count">{fmt.format(e.quantity)}</span>
            </button>
          </li>
        ))}
      </ul>
      {current && <ItemDetail key={current.itemId} itemId={current.itemId} quantity={current.quantity} />}
    </Drawer>
  );
}

function ItemDetail({ itemId, quantity }: { itemId: ItemId; quantity: number }) {
  const { t, i18n } = useTranslation();
  const { applyItem } = useInventory();
  const { city } = useCity();
  const list = useItemList();
  const item = ITEMS[itemId];
  const effect = item.effect;
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);
  const max = Math.min(quantity, INVENTORY.maxUseCount);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [result, setResult] = useState<ItemUseResult | null>(null);
  // One key per intent: a retry of the same click sends the same key.
  const [requestKey, setRequestKey] = useState(newRequestKey);
  const n = Math.max(1, Math.min(max, count));

  const effectText =
    effect.kind === 'speedup'
      ? t(`inventory.effect.speedup.${effect.target}`, { time: formatGameDuration(t, effect.seconds) })
      : effect.kind === 'resource'
        ? t('inventory.effect.resource', { amount: fmt.format(effect.amount), resource: t(`resources.${effect.resource}`) })
        : effect.kind === 'stamina'
          ? t('inventory.effect.stamina', { amount: fmt.format(effect.amount) })
          : t('inventory.effect.chest');
  // Resource packs above the warehouse: warn first (decided 2026-11-13).
  const over =
    effect.kind === 'resource' && city ? city.resources[effect.resource] + effect.amount * n > city.capacity && quantity > 0 : false;

  const run = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const response = await applyItem(itemId, n, requestKey);
      setResult(response.result);
      setRequestKey(newRequestKey());
      setCount(1);
    } catch (e) {
      setError(e instanceof ApiError ? e.messageKey : 'errors.internal');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel-section item-detail">
      <h3>
        <ItemIcon itemId={itemId} size={40} /> {t(`items.${itemId}.name`)}
      </h3>
      <p className="hud-muted small">
        {t(`inventory.rarity.${item.rarity}`)} · {t('inventory.owned', { n: quantity })}
      </p>
      <p>{t(`items.${itemId}.desc`, { count: effect.kind === 'chest' ? LOOT_TABLES[effect.lootTableId].rolls : 0 })}</p>
      <p className="small">{effectText}</p>
      {effect.kind === 'speedup' ? (
        <p className="hud-muted small">{t('inventory.useOnQueue')}</p>
      ) : (
        <>
          {max > 1 && (
            <label className="dev-row">
              {t('inventory.count')}
              <input
                type="number"
                className="number-input"
                min={1}
                max={max}
                value={n}
                onChange={(e) => setCount(Math.floor(Number(e.target.value)) || 1)}
                aria-label={t('inventory.count')}
              />
              <button type="button" className="button button-small" onClick={() => setCount(max)}>
                {t('inventory.max')}
              </button>
            </label>
          )}
          {over && effect.kind === 'resource' && <p className="blocked-reason">{t('inventory.overCapacity', { resource: t(`resources.${effect.resource}`) })}</p>}
          {quantity > 0 && (
            <button type="button" className="button button-primary" disabled={busy} onClick={() => void run()}>
              {t(effect.kind === 'chest' ? 'inventory.open' : 'inventory.use', { n })}
            </button>
          )}
        </>
      )}
      <FormError messageKey={error} />
      {result?.kind === 'chest' && (
        <div className="chest-result" role="status">
          <strong>{t('inventory.chestResult')}</strong>
          <ul>
            {result.items.map((s) => (
              <li key={s.itemId}>
                <ItemIcon itemId={s.itemId} size={24} /> {list([s])}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result?.kind === 'stamina' && (
        <p className="small" role="status">
          {t('inventory.staminaAdded', { amount: fmt.format(result.amount), value: fmt.format(Math.floor(result.value)) })}
        </p>
      )}
      {result?.kind === 'resource' && (
        <p className="small" role="status">
          {t('inventory.resourceAdded', { amount: fmt.format(result.amount), resource: t(`resources.${result.resource}`) })}
          {result.overCapacity && ` ${t('inventory.nowOverCapacity')}`}
        </p>
      )}
    </section>
  );
}
