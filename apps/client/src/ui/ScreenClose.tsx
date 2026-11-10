import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** "Back to the game" button for full-screen overlays (Reports, Alliance); Escape does the same. */
export function ScreenClose({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Do not steal Escape from text fields (e.g. clearing the chat input).
      const target = event.target as HTMLElement | null;
      if (event.key === 'Escape' && !(target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <button type="button" className="button button-small screen-close" onClick={onClose} title={t('common.closeHint')}>
      × {t('common.backToGame')}
    </button>
  );
}
