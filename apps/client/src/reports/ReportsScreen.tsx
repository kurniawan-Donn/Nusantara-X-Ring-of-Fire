import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FACTIONS,
  RESOURCE_KEYS,
  reportsResponseSchema,
  type BattleParticipant,
  type Report,
  type ResourceAmounts,
  type ResourceKey,
  type SurvivorGain,
  type UnitStack,
} from '@nusantarax/shared';
import { api, ApiError } from '../api/client';
import { useCity } from '../city/CityContext';
import { FormError } from '../ui/FormError';
import { useItemList } from '../inventory/InventoryDrawer';
import { ScreenClose } from '../ui/ScreenClose';

/** Gather and scout reports (newest first). Opening one marks it read. */
export function ReportsScreen({ onShowOnMap, onClose }: { onShowOnMap: (tile: { x: number; y: number }) => void; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { refresh } = useCity();
  const [reports, setReports] = useState<Report[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const dateFmt = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'short', timeStyle: 'medium' });

  const load = useCallback(async () => {
    try {
      const response = await api('GET', '/api/reports', reportsResponseSchema);
      setReports(response.reports);
    } catch (err) {
      setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
    }
  }, []);

  useEffect(() => {
    let active = true;
    api('GET', '/api/reports', reportsResponseSchema).then(
      (response) => {
        if (active) setReports(response.reports);
      },
      (err: unknown) => {
        if (active) setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
      },
    );
    return () => {
      active = false;
    };
  }, []);

  async function open(report: Report) {
    setOpenId(report.id);
    if (report.read) return;
    try {
      await api('POST', `/api/reports/${encodeURIComponent(report.id)}/read`, null);
      setReports((list) => list?.map((r) => (r.id === report.id ? { ...r, read: true } : r)) ?? list);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
    }
  }

  const opened = reports?.find((r) => r.id === openId) ?? null;

  return (
    <div className="screen screen-overlay reports-screen">
      <ScreenClose onClose={onClose} />
      <div className="reports-layout">
        <section className="panel reports-list">
          <header className="panel-header">
            <h2>{t('reports.title')}</h2>
            <button type="button" className="button button-small" onClick={() => void load()}>
              {t('reports.refresh')}
            </button>
          </header>
          {reports === null && error ? (
            <button type="button" className="button button-small" onClick={() => { setError(undefined); void load(); }}>
              {t('common.retry')}
            </button>
          ) : reports === null ? (
            <p className="hud-muted">{t('common.loading')}</p>
          ) : reports.length === 0 ? (
            <p className="hud-muted">{t('reports.empty')}</p>
          ) : (
            <ul>
              {reports.map((report) => (
                <li key={report.id}>
                  <button
                    type="button"
                    className={`report-item${report.read ? '' : ' report-unread'}${report.id === openId ? ' report-open' : ''}`}
                    onClick={() => void open(report)}
                  >
                    <strong>
                      {t(`reports.kind.${report.data.kind}`)}
                      {report.data.kind === 'battle' && (
                        <> · {t(report.data.winner === report.data.role ? 'reports.battle.won' : 'reports.battle.lost')}</>
                      )}
                    </strong>
                    {'target' in report.data && (
                      <span>
                        {t('world.coords', report.data.target)} · {t(`zones.${report.data.zone}`)}
                      </span>
                    )}
                    <span className="hud-muted small">{dateFmt.format(new Date(report.createdAt))}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <FormError messageKey={error} />
        </section>

        <section className="panel report-detail">
          {!opened ? (
            <p className="hud-muted">{t('reports.pick')}</p>
          ) : (
            <>
              <header className="panel-header">
                <div>
                  <h2>{t(`reports.kind.${opened.data.kind}`)}</h2>
                  <p className="hud-muted">
                    {'target' in opened.data && (
                      <>
                        {t('world.coords', opened.data.target)} · {t(`zones.${opened.data.zone}`)} ·{' '}
                      </>
                    )}
                    {dateFmt.format(new Date(opened.createdAt))}
                  </p>
                </div>
                {'target' in opened.data && (
                  <button type="button" className="button button-small" onClick={() => 'target' in opened.data && onShowOnMap(opened.data.target)}>
                    {t('reports.showOnMap')}
                  </button>
                )}
              </header>
              <ReportBody report={opened} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function ReportBody({ report }: { report: Report }) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);
  const data = report.data;
  const itemList = useItemList();
  const stacks = (list: readonly UnitStack[], prefix = '') =>
    list.length === 0 ? t('reports.battle.none') : list.map((s) => `${prefix}${fmt.format(s.count)} ${t(`units.${s.unitType}.name`)} T${s.tier}`).join(', ');

  if (data.kind === 'battle') return <BattleBody data={data} />;
  if (data.kind === 'attack_cancelled') {
    return (
      <dl className="info-list">
        <dt />
        <dd>{t(`reports.cancelled.${data.reason}`)}</dd>
        <dt>{t('reports.troops')}</dt>
        <dd>{stacks(data.troops)}</dd>
      </dl>
    );
  }
  if (data.kind === 'city_compensation') {
    const amounts = (a: Record<ResourceKey, number>) =>
      RESOURCE_KEYS.filter((r) => a[r] > 0)
        .map((r) => `${fmt.format(Math.round(a[r]))} ${t(`resources.${r}`)}`)
        .join(', ');
    return (
      <dl className="info-list">
        <dt />
        <dd>{t('reports.compensation.text', { hours: data.hours })}</dd>
        <dt>{t('reports.compensation.shortfall')}</dt>
        <dd>{amounts(data.shortfallPerHour)}</dd>
        <dt>{t('reports.compensation.paid')}</dt>
        <dd>{amounts(data.compensation)}</dd>
      </dl>
    );
  }
  if (data.kind === 'hospital_full') {
    return (
      <dl className="info-list">
        <dt />
        <dd>{t('reports.hospitalFull.text')}</dd>
        <dt>{t('reports.battle.dead')}</dt>
        <dd>{stacks(data.died)}</dd>
      </dl>
    );
  }

  if (data.kind === 'gather') {
    return (
      <dl className="info-list">
        <dt>{t('reports.gather.point')}</dt>
        <dd>{t('world.resourcePoint', { resource: t(`resources.${data.resource}`), level: data.level })}</dd>
        <dt>{t('reports.gather.delivered')}</dt>
        <dd>
          {fmt.format(data.amount)} {t(`resources.${data.resource}`)}
        </dd>
        <dt>{t('reports.troops')}</dt>
        <dd>{data.troops.map((s) => `${fmt.format(s.count)} ${t(`units.${s.unitType}.name`)} T${s.tier}`).join(', ')}</dd>
        {data.recalled && (
          <>
            <dt />
            <dd className="hud-muted">{t('reports.gather.recalled')}</dd>
          </>
        )}
        {data.pointGone && (
          <>
            <dt />
            <dd className="hud-muted">{t('reports.gather.pointGone')}</dd>
          </>
        )}
        {data.pointExpired && (
          <>
            <dt />
            <dd className="hud-muted">{t('reports.gather.pointExpired')}</dd>
          </>
        )}
        {data.items.length > 0 && (
          <>
            <dt>{t('reports.items')}</dt>
            <dd>{itemList(data.items)}</dd>
          </>
        )}
        <SurvivorLine gain={data.survivors} source="gather" />
      </dl>
    );
  }

  if (data.kind === 'item_grant') {
    return (
      <dl className="info-list">
        <dt />
        <dd>{t(`reports.itemGrant.${data.source}`)}</dd>
        <dt>{t('reports.items')}</dt>
        <dd>{itemList(data.items)}</dd>
      </dl>
    );
  }

  if (data.kind === 'eruption_loss') {
    return (
      <dl className="info-list">
        <dt />
        <dd>{t(data.garrison ? 'reports.eruption.garrison' : 'reports.eruption.march', { kind: t(`march.kind.${data.marchKind}`) })}</dd>
        <dt>{t('reports.eruption.lost')}</dt>
        <dd>{stacks(data.lost)}</dd>
        {data.noBed.length > 0 && (
          <>
            <dt>{t('reports.battle.noBed')}</dt>
            <dd>{stacks(data.noBed)}</dd>
          </>
        )}
      </dl>
    );
  }

  const foundNothing = !data.city && !data.resourceNode && !data.fortress && !data.camp;
  return (
    <>
      {foundNothing ? <p>{t('reports.scout.nothing')}</p> : <p className="hud-muted small">{t('reports.scout.estimates')}</p>}
      <dl className="info-list">
        <dt>{t('reports.scout.area')}</dt>
        <dd>
          {t('reports.scout.areaAround', { x: data.target.x, y: data.target.y, zone: t(`zones.${data.zone}`) })}
          {data.revealed !== undefined && ` · ${data.revealed > 0 ? t('reports.scout.revealed', { value: fmt.format(data.revealed) }) : t('reports.scout.revealedNone')}`}
        </dd>
        <dt>{t('world.terrain')}</dt>
        <dd>{t(`terrain.${data.terrain}`)}</dd>
      </dl>
      {data.city && (
        <section className="panel-section">
          <h3>
            {data.city.username} {data.city.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}{' '}
            <span className="badge" style={{ background: FACTIONS[data.city.faction].color }}>
              {t(`factions.${data.city.faction}.name`)}
            </span>
          </h3>
          <dl className="info-list">
            <dt>{t('reports.troops')}</dt>
            <dd>
              {data.city.troops.length === 0
                ? t('reports.scout.noTroops')
                : data.city.troops.map((s) => `~${fmt.format(s.count)} ${t(`units.${s.unitType}.name`)} T${s.tier}`).join(', ')}
            </dd>
            {RESOURCE_KEYS.map((key) => (
              <div key={key} className="info-pair">
                <dt>{t(`resources.${key}`)}</dt>
                <dd>~{fmt.format(data.city!.resources[key])}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {data.resourceNode && (
        <section className="panel-section">
          <h3>{t('world.resourcePoint', { resource: t(`resources.${data.resourceNode.resource}`), level: data.resourceNode.level })}</h3>
          <p>~{t('world.remaining', { amount: fmt.format(data.resourceNode.amount), max: '?' })}</p>
        </section>
      )}
      {data.camp && (
        <section className="panel-section">
          <h3>
            <span className="badge badge-npc">{t('labels.npc')}</span> {t('reports.scout.camp', { level: data.camp.level })}
          </h3>
          <dl className="info-list">
            <dt>{t('reports.scout.garrison')}</dt>
            <dd>{stacks(data.camp.garrison, '~')}</dd>
          </dl>
        </section>
      )}
      {data.fortress && (
        <section className="panel-section">
          <h3>{t('world.fortress', { zone: t(`zones.${data.fortress.zone}`) })}</h3>
          <p>
            <span className="badge badge-npc">{t('labels.npc')}</span>{' '}
            {data.fortress.garrison.length === 0
              ? t('reports.scout.garrisonUnknown')
              : `${t('reports.scout.garrison')}: ${stacks(data.fortress.garrison, '~')}`}
          </p>
        </section>
      )}
    </>
  );
}

type BattleData = Extract<Report['data'], { kind: 'battle' }>;
type BattleArmy = BattleData['attackerArmy'];

/** Battle report: result, both sides, per-round casualties, wounded/dead, plunder or camp reward. */
function BattleBody({ data }: { data: BattleData }) {
  const { t, i18n } = useTranslation();
  const itemList = useItemList();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);
  const won = data.winner === data.role;
  const stacks = (list: readonly UnitStack[]) =>
    list.length === 0 ? t('reports.battle.none') : list.map((s) => `${fmt.format(s.count)} ${t(`units.${s.unitType}.name`)} T${s.tier}`).join(', ');
  const amounts = (a: ResourceAmounts) => {
    const parts = RESOURCE_KEYS.filter((k) => a[k] > 0).map((k) => `${fmt.format(a[k])} ${t(`resources.${k}`)}`);
    return parts.length === 0 ? t('reports.battle.none') : parts.join(', ');
  };
  const name = (p: BattleParticipant) =>
    p.isNpc ? (
      <>
        <span className="badge badge-npc">{t('labels.npc')}</span> {t(data.targetKind === 'fortress' ? 'reports.battle.fortressGarrison' : 'reports.battle.ashWalker')}
      </>
    ) : (
      <>
        {p.username} {p.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}{' '}
        {p.faction && (
          <span className="badge" style={{ background: FACTIONS[p.faction].color }}>
            {t(`factions.${p.faction}.name`)}
          </span>
        )}
      </>
    );
  const army = (label: string, who: BattleParticipant, a: BattleArmy) => (
    <section className="panel-section">
      <h3>
        {label}: {name(who)}
      </h3>
      <dl className="info-list">
        <dt>{t('reports.battle.start')}</dt>
        <dd>{stacks(a.start)}</dd>
        <dt>{t('reports.battle.wounded')}</dt>
        <dd>{stacks(a.wounded)}</dd>
        <dt>{t('reports.battle.dead')}</dt>
        <dd>{stacks(a.dead)}</dd>
        {a.noBed.length > 0 && (
          <>
            <dt>{t('reports.battle.noBed')}</dt>
            <dd>{stacks(a.noBed)}</dd>
          </>
        )}
        <dt>{t('reports.battle.remaining')}</dt>
        <dd>{stacks(a.remaining)}</dd>
      </dl>
    </section>
  );

  return (
    <>
      <p className={`battle-result ${won ? 'battle-won' : 'battle-lost'}`}>
        <strong>{t(won ? 'reports.battle.won' : 'reports.battle.lost')}</strong> ·{' '}
        {t(data.role === 'attacker' ? 'reports.battle.youAttacked' : 'reports.battle.youDefended')} ·{' '}
        {data.targetKind === 'camp' ? t('reports.battle.target.camp', { level: data.campLevel ?? 1 }) : t(`reports.battle.target.${data.targetKind}`)}
      </p>
      {army(t('reports.battle.attacker'), data.attacker, data.attackerArmy)}
      {data.fortress && (
        <p className={`battle-result ${data.fortress.captured ? 'battle-won' : ''}`}>
          {t('world.fortress', { zone: t(`zones.${data.fortress.zone}`) })} ·{' '}
          {data.fortress.previousOwner ? `[${data.fortress.previousOwner.tag}] ${data.fortress.previousOwner.name}` : t('labels.npc')} ·{' '}
          <strong>{t(data.fortress.captured ? 'reports.battle.captured' : 'reports.battle.notCaptured')}</strong>
        </p>
      )}
      {army(t('reports.battle.defender'), data.defender, data.defenderArmy)}
      {data.owners.length > 0 && (
        <section className="panel-section">
          <h3>{t('reports.battle.owners')}</h3>
          <table className="battle-rounds">
            <thead>
              <tr>
                <th>{t('alliance.table.name')}</th>
                <th>{t('reports.battle.start')}</th>
                <th>{t('reports.battle.wounded')}</th>
                <th>{t('reports.battle.dead')}</th>
                <th>{t('reports.battle.remaining')}</th>
              </tr>
            </thead>
            <tbody>
              {data.owners.map((o, i) => (
                <tr key={i}>
                  <th>{name(o)}</th>
                  <td>{stacks(o.army.start)}</td>
                  <td>
                    {stacks(o.army.wounded)}
                    {o.army.noBed.length > 0 && <span className="hud-muted"> ({t('reports.battle.noBed')}: {stacks(o.army.noBed)})</span>}
                  </td>
                  <td>{stacks(o.army.dead)}</td>
                  <td>{stacks(o.army.remaining)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className="panel-section">
        <h3>{t('reports.battle.rounds')}</h3>
        {data.rounds.length === 0 ? (
          <p className="hud-muted">{t('reports.battle.noRounds')}</p>
        ) : (
          <table className="battle-rounds">
            <thead>
              <tr>
                <th />
                <th>{t('reports.battle.attacker')}</th>
                <th>{t('reports.battle.defender')}</th>
              </tr>
            </thead>
            <tbody>
              {data.rounds.map((round, index) => (
                <tr key={index}>
                  <th>{t('reports.battle.round', { n: index + 1 })}</th>
                  <td>{stacks(round.attackerLosses)}</td>
                  <td>{stacks(round.defenderLosses)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <dl className="info-list">
        <dt>{t('reports.battle.loot')}</dt>
        <dd>{amounts(data.loot)}</dd>
        {data.reward && (
          <>
            <dt>{t('reports.battle.reward')}</dt>
            <dd>{amounts(data.reward)}</dd>
          </>
        )}
        {data.items.length > 0 && (
          <>
            <dt>{t('reports.items')}</dt>
            <dd>{itemList(data.items)}</dd>
          </>
        )}
        <SurvivorLine gain={data.survivors} source="camp" />
      </dl>
    </>
  );
}

/** Survivors rescued (camp) or found (gathering) in a report, and those the full Lodge refused (Phase 11C-2). */
function SurvivorLine({ gain, source }: { gain: SurvivorGain | null | undefined; source: 'camp' | 'gather' }) {
  const { t } = useTranslation();
  if (!gain || (gain.count === 0 && gain.rejected === 0)) return null;
  return (
    <>
      <dt>{t('reports.survivors.title')}</dt>
      <dd>
        {gain.count > 0 && t(`reports.survivors.${source}`, { count: gain.count })}
        {gain.rejected > 0 && <span className="hud-warning"> {t('reports.survivors.rejected', { count: gain.rejected })}</span>}
      </dd>
    </>
  );
}
