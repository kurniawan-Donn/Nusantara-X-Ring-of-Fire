import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  levelOf,
  ALLIANCE,
  allianceMessageSchema,
  allianceMessagesResponseSchema,
  allianceSearchResponseSchema,
  checkCreateAlliance,
  FACTIONS,
  FORTRESS,
  isFortressZone,
  joinAllianceResponseSchema,
  myAllianceResponseSchema,
  type AllianceMessage,
  type AllianceSearchResponse,
  type MyAllianceResponse,
} from '@nusantarax/shared';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useCity } from '../city/CityContext';
import { useAction } from '../city/panelParts';
import { socket } from '../net/socket';
import { FormError } from '../ui/FormError';
import { ScreenClose } from '../ui/ScreenClose';

type Mine = NonNullable<MyAllianceResponse['alliance']>;

/** Alliance tab: found / search / join when in none; members, requests, chat and settings otherwise. */
export function AllianceScreen({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { refresh } = useCity();
  const [data, setData] = useState<MyAllianceResponse | null>(null);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    try {
      setData(await api('GET', '/api/alliance', myAllianceResponseSchema));
    } catch (err) {
      setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const onChanged = () => {
      void load();
      void refresh();
    };
    socket.on('alliance:changed', onChanged);
    // Reconnected after a lost connection: reload what may have changed meanwhile.
    const onReconnect = () => void load();
    socket.on('connect', onReconnect);
    return () => {
      clearTimeout(first);
      socket.off('alliance:changed', onChanged);
      socket.off('connect', onReconnect);
    };
  }, [load, refresh]);

  const reload = async () => {
    await Promise.all([load(), refresh()]);
  };

  return (
    <div className="screen screen-overlay reports-screen">
      <ScreenClose onClose={onClose} />
      {data === null && error ? (
        <div className="alliance-loading">
          <FormError messageKey={error} />
          <button type="button" className="button button-small" onClick={() => void load()}>
            {t('common.retry')}
          </button>
        </div>
      ) : data === null ? (
        <p className="hud-muted alliance-loading">{t('common.loading')}</p>
      ) : data.alliance ? (
        <MyAlliance alliance={data.alliance} onChanged={reload} />
      ) : (
        <NoAlliance data={data} onChanged={reload} />
      )}
      {data !== null && <FormError messageKey={error} />}
    </div>
  );
}

// ---------- Not in an alliance ----------

