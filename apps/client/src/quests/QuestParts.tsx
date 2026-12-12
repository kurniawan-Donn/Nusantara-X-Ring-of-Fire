import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { chapterById, questById, type QuestGoal, type QuestReward, type QuestView } from '@nusantarax/shared';
import { useCity } from '../city/CityContext';
import { useItemList } from '../inventory/InventoryDrawer';
import { FormError } from '../ui/FormError';
import { ApiError } from '../api/client';
import { useQuests } from './QuestContext';
import { goalParams, goTarget, type GoTarget } from './questView';

/** One line for a goal: "Bangun Ladang Abu #2", "Kalahkan 2 kamp Ash Walker", … (`quests.goal.<kind>`). */
export function goalText(t: TFunction, goal: QuestGoal, language?: string): string {
  const raw = goalParams(goal);
  // Large amounts read as "8.000" (id) / "8,000" (en).
  const params = 'amount' in raw ? { ...raw, amount: new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(Number(raw.amount)) } : raw;
  const name = 'key' in params ? t(`buildings.${String(params.key)}.name`) : '';
  if (goal.kind === 'building') {
    if (goal.plotId && goal.level === 1) return t('quests.goal.build_instance', { name, instance: params.instance });
    if (goal.level === 1) return t('quests.goal.build', { name });
    return t('quests.goal.building', { name, level: goal.level });
  }
  if (goal.kind === 'gathered' && goal.resource) return t('quests.goal.gathered_resource', { amount: params.amount, resource: t(`resources.${goal.resource}`) });
  if (goal.kind === 'camps_defeated' && (goal.minLevel ?? 1) > 1) return t('quests.goal.camps_defeated_level', { count: goal.count, level: goal.minLevel });
  return t(`quests.goal.${goal.kind}`, { ...params, name });
}

/** "2 × Percepatan 5 m, 1 Penyintas" */
export function useRewardText(): (reward: QuestReward) => string {
  const { t } = useTranslation();
  const itemList = useItemList();
  return (reward) => [itemList(reward.items), reward.survivors ? t('quests.rewardSurvivors', { count: reward.survivors }) : ''].filter(Boolean).join(', ');
}

/** Progress "1 / 2" (count goals) or "lv3 / lv4" (levels). */
export function progressText(t: TFunction, quest: QuestView, goal: QuestGoal, num: Intl.NumberFormat): string {
  if (goal.kind === 'alliance' || goal.kind === 'zone_tier') return quest.status === 'active' ? t('quests.notYet') : t('quests.met');
  return t('quests.progress', { value: num.format(Math.floor(quest.value)), target: num.format(quest.target) });
}

/** Claim + Go buttons for a quest or a chapter reward (errors shown under, e.g. Pondok penuh). */
export function QuestButtons({ kind, id, claimable, goal, onGo }: { kind: 'quest' | 'chapter' | 'daily' | 'achievement'; id: string; claimable: boolean; goal?: QuestGoal; onGo?: (target: GoTarget) => void }) {
  const { t } = useTranslation();
  const { city } = useCity();
  const { claim } = useQuests();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const target = goal && city ? goTarget(goal, city.buildings) : null;
  return (
    <>
      <div className="quest-buttons">
        {!claimable && target && onGo && (
          <button type="button" className="button button-small" onClick={() => onGo(target)}>
            {t('quests.go')}
          </button>
        )}
        {claimable && (
          <button
            type="button"
            className="button button-small button-primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError(undefined);
              claim(kind, id)
                .catch((e: unknown) => setError(e instanceof ApiError ? e.messageKey : 'errors.internal'))
                .finally(() => setBusy(false));
            }}
          >
            {busy ? t('common.loading') : t('quests.claim')}
          </button>
        )}
      </div>
      <FormError messageKey={error} />
    </>
  );
}

export const questDef = questById;
export const chapterDef = chapterById;
