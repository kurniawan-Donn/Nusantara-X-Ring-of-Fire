import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CHAPTERS, questById } from '@nusantarax/shared';
import { Drawer } from '../ui/Drawer';
import { useQuests } from './QuestContext';
import { goalText, progressText, QuestButtons, useRewardText } from './QuestParts';
import { currentChapter, type GoTarget } from './questView';

/**
 * Quest panel (Phase 11E-1): chapters with their lore, quests (required/optional, progress, Go,
 * Claim) and the chapter reward. Daily missions (11E-2) and Achievements (11E-3) get their tabs later.
 */
export function QuestDrawer({ onGo }: { onGo: (target: GoTarget) => void }) {
  const { t, i18n } = useTranslation();
  const { view, setOpen } = useQuests();
  const rewardText = useRewardText();
  const [picked, setPicked] = useState<string | null>(null);
  if (!view) return null;
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const chapterId = picked ?? currentChapter(view);
  const def = CHAPTERS.find((c) => c.id === chapterId) ?? CHAPTERS[0]!;
  const chapter = view.chapters.find((c) => c.id === def.id);
  const quests = view.quests.filter((q) => q.chapterId === def.id);

  return (
    <Drawer title={t('quests.title')} onClose={() => setOpen(false)} className="quest-drawer">
      <div className="quest-chapters" role="tablist" aria-label={t('quests.chapters')}>
        {view.chapters.map((c, i) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === def.id}
            className={`tab quest-chapter-tab quest-chapter-${c.status}`}
            disabled={c.status === 'locked'}
            onClick={() => setPicked(c.id)}
            title={t(`quests.chapter.${c.id}.title`)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <section className="panel-section">
        <h3>{t('quests.chapterHeading', { n: CHAPTERS.indexOf(def) + 1, title: t(`quests.chapter.${def.id}.title`) })}</h3>
        <p className="quest-lore">{t(`quests.chapter.${def.id}.lore`)}</p>
        <ul className="quest-list">
          {quests.map((q) => {
            const quest = questById(q.id);
            if (!quest) return null;
            return (
              <li key={q.id} className={`quest-item quest-${q.status}`}>
                <div className="quest-line">
                  <span className="quest-name">{goalText(t, quest.goal)}</span>
                  {!quest.required && <span className="badge quest-optional">{t('quests.optional')}</span>}
                </div>
                <div className="quest-line hud-muted small">
                  <span>{q.status === 'claimed' ? t('quests.claimed') : q.status === 'migrated' ? t('quests.migrated') : progressText(t, q, quest.goal, num)}</span>
                  <span>{t('quests.reward', { reward: rewardText(quest.reward) })}</span>
                </div>
                {(q.status === 'active' || q.status === 'done') && <QuestButtons kind="quest" id={q.id} claimable={q.status === 'done'} goal={quest.goal} onGo={onGo} />}
              </li>
            );
          })}
        </ul>
        <div className="quest-chapter-reward">
          <strong>{t('quests.chapterReward')}</strong> <span>{rewardText(def.reward)}</span>
          <p className="hud-muted small">
            {chapter?.status === 'claimed' ? t('quests.claimed') : chapter?.status === 'migrated' ? t('quests.migrated') : chapter?.status === 'complete' ? t('quests.chapterReady') : t('quests.chapterRule')}
          </p>
          {chapter?.status === 'complete' && <QuestButtons kind="chapter" id={def.id} claimable />}
        </div>
      </section>
    </Drawer>
  );
}
