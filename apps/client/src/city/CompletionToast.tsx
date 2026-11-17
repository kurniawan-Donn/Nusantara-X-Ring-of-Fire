import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CompletedItem } from '@nusantarax/shared';
import { plotName } from './plots';
import type { CompletedNotice } from './CityContext';

const TOAST_MS = 4000;

/** Short notice when the server reports finished queue items. */
export function CompletionToast({ notice }: { notice: CompletedNotice | null }) {
  const { t } = useTranslation();
  const [hiddenId, setHiddenId] = useState<number | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setHiddenId(notice.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!notice || hiddenId === notice.id) return null;

  const message = (item: CompletedItem): string => {
    const text = baseMessage(item);
    // Phase 11B-2: finished early with a speedup or for free.
    return 'via' in item && item.via ? `${text} ${t(`city.completedVia.${item.via}`)}` : text;
  };
  const baseMessage = (item: CompletedItem): string => {
    switch (item.kind) {
      case 'building':
        return t('city.completed', { name: plotName(t, item.plotId), level: item.level });
      case 'training':
        return t('military.trainingCompleted', { count: item.count, name: t(`units.${item.unitType}.name`), tier: item.tier });
      case 'healing':
        return t('military.healingCompleted', { count: item.items.reduce((sum, s) => sum + s.count, 0) });
      case 'defended':
        return t(`march.defended.${item.where}.${item.won ? 'won' : 'lost'}`, { attacker: item.attacker });
      case 'survivors':
        return t(item.count > 0 ? `survivors.toast.${item.source}` : 'survivors.toast.full', { count: item.count, rejected: item.rejected });
      case 'march':
        return t(`march.event.${item.event}`, { x: item.target.x, y: item.target.y, kind: t(`march.kind.${item.marchKind}`) });
    }
  };

  return (
    <div className="toast" role="status">
      {notice.items.map((item, index) => (
        <div key={index}>{message(item)}</div>
      ))}
    </div>
  );
}
