import { useTranslation } from 'react-i18next';
import { achievementById, type AchievementView } from '@nusantarax/shared';
import { QuestButtons, useRewardText } from './QuestParts';

/**
 * "Pencapaian" tab (Phase 11E-3): lifetime counters with tiers (bronze → …), progress to the next
 * tier and a Claim button per reached tier (claimed in order).
 */
export function AchievementPanel({ achievements }: { achievements: readonly AchievementView[] }) {
  const { t, i18n } = useTranslation();
  const rewardText = useRewardText();
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  return (
    <section className="panel-section">
      <ul className="quest-list">
        {achievements.map((a) => {
          const def = achievementById(a.id);
          if (!def) return null;
          const claimedCount = a.tiers.filter((x) => x.claimed).length;
          const next = a.tiers.findIndex((x) => !x.claimed);
          const tier = next >= 0 ? a.tiers[next]! : null;
          return (
            <li key={a.id} className={`quest-item ${tier?.reached ? 'quest-done' : 'quest-active'}`}>
              <div className="quest-line">
                <span className="quest-name">{t(`quests.achv.${a.id}.title`)}</span>
                <span className="badge">{t('quests.achvTier', { n: claimedCount, max: a.tiers.length })}</span>
              </div>
              {tier ? (
                <>
                  <div className="quest-line hud-muted small">
                    <span>{t(`quests.achv.${a.id}.goal`, { target: num.format(tier.target) })}</span>
                    <span>{t('quests.progress', { value: num.format(Math.min(Math.floor(a.value), tier.target)), target: num.format(tier.target) })}</span>
                  </div>
                  <div className="quest-line hud-muted small">
                    <span>{t('quests.reward', { reward: rewardText({ items: [...def.tiers[next]!.reward] }) })}</span>
                  </div>
                  {tier.reached && <QuestButtons kind="achievement" id={`${a.id}:${next}`} claimable />}
                </>
              ) : (
                <div className="hud-muted small">{t('quests.achvDone')}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
