import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CompletedNotice } from './CityContext';

const TOAST_MS = 4000;

/** Short notice when the server reports a finished upgrade. */
export function CompletionToast({ notice }: { notice: CompletedNotice | null }) {
  const { t } = useTranslation();
  const [hiddenId, setHiddenId] = useState<number | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setHiddenId(notice.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!notice || hiddenId === notice.id) return null;
  return (
    <div className="toast" role="status">
      {t('city.completed', { name: t(`buildings.${notice.buildingKey}.name`), level: notice.level })}
    </div>
  );
}
