import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DAILY, type DailyView, type QuestGoal } from '@nusantarax/shared';
import { useCity } from '../city/CityContext';
import { formatClock } from '../city/hooks';
import { goalText, QuestButtons, useRewardText } from './QuestParts';
import type { GoTarget } from './questView';

/**
 * "Harian" tab (Phase 11E-2): today's 7 missions (shared + raider + gatherer, with points), the
 * point milestones and the real-time countdown to the reset (00.00 WIB on the game clock).
 * Milestones reached but not claimed are granted automatically after the reset.
 */
export function DailyPanel({ daily, onGo }: { daily: DailyView; onGo: (target: GoTarget) => void }) {
  const { t, i18n } = useTranslation();
  const { clockOffsetMs } = useCity();
  const rewardText = useRewardText();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const max = DAILY.milestones[DAILY.milestones.length - 1] ?? 100;
  const resetMs = new Date(daily.resetsAt).getTime() - (now + clockOffsetMs);

  return (
    <section className="panel-section daily-panel">
      <div className="daily-head">
        <strong>{t('quests.daily.points', { points: num.format(daily.points) })}</strong>
        <span className="hud-muted small">{t('quests.daily.resetIn', { time: formatClock(resetMs) })}</span>
      </div>
      <div className="daily-bar" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(daily.points, max)}>
        <div className="daily-bar-fill" style={{ width: `${Math.min(100, (daily.points / max) * 100)}%` }} />
      </div>
      <ul className="daily-milestones">
        {daily.milestones.map((m, i) => (
          <li key={m.points} className={`daily-milestone${m.claimed ? ' daily-claimed' : m.reached ? ' daily-ready' : ''}`}>
            <div className="quest-line">
              <span className="quest-name">{t('quests.daily.milestone', { points: m.points })}</span>
              <span className="hud-muted small">{rewardText({ items: [...(DAILY.milestoneRewards[i] ?? [])] })}</span>
            </div>
            {m.claimed ? <span className="hud-muted small">{t('quests.claimed')}</span> : m.reached && <QuestButtons kind="daily" id={String(i)} claimable />}
          </li>
        ))}
      </ul>
      <p className="hud-muted small">{t('quests.daily.autoGrant')}</p>
      <ul className="quest-list">
        {daily.missions.map((mission) => {
          const goal = mission.goal as QuestGoal;
          return (
            <li key={mission.id} className={`quest-item ${mission.done ? 'quest-done' : 'quest-active'}`}>
              <div className="quest-line">
                <span className="quest-name">{goalText(t, goal, i18n.resolvedLanguage)}</span>
                <span className={`badge daily-style daily-style-${mission.style}`}>{t(`quests.daily.style.${mission.style}`)}</span>
              </div>
              <div className="quest-line hud-muted small">
                <span>{mission.done ? t('quests.met') : t('quests.progress', { value: num.format(Math.floor(mission.value)), target: num.format(mission.target) })}</span>
                <span>{t('quests.daily.missionPoints', { points: mission.points })}</span>
              </div>
              {!mission.done && <QuestButtons kind="quest" id={mission.id} claimable={false} goal={goal} onGo={onGo} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
