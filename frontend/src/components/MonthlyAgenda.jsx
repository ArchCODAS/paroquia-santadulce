import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../lib/api';
import { dateTimeInput, parishTimeZone } from '../lib/format';
import { communityPath, directions, eventKinds, placeAddress } from '../lib/communities';
import { bahiaDateKey } from '../lib/liturgical-date';
import LiturgyEventLink from './LiturgyEventLink';
import AgendaCalendar from './AgendaCalendar';
import Icon from './ui/Icon';
import './agenda-refinement.css';

const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekdayFormatter = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: parishTimeZone });
const titleCase = (value) => value.charAt(0).toUpperCase() + value.slice(1);
const currentMonth = () => dateTimeInput(Date.now()).slice(0, 7);
function monthFromLocation() {
  const value = new URLSearchParams(window.location.search).get('month');
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '') ? value : currentMonth();
}
const routeFilters = () => {
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('community');
  const kind = params.get('kind');
  return { community: slug?.length <= 100 && /^[a-z\d]+(?:-[a-z\d]+)*$/.test(slug) ? slug : '', kind: Object.hasOwn(eventKinds, kind) ? kind : '' };
};
const routeView = () => new URLSearchParams(window.location.search).get('view') === 'calendar' ? 'calendar' : 'list';
const routeDay = () => {
  const day = new URLSearchParams(window.location.search).get('day');
  return /^\d{4}-\d{2}-\d{2}$/.test(day || '') && Number.isFinite(Date.parse(`${day}T00:00:00Z`))
    && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day ? day : '';
};

function EventPlace({ location }) {
  if (!location) return <span>Local em confirmação</span>;
  const route = directions(location);
  const address = placeAddress(location);
  return <div className="agenda-event-place">
    {location.slug ? <a href={communityPath(location.slug)}>{location.name}</a> : <strong>{location.name}</strong>}
    {address && <span>{address}</span>}
    {route && <a href={route} target="_blank" rel="noopener noreferrer">Como chegar</a>}
  </div>;
}