function NoAlliance({ data, onChanged }: { data: MyAllianceResponse; onChanged: () => Promise<void> }) {
  const { t, i18n } = useTranslation();
  const { city } = useCity();
  const create = useAction();
  const join = useAction();
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [query, setQuery] = useState('');
  /** The query the results belong to (an empty one lists every alliance). */
  const [searched, setSearched] = useState('');
  const [results, setResults] = useState<AllianceSearchResponse['alliances'] | null>(null);
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);

  const search = useCallback(async (q: string) => {
    const response = await api('GET', `/api/alliances?q=${encodeURIComponent(q)}`, allianceSearchResponseSchema);
    setResults(response.alliances);
    setSearched(q.trim());
  }, []);
  useEffect(() => {
    const first = setTimeout(() => void search('').catch(() => undefined), 0);
    return () => clearTimeout(first);
  }, [search]);

  const check = city
    ? checkCreateAlliance({ hqLevel: levelOf(city.buildings, 'hq'), resources: city.resources, isMember: false, nameTaken: false, tagTaken: false })
    : null;

  return (
    <div className="reports-layout">
      <section className="panel">
        <header className="panel-header">
          <h2>{t('alliance.create.title')}</h2>
        </header>
        <p className="hud-muted small">
          {t('alliance.create.requirements', { level: ALLIANCE.create.hqLevel, cost: fmt.format(ALLIANCE.create.cost.obsidian) })}
        </p>
        <form
          className="alliance-form"
          onSubmit={(e) => {
            e.preventDefault();
            void create.run(async () => {
              await api('POST', '/api/alliances', null, { name, tag });
              await onChanged();
            });
          }}
        >
          <label>
            {t('alliance.create.name')}
            <input className="text-input" value={name} maxLength={ALLIANCE.name.max} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            {t('alliance.create.tag')}
            <input className="text-input" value={tag} maxLength={ALLIANCE.tag.max} onChange={(e) => setTag(e.target.value.toUpperCase())} />
          </label>
          {check && !check.ok && <p className="blocked-reason">{t(`allianceBlocked.${check.reason}`, { level: ALLIANCE.create.hqLevel })}</p>}
          <button type="submit" className="button button-primary" disabled={create.busy || !check?.ok}>
            {t('alliance.create.submit')}
          </button>
          <FormError messageKey={create.error} />
        </form>
      </section>

      <section className="panel">
        <header className="panel-header">
          <h2>{t('alliance.search.title')}</h2>
        </header>
        <form
          className="dev-row"
          onSubmit={(e) => {
            e.preventDefault();
            void search(query);
          }}
        >
          <input className="text-input" value={query} placeholder={t('alliance.search.placeholder')} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" className="button button-small">
            {t('alliance.search.submit')}
          </button>
        </form>
        {results === null ? (
          <p className="hud-muted">{t('common.loading')}</p>
        ) : results.length === 0 ? (
          <p className="hud-muted">{t(searched === '' ? 'alliance.search.none' : 'alliance.search.empty')}</p>
        ) : (
          <ul className="alliance-list">
            {results.map((a) => (
              <li key={a.id}>
                <span>
                  <strong>[{a.tag}]</strong> {a.name}
                  <span className="hud-muted">
                    {' '}
                    · {t('alliance.members', { count: a.memberCount, max: ALLIANCE.maxMembers })} · {t(`alliance.joinMode.${a.joinMode}`)}
                  </span>
                </span>
                {a.requested ? (
                  <button
                    type="button"
                    className="button button-small"
                    disabled={join.busy}
                    onClick={() =>
                      void join.run(async () => {
                        await api('DELETE', `/api/alliances/${encodeURIComponent(a.id)}/request`, null);
                        await Promise.all([onChanged(), search(query)]);
                      })
                    }
                  >
                    {t('alliance.search.cancelRequest')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button button-small button-primary"
                    disabled={join.busy}
                    onClick={() =>
                      void join.run(async () => {
                        await api('POST', `/api/alliances/${encodeURIComponent(a.id)}/join`, joinAllianceResponseSchema);
                        await Promise.all([onChanged(), search(query)]);
                      })
                    }
                  >
                    {t(a.joinMode === 'open' ? 'alliance.search.join' : 'alliance.search.request')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {data.myRequests.length > 0 && (
          <p className="hud-muted small">{t('alliance.search.pending', { list: data.myRequests.map((r) => `[${r.tag}]`).join(', ') })}</p>
        )}
        <FormError messageKey={join.error} />
      </section>
    </div>
  );
}

// ---------- In an alliance ----------

function MyAlliance({ alliance, onChanged }: { alliance: Mine; onChanged: () => Promise<void> }) {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const action = useAction();
  const [confirm, setConfirm] = useState<'leave' | 'disband' | null>(null);
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const leader = alliance.myRole === 'leader';
  const act = (fn: () => Promise<unknown>) =>
    void action.run(async () => {
      await fn();
      await onChanged();
    });

  return (
    <div className="alliance-layout">
      <section className="panel">
        <header className="panel-header">
          <div>
            <h2>
              [{alliance.tag}] {alliance.name}
            </h2>
            <p className="hud-muted">
              {t('alliance.members', { count: alliance.memberCount, max: ALLIANCE.maxMembers })} · {t(`alliance.joinMode.${alliance.joinMode}`)} ·{' '}
              {t(`alliance.role.${alliance.myRole}`)}
            </p>
          </div>
        </header>

        <table className="alliance-members">
          <thead>
            <tr>
              <th>{t('alliance.table.name')}</th>
              <th>{t('alliance.table.role')}</th>
              <th>{t('alliance.table.power')}</th>
              <th>{t('alliance.table.zone')}</th>
              {leader && <th />}
            </tr>
          </thead>
          <tbody>
            {alliance.members.map((m) => (
              <tr key={m.playerId}>
                <td>
                  {m.username} {m.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}{' '}
                  {m.faction && <span className="faction-dot" style={{ background: FACTIONS[m.faction].color }} title={t(`factions.${m.faction}.name`)} />}
                </td>
                <td>{t(`alliance.role.${m.role}`)}</td>
                <td>{fmt.format(m.power)}</td>
                <td>{m.zone ? t(`zones.${m.zone}`) : '—'}</td>
                {leader && (
                  <td className="button-row">
                    {m.role !== 'leader' && (
                      <>
                        <button type="button" className="button button-small" disabled={action.busy} onClick={() => act(() => api('POST', '/api/alliance/transfer', null, { playerId: m.playerId }))}>
                          {t('alliance.makeLeader')}
                        </button>
                        <button
                          type="button"
                          className="button button-small"
                          disabled={action.busy}
                          onClick={() => act(() => api('POST', `/api/alliance/members/${encodeURIComponent(m.playerId)}/kick`, null))}
                        >
                          {t('alliance.kick')}
                        </button>
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {leader && (
          <section className="panel-section">
            <h3>{t('alliance.requests.title')}</h3>
            {alliance.requests.length === 0 ? (
              <p className="hud-muted">{t('alliance.requests.none')}</p>
            ) : (
              <ul className="alliance-list">
                {alliance.requests.map((r) => (
                  <li key={r.id}>
                    <span>
                      {r.username} {r.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}
                      <span className="hud-muted"> · {t('alliance.table.power')} {fmt.format(r.power)}</span>
                    </span>
                    <span className="button-row">
                      <button type="button" className="button button-small button-primary" disabled={action.busy} onClick={() => act(() => api('POST', `/api/alliance/requests/${encodeURIComponent(r.id)}/accept`, null))}>
                        {t('alliance.requests.accept')}
                      </button>
                      <button type="button" className="button button-small" disabled={action.busy} onClick={() => act(() => api('POST', `/api/alliance/requests/${encodeURIComponent(r.id)}/reject`, null))}>
                        {t('alliance.requests.reject')}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="panel-section">
          <h3>{t('alliance.territory.title')}</h3>
          {alliance.territories.length === 0 ? (
            <p className="hud-muted">{t('alliance.territory.none')}</p>
          ) : (
            <>
              <ul className="alliance-list">
                {alliance.territories.map((tr) => (
                  <li key={tr.fortressId}>
                    <span>
                      <strong>{t('world.fortress', { zone: t(`zones.${tr.zone}`) })}</strong>
                      <span className="hud-muted"> · {t('alliance.territory.garrison', { units: fmt.format(tr.garrisonUnits), capacity: fmt.format(FORTRESS.garrisonCapacity) })}</span>
                    </span>
                    <span className="bonus-tag">{isFortressZone(tr.zone) ? t(`territory.bonus.${tr.zone}`) : ''}</span>
                  </li>
                ))}
              </ul>
              <p className="small">
                {t('alliance.territory.active')}{' '}
                {[
                  ...Object.entries(alliance.bonuses.gather).map(([zone, m]) => t('alliance.territory.gatherIn', { pct: Math.round(((m ?? 1) - 1) * 100), zone: t(`zones.${zone}`) })),
                  ...(alliance.bonuses.production > 1 ? [t('alliance.territory.production', { pct: Math.round((alliance.bonuses.production - 1) * 100) })] : []),
                  ...(alliance.bonuses.marchSpeed > 1 ? [t('alliance.territory.marchSpeed', { pct: Math.round((alliance.bonuses.marchSpeed - 1) * 100) })] : []),
                ].join(' · ')}
              </p>
            </>
          )}
        </section>

        <section className="panel-section">
          <h3>{t('alliance.settings.title')}</h3>
          <div className="button-row">
            {leader && (
              <button
                type="button"
                className="button button-small"
                disabled={action.busy}
                onClick={() => act(() => api('PATCH', '/api/alliance', null, { joinMode: alliance.joinMode === 'open' ? 'approval' : 'open' }))}
              >
                {t(alliance.joinMode === 'open' ? 'alliance.settings.makeApproval' : 'alliance.settings.makeOpen')}
              </button>
            )}
            <button type="button" className="button button-small" disabled={action.busy} onClick={() => setConfirm('leave')}>
              {t('alliance.settings.leave')}
            </button>
            {leader && (
              <button type="button" className="button button-small button-danger" disabled={action.busy} onClick={() => setConfirm('disband')}>
                {t('alliance.settings.disband')}
              </button>
            )}
          </div>
          {confirm && (
            <div className="confirm-box">
              <p>{t(`alliance.confirm.${confirm}`, { name: alliance.name })}</p>
              <div className="button-row">
                <button
                  type="button"
                  className="button button-small button-danger"
                  disabled={action.busy}
                  onClick={() => {
                    const which = confirm;
                    setConfirm(null);
                    act(() => api('POST', `/api/alliance/${which}`, null));
                  }}
                >
                  {t('common.confirm')}
                </button>
                <button type="button" className="button button-small" onClick={() => setConfirm(null)}>
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
          <FormError messageKey={action.error} />
        </section>
      </section>

      <Chat myPlayerId={auth.state.status === 'authenticated' ? auth.state.me.player.id : null} />
    </div>
  );
}

// ---------- Chat ----------

function Chat({ myPlayerId }: { myPlayerId: string | null }) {
  const { t, i18n } = useTranslation();
  const [messages, setMessages] = useState<AllianceMessage[]>([]);
  const [text, setText] = useState('');
  const { busy, error, run } = useAction();
  const listRef = useRef<HTMLOListElement>(null);
  const timeFmt = new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: 'short' });

  useEffect(() => {
    let active = true;
    api('GET', '/api/alliance/messages', allianceMessagesResponseSchema).then(
      (r) => active && setMessages(r.messages),
      () => undefined,
    );
    const onMessage = (payload: AllianceMessage) => {
      const parsed = allianceMessageSchema.safeParse(payload);
      if (parsed.success) setMessages((list) => (list.some((m) => m.id === parsed.data.id) ? list : [...list, parsed.data].slice(-ALLIANCE.chat.history)));
    };
    socket.on('alliance:message', onMessage);
    return () => {
      active = false;
      socket.off('alliance:message', onMessage);
    };
  }, []);

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: 'end' });
  }, [messages]);

  return (
    <section className="panel alliance-chat">
      <header className="panel-header">
        <h2>{t('alliance.chat.title')}</h2>
      </header>
      <ol className="chat-list" ref={listRef}>
        {messages.length === 0 && <li className="hud-muted">{t('alliance.chat.empty')}</li>}
        {messages.map((m) => (
          <li key={m.id} className={m.playerId === myPlayerId ? 'chat-mine' : undefined}>
            <span className="hud-muted small">{timeFmt.format(new Date(m.createdAt))}</span> <strong>{m.username}</strong>
            {m.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}: {m.text}
          </li>
        ))}
      </ol>
      <form
        className="dev-row"
        onSubmit={(e) => {
          e.preventDefault();
          const value = text.trim();
          if (!value) return;
          void run(async () => {
            const sent = await api('POST', '/api/alliance/messages', allianceMessageSchema, { text: value });
            setMessages((list) => (list.some((m) => m.id === sent.id) ? list : [...list, sent]));
            setText('');
          });
        }}
      >
        <input
          className="text-input chat-input"
          value={text}
          maxLength={ALLIANCE.chat.maxLength}
          placeholder={t('alliance.chat.placeholder')}
          onChange={(e) => setText(e.target.value)}
          aria-label={t('alliance.chat.placeholder')}
        />
        <button type="submit" className="button button-small button-primary" disabled={busy || text.trim().length === 0}>
          {t('alliance.chat.send')}
        </button>
      </form>
      <p className="hud-muted small">
        {text.length}/{ALLIANCE.chat.maxLength}
      </p>
      <FormError messageKey={error} />
    </section>
  );
}
