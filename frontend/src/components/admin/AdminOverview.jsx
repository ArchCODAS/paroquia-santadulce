import { useEffect, useState } from 'react';
import { apiRequest, authHeaders } from '../../lib/api';
import { localDateTime, money } from '../../lib/format';
import { auditLabel } from './adminLabels';
import Icon from '../ui/Icon';

const initial = { revision: null, data: null, error: '' };
const integer = new Intl.NumberFormat('pt-BR');
const moneyCount = (count) => `${integer.format(count)} ${count === 1 ? 'pagamento confirmado' : 'pagamentos confirmados'}`;

function Metric({ title, value, loading, note, onNavigate, action }) {
  return <div className="admin-metric admin-overview-metric">
    <dt>{title}</dt>
    <dd>{loading ? <span className="admin-skeleton" aria-label="Carregando" /> : value ?? '—'}</dd>
    {(note || action) && <dd className="admin-overview-metric__note">
      {note || <button type="button" className="admin-link-button" onClick={onNavigate}>{action}<Icon name="arrowRight" size={15} /></button>}
    </dd>}
  </div>;
}

export default function AdminOverview({ token, administrator, events, eventError, eventsLoading, revision, onNavigate }) {
  const [summary, setSummary] = useState(initial);
  const [activity, setActivity] = useState(initial);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const controller = new AbortController();
    const stats = { headers: authHeaders(token), signal: controller.signal };
    const load = (path, setResult) => {
      apiRequest(path, stats)
        .then((data) => {
          if (!controller.signal.aborted) setResult({ revision, data, error: '' });
        })
        .catch((error) => {
          if (!controller.signal.aborted) setResult({ revision, data: null, error: error.message });
        });
    };
    load('/admin/dashboard', setSummary);
    if (administrator) load('/admin/audit-logs?limit=5', setActivity);
    return () => controller.abort();
  }, [token, administrator, revision]);

  const summaryLoading = summary.revision !== revision;
  const activityLoading = activity.revision !== revision;
  const financial = !summaryLoading && summary.data;
  const upcoming = events.filter(({ startsAt, published }) => published && Date.parse(startsAt) > now);
  const nextStart = upcoming[0] && Date.parse(upcoming[0].startsAt);
  const drafts = events.filter(({ published, cancelled }) => !published && !cancelled).length;

  useEffect(() => {
    if (!nextStart) return undefined;
    const updateTime = () => setNow(Date.now());
    const timer = window.setTimeout(updateTime, Math.min(2_147_483_647, Math.max(0, nextStart - Date.now() + 1)));
    document.addEventListener('visibilitychange', updateTime);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', updateTime);
    };
  }, [nextStart, now]);

  return <>
    {!summaryLoading && summary.error && <p className="alert alert--error" role="alert">Resumo das contribuições indisponível. {summary.error}</p>}
    <dl className="admin-metrics admin-metrics--overview" aria-label="Indicadores da secretaria" aria-busy={summaryLoading || eventsLoading}>
      <Metric title="Aguardando conciliação" value={financial ? integer.format(financial.pendingDonations) : null} loading={summaryLoading} action="Ver contribuições" onNavigate={() => onNavigate('donations')} />
      <Metric title="Rascunhos na agenda" value={eventError ? null : integer.format(drafts)} loading={eventsLoading} note="Eventos fora da agenda pública" />
      <Metric title="Valor confirmado" value={financial ? money(financial.totalReceived) : null} loading={summaryLoading} note={financial && moneyCount(financial.approvedDonations)} />
    </dl>
    <div className={`admin-overview-grid${administrator ? '' : ' admin-overview-grid--single'}`}>
      <section className="admin-panel" aria-labelledby="admin-upcoming-title">
        <div className="admin-panel__head"><h2 id="admin-upcoming-title">Próximos eventos</h2><button type="button" className="admin-link-button" onClick={() => onNavigate('agenda')}>Abrir agenda <Icon name="arrowRight" size={16} /></button></div>
        {eventsLoading ? <p className="admin-panel__message" role="status">Carregando programação…</p> : eventError ? <p className="admin-panel__message" role="alert">Não foi possível carregar a programação. {eventError}</p> : upcoming.length ? <ul className="admin-overview-list">
          {upcoming.slice(0, 5).map((event) => <li key={event.id}><div><strong>{event.title}</strong><small>{event.celebrant}</small></div><time dateTime={event.startsAt}>{localDateTime(event.startsAt)}</time></li>)}
        </ul> : <p className="admin-panel__message">Nenhum evento publicado para os próximos dias.</p>}
      </section>

      {administrator && <section className="admin-panel" aria-labelledby="admin-activity-title">
        <div className="admin-panel__head"><h2 id="admin-activity-title">Atividade recente</h2><button type="button" className="admin-link-button" onClick={() => onNavigate('tools')}>Ver auditoria <Icon name="arrowRight" size={16} /></button></div>
        {activityLoading ? <p className="admin-panel__message" role="status">Carregando atividade…</p> : activity.error ? <p className="admin-panel__message" role="alert">Não foi possível carregar a atividade. {activity.error}</p> : activity.data?.length ? <ul className="admin-overview-list">
          {activity.data.map((log) => <li key={log.id}><div><strong>{auditLabel(log.action)}</strong><small>{log.actor?.nome || 'Sem responsável registrado'}</small></div><time dateTime={log.createdAt}>{localDateTime(log.createdAt)}</time></li>)}
        </ul> : <p className="admin-panel__message">Nenhum registro de auditoria disponível.</p>}
      </section>}
    </div>
  </>;
}