export default function MonthlyAgenda({ compact = false, onOpenAgenda, onBack }) {
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('loading');
  const [month, setMonth] = useState(() => compact ? currentMonth() : monthFromLocation());
  const [filters, setFilters] = useState(() => compact ? { community: '', kind: '' } : routeFilters());
  const [communities, setCommunities] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [view, setView] = useState(() => compact ? 'list' : routeView());
  const [selectedDay, setSelectedDay] = useState(() => compact ? '' : routeDay());

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ month, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) });
    apiRequest(`/agenda?${query}`, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) {
        if (!Array.isArray(data) || data.some((event) => !event || typeof event.startsAt !== 'string' || typeof event.title !== 'string')) {
          setStatus('error');
          return;
        }
        setEvents(data);
        setNow(Date.now());
        setStatus('ready');
      }
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('error');
    });
    return () => controller.abort();
  }, [month, filters, retryCount]);

  useEffect(() => {
    if (compact) return undefined;
    const controller = new AbortController();
    apiRequest('/communities', { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setCommunities(Array.isArray(data) ? { data } : { error: true });
      })
      .catch(() => { if (!controller.signal.aborted) setCommunities({ error: true }); });
    return () => controller.abort();
  }, [compact, retryCount]);

  useEffect(() => {
    if (compact) return undefined;
    const restoreMonth = () => {
      const previousMonth = monthFromLocation();
      const previousFilters = routeFilters();
      setView(routeView());
      setSelectedDay(routeDay());
      if (previousMonth !== month || previousFilters.community !== filters.community || previousFilters.kind !== filters.kind) {
        setStatus('loading');
        setMonth(previousMonth);
        setFilters(previousFilters);
      }
    };
    window.addEventListener('popstate', restoreMonth);
    return () => window.removeEventListener('popstate', restoreMonth);
  }, [compact, month, filters]);

  const orderedEvents = useMemo(() => events
    .map((event) => ({ ...event, startTime: Date.parse(event.startsAt) }))
    .filter((event) => Number.isFinite(event.startTime))
    .sort((first, second) => first.startTime - second.startTime), [events]);
  const nextEvent = status === 'ready' ? orderedEvents.find((event) => event.startTime > now) : undefined;
  const nextStartTime = nextEvent?.startTime;

  useEffect(() => {
    if (compact || status !== 'ready' || !/^#evento-[a-z\d-]+$/i.test(window.location.hash)) return;
    const target = document.getElementById(window.location.hash.slice(1));
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  }, [compact, status, orderedEvents]);

  useEffect(() => {
    if (nextStartTime === undefined) return undefined;
    const updateTime = () => setNow(Date.now());
    const delay = Math.min(2_147_483_647, Math.max(0, nextStartTime - Date.now() + 1));
    const timer = window.setTimeout(updateTime, delay);
    document.addEventListener('visibilitychange', updateTime);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', updateTime);
    };
  }, [nextStartTime, now]);

  const upcomingOnly = compact && Boolean(nextEvent);
  const days = useMemo(() => {
    const groups = new Map();
    for (const event of orderedEvents) {
      if (upcomingOnly && event.startTime <= now) continue;
      const date = new Date(event.startTime);
      const dateTime = dateTimeInput(date);
      const day = dateTime.slice(0, 10);
      if (!groups.has(day)) groups.set(day, { date, events: [] });
      groups.get(day).events.push({ ...event, time: dateTime.slice(11) });
    }
    return [...groups.entries()];
  }, [orderedEvents, upcomingOnly, now]);
  const shownDays = compact ? (upcomingOnly ? days.slice(0, 3) : days.slice(-3)) : days;
  const ScheduleHeading = compact ? 'h3' : 'h2';
  const monthDate = new Date(`${month}-01T00:00:00Z`);
  const monthTitle = titleCase(monthFormatter.format(monthDate));
  const calendarDay = selectedDay.startsWith(month + '-') ? selectedDay
    : (bahiaDateKey(now).startsWith(month + '-') ? bahiaDateKey(now) : days[0]?.[0] || month + '-01');
  const calendarDays = days.filter(([day]) => day === calendarDay);
  const updateQuery = (nextMonth, nextFilters) => {
    const params = new URLSearchParams({ month: nextMonth, ...Object.fromEntries(Object.entries(nextFilters).filter(([, value]) => value)) });
    if (view === 'calendar') params.set('view', 'calendar');
    window.history.pushState(null, '', `?${params}`);
    setSelectedDay('');
    setStatus('loading');
    setMonth(nextMonth);
    setFilters(nextFilters);
  };
  const changeMonth = (offset) => {
    monthDate.setUTCMonth(monthDate.getUTCMonth() + offset);
    const nextMonth = monthDate.toISOString().slice(0, 7);
    updateQuery(nextMonth, filters);
  };
  const retry = () => { setStatus('loading'); setRetryCount((current) => current + 1); };
  const changeView = (nextView) => {
    const params = new URLSearchParams(window.location.search);
    if (nextView === 'calendar') params.set('view', 'calendar');
    else { params.delete('view'); params.delete('day'); }
    window.history.pushState(null, '', `?${params}`);
    setView(nextView);
  };
  const selectDay = (day) => {
    const params = new URLSearchParams(window.location.search);
    params.set('view', 'calendar');
    params.set('day', day);
    window.history.pushState(null, '', `?${params}`);
    setSelectedDay(day);
  };

  return <section id="agenda-mensal" aria-labelledby="agenda-title" className={`public-agenda${compact ? ' public-agenda--preview' : ''}`}>
    <div className="shell public-agenda__layout">
      <div className="public-agenda__heading">
        {compact ? <>
          <p className="public-page-label"><Icon name="calendar" size={16} />{monthTitle}</p>
          <h2 id="agenda-title">Missas e encontros</h2>
          <button type="button" className="button button--ghost" onClick={onOpenAgenda}>Ver programação mensal <Icon name="arrowRight" size={17} /></button>
        </> : <>
          <button type="button" className="public-arrow-link public-back-link" onClick={onBack}><Icon name="arrowRight" size={17} />Voltar ao início</button>
          <h1 id="agenda-title">Agenda de {monthFormatter.format(monthDate)}</h1>
          <p className="public-page-label"><Icon name="calendar" size={16} />Horários da paróquia (Brasília)</p>
        </>}
      </div>
      <div className="public-agenda__schedule">
        {!compact && <div className="public-agenda__controls" aria-label="Escolher mês">
          <button type="button" className="button button--ghost" onClick={() => changeMonth(-1)}><Icon name="arrowRight" size={17} />Mês anterior</button>
          <button type="button" className="button button--ghost" onClick={() => changeMonth(1)}>Próximo mês <Icon name="arrowRight" size={17} /></button>
        </div>}
        {!compact && <div className="agenda-public-filters" aria-label="Filtros da programação" role="group">
          <label className="field"><span id="public-agenda-community">Comunidade</span><select aria-labelledby="public-agenda-community" value={filters.community} onChange={(event) => updateQuery(month, { ...filters, community: event.target.value })}>
            <option value="">Todas as comunidades</option>
            {filters.community && !communities?.data?.some(({ slug }) => slug === filters.community) && <option value={filters.community}>Comunidade selecionada</option>}
            {communities?.data?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select></label>
          <label className="field"><span id="public-agenda-kind">Tipo de evento</span><select aria-labelledby="public-agenda-kind" value={filters.kind} onChange={(event) => updateQuery(month, { ...filters, kind: event.target.value })}>
            <option value="">Todos os tipos</option>{Object.entries(eventKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {communities?.error && <p role="status">Lista de comunidades indisponível. <button type="button" className="inline-link" onClick={retry}>Tentar novamente</button></p>}
        </div>}
        {!compact && <div className="agenda-view-toggle" role="group" aria-label="Visualização da agenda">
          <button type="button" aria-pressed={view === 'list'} onClick={() => changeView('list')}>Lista</button>
          <button type="button" aria-pressed={view === 'calendar'} onClick={() => changeView('calendar')}>Calendário</button>
        </div>}
        {status === 'loading' && <div className="public-agenda__status public-agenda__loading" role="status">
          <p>Consultando a programação do mês…</p>
          <div className="public-agenda__skeleton" aria-hidden="true">
            <div><span /><span /><span /></div>
            <div><span /><span /><span /></div>
          </div>
        </div>}
        {status === 'error' && <div className="public-agenda__status">
          <p role="alert">Não foi possível carregar a agenda agora.</p>
          <button type="button" className="button button--ghost" onClick={retry}>Tentar novamente</button>
        </div>}
        {status === 'ready' && !compact && view === 'calendar' && <>
          <AgendaCalendar month={month} days={days} selected={calendarDay} onSelect={selectDay} today={bahiaDateKey(now)} />
          <h2 className="agenda-calendar__selection-title">Programação de {calendarDay.split('-').reverse().join('/')}</h2>
        </>}
        {status === 'ready' && !(view === 'calendar' && !compact) && !shownDays.length && <div className="public-agenda__status">
          <ScheduleHeading className="public-agenda__status-title">Nenhum encontro publicado</ScheduleHeading>
          <p>{compact ? 'Confira outros meses na programação mensal.' : filters.community || filters.kind ? 'Altere os filtros ou consulte outro mês.' : 'Use os botões acima para consultar outro mês.'}</p>
        </div>}
        {status === 'ready' && !compact && view === 'calendar' && !calendarDays.length && <p className="public-agenda__status">Nenhum evento publicado para este dia.</p>}
        {status === 'ready' && (view === 'calendar' && !compact ? calendarDays : shownDays).length > 0 && <>
          {compact && !nextEvent && <p className="public-agenda__note">Últimas datas publicadas neste mês</p>}
          <div className="public-agenda__list">
            {(view === 'calendar' && !compact ? calendarDays : shownDays).map(([day, { date, events: eventsForDay }]) => <article className="public-agenda__day" key={day}>
              <time dateTime={day} className="public-agenda__date"><strong>{day.slice(-2)}</strong><span>{titleCase(weekdayFormatter.format(date))}</span></time>
              <div className="public-agenda__events">
                {eventsForDay.map((event) => {
                  const isNext = event.id === nextEvent?.id;
                  return <div className={`agenda-event public-agenda__event${isNext ? ' public-agenda__event--next' : ''}`} key={event.id}
                    id={compact ? undefined : `evento-${event.id}`} tabIndex={compact ? undefined : -1}>
                    <time dateTime={event.startsAt}>{event.time}</time>
                    <div>
                      <div className="public-agenda__event-heading">
                        <ScheduleHeading>{event.title}</ScheduleHeading>
                        {isNext && <span className="public-agenda__next-label">Próximo evento</span>}
                      </div>
                      <dl><div><dt>Celebrante</dt><dd>{event.celebrant || 'A confirmar'}</dd></div><div><dt>Local</dt><dd className="public-agenda__place-detail"><EventPlace location={event.location} /></dd></div>{event.kind && event.kind !== 'OTHER' && <div><dt>Tipo</dt><dd>{eventKinds[event.kind]}</dd></div>}{event.notes && <div><dt>Observações</dt><dd>{event.notes}</dd></div>}</dl>
                      {!compact && event.kind === 'MASS' && <LiturgyEventLink date={bahiaDateKey(event.startTime)} />}
                    </div>
                  </div>;
                })}
              </div>
            </article>)}
          </div>
        </>}
      </div>
    </div>
  </section>;
}
