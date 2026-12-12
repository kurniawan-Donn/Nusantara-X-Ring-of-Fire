import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { CHAPTER_IDS, devQuestSourcesSchema, questsResponseSchema } from '@nusantarax/shared';
import { api } from '../api/client';
import { useQuests } from '../quests/QuestContext';

type Sources = z.infer<typeof devQuestSourcesSchema>;
const envelope = z.object({ quests: questsResponseSchema });

/** Panel Dev (Phase 11E-1): complete or reset quests, open a chapter, see the stored rows behind a quest. */
export function DevQuestTools({ busy, run, onDone }: { busy: boolean; run: (fn: () => Promise<unknown>) => Promise<boolean>; onDone: () => void }) {
  const { t } = useTranslation();
  const { view, reload } = useQuests();
  const active = view?.quests.filter((q) => q.status === 'active') ?? [];
  const [questId, setQuestId] = useState('');
  const [chapterId, setChapterId] = useState(CHAPTER_IDS[0]!);
  const [sources, setSources] = useState<Sources | null>(null);
  const picked = questId || active[0]?.id || '';
  const call = (url: string, body?: unknown) =>
    void run(async () => {
      await api('POST', url, envelope, body);
      await reload();
      onDone();
    });

  return (
    <section className="panel-section">
      <h3>{t('dev.quests.title')}</h3>
      <div className="dev-row">
        <select value={picked} onChange={(e) => setQuestId(e.target.value)} aria-label={t('dev.quests.quest')}>
          {active.map((q) => (
            <option key={q.id} value={q.id}>
              {q.id}
            </option>
          ))}
        </select>
        <button type="button" className="button button-small" disabled={busy || !picked} onClick={() => call('/api/dev/quests/complete', { questId: picked })}>
          {t('dev.quests.complete')}
        </button>
        <button type="button" className="button button-small" disabled={busy || !picked} onClick={() => void run(async () => setSources(await api('GET', `/api/dev/quests/${picked}/sources`, devQuestSourcesSchema)))}>
          {t('dev.quests.sources')}
        </button>
      </div>
      <div className="dev-row">
        <select value={chapterId} onChange={(e) => setChapterId(e.target.value)} aria-label={t('dev.quests.chapter')}>
          {CHAPTER_IDS.map((id) => (
            <option key={id} value={id}>
              {t(`quests.chapter.${id}.title`)}
            </option>
          ))}
        </select>
        <button type="button" className="button button-small" disabled={busy} onClick={() => call('/api/dev/quests/open-chapter', { chapterId })}>
          {t('dev.quests.openChapter')}
        </button>
        <button type="button" className="button button-small" disabled={busy} onClick={() => call('/api/dev/quests/reset')}>
          {t('dev.quests.reset')}
        </button>
      </div>
      <div className="dev-row">
        <button type="button" className="button button-small" disabled={busy} onClick={() => call('/api/dev/daily/reset')}>
          {t('dev.quests.dailyReset')}
        </button>
        <button type="button" className="button button-small" disabled={busy} onClick={() => call('/api/dev/game-day/advance', { days: 1 })}>
          {t('dev.quests.nextDay')}
        </button>
      </div>
      {sources && (
        <div>
          <p className="hud-muted small">{t('dev.quests.sourcesHead', { id: sources.questId, value: Math.floor(sources.value), target: sources.target, since: sources.since })}</p>
          <ul className="dev-ledger">
            {sources.rows.length === 0 && <li className="hud-muted">{t('dev.quests.noRows')}</li>}
            {sources.rows.slice(0, 30).map((r) => (
              <li key={`${r.kind}-${r.at}`}>{t('dev.quests.row', { at: r.at, source: r.kind, detail: r.detail })}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
