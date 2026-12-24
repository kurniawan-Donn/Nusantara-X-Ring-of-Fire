import { useTranslation } from 'react-i18next';
import { hudAssets } from '../assets/manifest';
import { useCity } from '../city/CityContext';
import { predictResources, useServerNow } from '../city/hooks';
import { cityRecommendations } from '../city/recommendView';
import { useQuests } from './QuestContext';
import { goalText, progressText, QuestButtons } from './QuestParts';
import { optionalEntry, trackerEntry, type GoTarget } from './questView';

/**
 * HUD quest tracker (Phase 11E-1): one line — a reward ready to claim, else the running quest that
 * fits the upgrade suggestions best (decision K7) — with progress, "Pergi" and "Klaim". v1.1.1: always
 * a required quest, with one optional quest on a smaller line below.
 */
export function QuestTracker({ onGo }: { onGo: (target: GoTarget) => void }) {
  const { t, i18n } = useTranslation();
  const { city, clockOffsetMs } = useCity();
  const { view, setOpen } = useQuests();
  const serverNow = useServerNow(clockOffsetMs, 2000);
  if (!city || !view) return null;
  const amounts = predictResources(city, serverNow);
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const entry = trackerEntry(view, cityRecommendations(city, amounts), city.queues.some((q) => q.buildingKey === 'hq'), city.productionPerHour);
  if (!entry) return null;
  const optional = optionalEntry(view, entry, city.buildings);
  return (
    <div className="quest-tracker" data-testid="quest-tracker">
      <button type="button" className="link-button quest-tracker-title" onClick={() => setOpen(true)}>
        <img className="hud-icon" src={hudAssets.icons.quest.url} alt="" width={18} height={18} />
        {entry.kind === 'claim_chapter' ? t('quests.chapterDone', { title: t(`quests.chapter.${entry.chapterId}.title`) }) : goalText(t, entry.def.goal, i18n.resolvedLanguage)}
      </button>
      {entry.kind === 'quest' && <span className="hud-muted small">{progressText(t, entry.quest, entry.def.goal, num)}</span>}
      {entry.kind === 'claim_chapter' ? (
        <QuestButtons kind="chapter" id={entry.chapterId} claimable />
      ) : (
        <QuestButtons kind="quest" id={entry.quest.id} claimable={entry.kind === 'claim_quest'} goal={entry.def.goal} onGo={onGo} />
      )}
      {optional && (
        <div className="quest-tracker-optional small" data-testid="quest-tracker-optional">
          <span>
            {t('quests.optionalLine', { goal: goalText(t, optional.def.goal, i18n.resolvedLanguage) })} <span className="hud-muted">{progressText(t, optional.quest, optional.def.goal, num)}</span>
          </span>
          <QuestButtons kind="quest" id={optional.quest.id} claimable={false} goal={optional.def.goal} onGo={onGo} />
        </div>
      )}
    </div>
  );
}
