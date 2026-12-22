import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { loadStatus } from './loadStatus';

/** Covers the canvas until every image is there; with a retry button when a file could not be loaded. */
export function LoadingScreen() {
  const { t } = useTranslation();
  const { state, progress } = useSyncExternalStore(loadStatus.subscribe, loadStatus.get);
  if (state === 'ready') return null;
  const percent = Math.round(progress * 100);
  return (
    <div className="game-loading" role="status">
      <h1>{t('app.title')}</h1>
      {state === 'failed' ? (
        <>
          <p>{t('game.load.failed')}</p>
          <button type="button" className="button button-primary" onClick={() => loadStatus.retry()}>
            {t('game.load.retry')}
          </button>
        </>
      ) : (
        <>
          <div className="game-loading-bar">
            <div style={{ width: `${percent}%` }} />
          </div>
          <p>{t('game.load.progress', { percent })}</p>
        </>
      )}
    </div>
  );
}
