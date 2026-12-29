import { useEffect, useMemo, useRef, useState } from 'react';
import { dateTimeInput, localDateTime } from '../../lib/format';
import { communityStatuses, communityTypes, eventKinds } from '../../lib/communities';
import Icon from '../ui/Icon';
import { AdminDraftDialog, AdminPagination } from './AdminListControls';
import AdminTable from './AdminTable';
import './admin-agenda.css';

const normalized = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const dateKey = (value) => value.toISOString().slice(0, 10);
const dateFromKey = (value) => new Date(`${value}T12:00:00Z`);
const parishToday = () => dateTimeInput(Date.now()).slice(0, 10);
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekdays = [['Dom', 'domingo'], ['Seg', 'segunda-feira'], ['Ter', 'terça-feira'], ['Qua', 'quarta-feira'], ['Qui', 'quinta-feira'], ['Sex', 'sexta-feira'], ['Sáb', 'sábado']];
const dayMoves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const clearFilters = { query: '', visibility: '', month: '', from: '', to: '', location: '' };
const pageSize = 20;
const eventCount = (count) => `${count} ${count === 1 ? 'evento' : 'eventos'}`;
const locationName = (event) => event.community?.name || event.externalName || 'Local pendente';
const locationKey = (event) => event.communityId || (event.externalName ? 'external' : 'pending');

function changeMonth(day, offset) {
  const date = dateFromKey(day);
  const dayNumber = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + offset, 1);
  const last = new Date(date);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(last.getUTCDate(), dayNumber));
  return dateKey(date);
}

export function AgendaEditor({ editor, communityResource, optionsLoading, onRetryOptions, setEditor, onSave, onCancel, saving }) {
  const event = editor.data;
  const [initial] = useState(() => editor.data);
  const [date, time = ''] = event.startsAt.split('T');
  const dirty = Object.keys(initial).some((key) => key === 'startsAt'
    ? initial.startsAt.replace(/T$/, '') !== event.startsAt.replace(/T$/, '')
    : initial[key] !== event[key]);
  const update = (name, value) => setEditor((current) => ({ ...current, data: { ...current.data, [name]: value } }));
  const change = ({ target: { name, value, checked, type } }) => update(name, type === 'checkbox' ? checked : value);
  const selectLocation = ({ target: { value } }) => setEditor((current) => ({ ...current, data: { ...current.data, locationChoice: value, communityId: value === 'external' ? '' : value } }));
  const retainedCommunity = editor.community && !communityResource.items.some(({ id }) => id === editor.community.id) ? editor.community : null;
  const allowUnknown = Boolean(event.id && !initial.locationChoice);

  return <AdminDraftDialog title={event.id ? 'Editar evento' : 'Novo evento'} dirty={dirty} onCancel={onCancel} busy={saving} className="admin-editor admin-agenda-editor">
    {(requestClose) => <form onSubmit={onSave} className="stack-form">
      {editor.error && <p className="alert alert--error" role="alert">{editor.error}</p>}
      <label className="field"><span>Missa ou evento</span><input name="title" required minLength="3" maxLength="191" value={event.title} onChange={change} disabled={saving} /></label>
      <label className="field"><span>Tipo de evento</span><select name="kind" value={event.kind} onChange={change} disabled={saving}>
        {Object.entries(eventKinds).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select></label>
      <div className="admin-agenda-editor__schedule">
        <label className="field"><span>Data</span><input type="date" name="eventDate" aria-describedby="event-timezone" required value={date} onChange={(input) => update('startsAt', `${input.target.value}T${time}`)} disabled={saving} /></label>
        <label className="field"><span>Horário</span><input type="time" name="eventTime" aria-describedby="event-timezone" required value={time} onChange={(input) => update('startsAt', `${date}T${input.target.value}`)} disabled={saving} /></label>
        <p className="admin-field-help" id="event-timezone">Horário de Brasília</p>
      </div>
      <label className="field"><span>Celebrante</span><input name="celebrant" required minLength="3" maxLength="191" value={event.celebrant} onChange={change} disabled={saving} /></label>
      <label className="field"><span>Comunidade / Local de realização</span><select name="locationChoice" required={!allowUnknown} value={event.locationChoice} onChange={selectLocation} disabled={saving}>
        <option value="" disabled={!allowUnknown}>{allowUnknown ? 'Local pendente (evento anterior)' : 'Selecione o local'}</option>
        {communityResource.items.map((item) => <option value={item.id} key={item.id}>{item.name}{item.type === 'MATRIX' ? ` — ${communityTypes.MATRIX}` : ''}{!item.published ? ' (privada)' : ''}</option>)}
        {retainedCommunity && <option value={retainedCommunity.id}>{retainedCommunity.name} ({communityStatuses[retainedCommunity.status]})</option>}
        <option value="external">Outro local</option>
      </select></label>
      {optionsLoading && <p className="admin-field-help" role="status">Carregando comunidades…</p>}
      {!optionsLoading && communityResource.error && <div><p className="alert alert--error" role="alert">{communityResource.error}</p><button type="button" className="button button--ghost" onClick={onRetryOptions}>Recarregar comunidades</button></div>}
      {event.locationChoice === 'external' && <>
        <label className="field"><span>Nome do local externo</span><input name="externalName" required minLength={3} maxLength={191} value={event.externalName} onChange={change} disabled={saving} /></label>
        <label className="field"><span>Endereço do local externo</span><input name="externalAddress" required maxLength={500} value={event.externalAddress} onChange={change} disabled={saving} /></label>
      </>}
      <label className="field"><span>Observações</span><textarea name="notes" maxLength="4000" rows="4" value={event.notes} onChange={change} disabled={saving} /></label>
      <fieldset className="admin-agenda-editor__intentions"><legend>Intenções de Missa</legend>
        <label className="checkbox-field"><input type="checkbox" name="acceptsIntentions" checked={event.acceptsIntentions} onChange={change} disabled={saving || event.cancelled} /><span>Aceitar solicitações de intenções para esta celebração</span></label>
        {event.acceptsIntentions && <div className="admin-agenda-editor__schedule"><label className="field"><span>Prazo máximo</span><input type="datetime-local" name="intentionsDeadline" value={event.intentionsDeadline} onChange={change} disabled={saving} /><small className="admin-field-help">Opcional; deixe vazio para aceitar até o início.</small></label><label className="field"><span>Limite de intenções</span><input type="number" name="intentionLimit" min="1" max="1000" value={event.intentionLimit} onChange={change} disabled={saving} placeholder="Sem limite" /></label></div>}
        {event.acceptsIntentions && <label className="checkbox-field"><input type="checkbox" name="intentionsAutoConfirm" checked={event.intentionsAutoConfirm} onChange={change} disabled={saving} /><span>Confirmar automaticamente novas solicitações</span></label>}
      </fieldset>
      <div className="admin-agenda-editor__visibility">
        <label className="checkbox-field"><input type="checkbox" name="published" checked={event.published} onChange={change} disabled={saving || event.cancelled} aria-describedby="event-visibility" /><span>Publicado na agenda pública</span></label>
        <p className="admin-field-help" id="event-visibility">{event.cancelled ? 'Restaure o evento pelo menu de ações para publicá-lo.' : event.published ? 'O evento aparecerá no site após salvar.' : 'O rascunho ficará disponível na secretaria.'}</p>
      </div>
      <div className="dialog-actions">
        <button className="button button--ghost" type="button" onClick={requestClose} disabled={saving}>Cancelar</button>
        <button className="button button--primary" disabled={saving}>{saving ? 'Salvando…' : event.id ? 'Atualizar evento' : 'Adicionar à agenda'}</button>
      </div>
    </form>}
  </AdminDraftDialog>;
}

function EventActions({ event, disabled, onEdit, onPublish, onCancelEvent, onRemoveEvent }) {
  const close = (details) => {
    const summary = details.querySelector('summary');
    details.open = false;
    summary?.focus();
  };
  const act = (click, action) => {
    close(click.currentTarget.closest('details'));
    action(event);
  };

  return <>
    <button type="button" className="admin-row-button" disabled={disabled} onClick={() => onEdit(event)}>Editar</button>
    <details className="admin-row-menu" name="agenda-event-actions" onBlur={(focus) => {
      if (!focus.currentTarget.contains(focus.relatedTarget)) focus.currentTarget.open = false;
    }} onKeyDown={(keyboard) => {
      if (keyboard.key !== 'Escape' || !keyboard.currentTarget.open) return;
      keyboard.preventDefault();
      close(keyboard.currentTarget);
    }}>
      <summary className="admin-row-button admin-agenda__more" aria-label="Mais ações" aria-disabled={disabled || undefined} onClick={(click) => { if (disabled) click.preventDefault(); }}><span aria-hidden="true">…</span></summary>
      <div className="admin-row-menu__actions">
        {!event.cancelled && <button type="button" className="admin-row-button" disabled={disabled} onClick={(click) => act(click, onPublish)}>{event.published ? 'Despublicar' : 'Publicar'}</button>}
        <button type="button" className="admin-row-button" disabled={disabled} onClick={(click) => act(click, onCancelEvent)}>{event.cancelled ? 'Restaurar evento' : 'Cancelar evento'}</button>
        <button type="button" className="admin-row-button admin-row-button--danger" disabled={disabled} onClick={(click) => act(click, onRemoveEvent)}>Excluir</button>
      </div>
    </details>
  </>;
}

function AgendaCalendar({ selected, onSelect, eventsByDay, columns, onCreate, saving, hasFilters }) {
  const focusDate = useRef(false);
  const calendar = useRef(null);
  const monthKey = selected.slice(0, 7);
  const first = dateFromKey(`${monthKey}-01`);
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const firstWeekday = first.getUTCDay();
  const monthLength = last.getUTCDate();
  const weeks = Array.from({ length: Math.ceil((firstWeekday + monthLength) / 7) }, (_, week) => (
    weekdays.map((_, weekday) => week * 7 + weekday - firstWeekday + 1)
  ));
  const [today] = useState(parishToday);
  const selectedEvents = eventsByDay.get(selected) || [];
  const month = monthFormat.format(first);

  useEffect(() => {
    if (focusDate.current) {
      calendar.current?.querySelector(`[data-date="${selected}"]`)?.focus();
      focusDate.current = false;
    }
  }, [selected]);

  const navigateDate = (keyboard, key) => {
    const offset = dayMoves[keyboard.key];
    if (offset === undefined) return;
    keyboard.preventDefault();
    const next = dateFromKey(key);
    next.setUTCDate(next.getUTCDate() + offset);
    focusDate.current = true;
    onSelect(dateKey(next));
  };

  return <div className="admin-agenda__calendar">
    <div className="admin-agenda__month">
      <h3 aria-live="polite">{month}</h3>
      <div className="admin-agenda__month-actions" role="group" aria-label="Navegação do mês">
        <button className="button button--ghost admin-agenda__month-arrow" type="button" aria-label="Mês anterior" onClick={() => onSelect(changeMonth(selected, -1))}><Icon name="arrowRight" size={17} /></button>
        <button className="button button--ghost" type="button" onClick={() => onSelect(parishToday())}>Mês atual</button>
        <button className="button button--ghost admin-agenda__month-arrow" type="button" aria-label="Próximo mês" onClick={() => onSelect(changeMonth(selected, 1))}><Icon name="arrowRight" size={17} /></button>
      </div>
    </div>
    <div className="admin-agenda__legend" aria-label="Visibilidade dos eventos">
      <span><span className="admin-agenda__day-count admin-agenda__day-count--published" aria-hidden="true">P</span> Publicados</span>
      <span><span className="admin-agenda__day-count admin-agenda__day-count--draft" aria-hidden="true">R</span> Rascunhos</span>
      <span><span className="admin-agenda__day-count" aria-hidden="true">C</span> Cancelados</span>
    </div>
    <p className="admin-visually-hidden" id="admin-agenda-keyboard">Use as setas para navegar entre as datas.</p>
    <table className="admin-agenda__month-grid" aria-label={`Calendário de ${month}`} aria-describedby="admin-agenda-keyboard" ref={calendar}>
      <thead><tr>{weekdays.map(([short, long]) => <th key={long} scope="col"><abbr title={long}>{short}</abbr></th>)}</tr></thead>
      <tbody>
        {weeks.map((week) => <tr key={week[0]}>
          {week.map((day) => {
            if (day < 1 || day > monthLength) return <td key={day} className="admin-agenda__blank" />;
            const key = `${monthKey}-${String(day).padStart(2, '0')}`;
            const items = eventsByDay.get(key) || [];
            const published = items.reduce((count, item) => count + Number(item.published), 0);
            const cancelled = items.filter((item) => item.cancelled).length;
            const drafts = items.length - published - cancelled;
            const status = items.length ? `${eventCount(items.length)} (${published} publicados, ${drafts} rascunhos${cancelled ? `, ${cancelled} cancelado(s)` : ''})` : 'sem eventos';
            const description = `${dayFormat.format(dateFromKey(key))}, ${status}`;
            return <td key={day}>
              <button className="admin-agenda__day" type="button" data-date={key} tabIndex={selected === key ? 0 : -1}
                aria-label={description} aria-pressed={selected === key} aria-current={today === key ? 'date' : undefined}
                onClick={() => onSelect(key)} onKeyDown={(keyboard) => navigateDate(keyboard, key)}>
                <span className="admin-agenda__day-number">{day}</span>
              </button>
              {items.length > 0 && <div className="admin-agenda__day-info" aria-hidden="true">
                <span className="admin-agenda__day-counts">
                  {published > 0 && <span className="admin-agenda__day-count admin-agenda__day-count--published">{published}P</span>}
                  {drafts > 0 && <span className="admin-agenda__day-count admin-agenda__day-count--draft">{drafts}R</span>}
                  {cancelled > 0 && <span className="admin-agenda__day-count">{cancelled}C</span>}
                </span>
                <span className="admin-agenda__day-preview">
                  {items.slice(0, 2).map((item) => <span key={item.id}>{item.clock} {item.title} · {locationName(item)}</span>)}
                  {items.length > 2 && <span>+{items.length - 2}</span>}
                </span>
              </div>}
            </td>;
          })}
        </tr>)}
      </tbody>
    </table>
    <section className="admin-agenda__details" aria-label="Eventos do dia">
      <div className="admin-agenda__details-heading">
        <h3>{dayFormat.format(dateFromKey(selected))}</h3>
        <button className="button button--primary" type="button" disabled={saving} onClick={() => onCreate(selected)}><Icon name="plus" size={17} />Novo evento neste dia</button>
      </div>
      {selectedEvents.length
        ? <AdminTable label="Eventos da data selecionada" columns={columns} items={selectedEvents} />
        : <div className="admin-empty"><h4>{hasFilters ? 'Nenhum evento neste dia corresponde aos filtros' : 'Nenhum evento neste dia'}</h4></div>}
    </section>
  </div>;
}

export default function AgendaManager({ events, communities, onCreate, onEdit, onPublish, onCancelEvent, onRemoveEvent, saving, loading, error }) {
  const [view, setView] = useState('list');
  const [filters, setFilters] = useState(clearFilters);
  const [order, setOrder] = useState('asc');
  const [selected, setSelected] = useState(parishToday);
  const [page, setPage] = useState(1);
  const calendarView = view === 'calendar';
  const term = normalized(filters.query.trim());
  const datesInvalid = Boolean(filters.from && filters.to && filters.from > filters.to);
  const advancedCount = [filters.month, filters.from, filters.to].filter(Boolean).length;
  const hasFilters = Boolean(term || filters.visibility || filters.location || advancedCount);
  const places = [...new Map([...communities, ...events.map((event) => event.community).filter(Boolean)].map((item) => [item.id, item])).values()];
  const datedEvents = useMemo(() => events.map((event) => {
    const value = dateTimeInput(event.startsAt);
    return { ...event, day: value.slice(0, 10), clock: value.slice(11) };
  }), [events]);
  const visible = datesInvalid ? [] : datedEvents.filter((event) => {
    const { title, celebrant, published, day, cancelled } = event;
    const visibility = cancelled ? 'cancelled' : published ? 'published' : 'draft';
    return (!term || normalized(`${title} ${celebrant} ${locationName(event)}`).includes(term))
    && (!filters.visibility || visibility === filters.visibility)
    && (!filters.location || locationKey(event) === filters.location)
    && (!filters.month || day.startsWith(filters.month))
    && (!filters.from || day >= filters.from)
    && (!filters.to || day <= filters.to)
  });
  const eventsByDay = new Map();
  let shownCount = visible.length;
  if (calendarView) {
    const month = selected.slice(0, 7);
    shownCount = 0;
    for (const event of visible) {
      if (!event.day.startsWith(month)) continue;
      if (!eventsByDay.has(event.day)) eventsByDay.set(event.day, []);
      eventsByDay.get(event.day).push(event);
      shownCount += 1;
    }
  } else if (order === 'desc') visible.reverse();
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageItems = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const columns = [
    { key: 'title', label: 'Celebração', render: ({ title, notes }) => <><strong>{title}</strong>{notes && <small className="admin-secondary-text">{notes}</small>}</> },
    { key: 'startsAt', label: calendarView ? 'Horário' : 'Data e horário', render: ({ startsAt, clock }) => <time dateTime={startsAt}>{calendarView ? clock : localDateTime(startsAt)}</time> },
    { key: 'celebrant', label: 'Celebrante' },
    { key: 'location', label: 'Comunidade ou local', render: (event) => <>{locationName(event)}{event.externalAddress && <small className="admin-secondary-text">{event.externalAddress}</small>}{event.community && (!event.community.published || event.community.status !== 'ACTIVE') && <small className="admin-secondary-text">{event.community.status === 'ACTIVE' ? 'Comunidade privada' : communityStatuses[event.community.status]}</small>}</> },
    { key: 'published', label: 'Visibilidade', render: ({ published, cancelled }) => <span className={`admin-status admin-status--${published ? 'approved' : 'neutral'}`}>{cancelled ? 'Cancelado' : published ? 'Publicado' : 'Rascunho'}</span> },
    { key: 'actions', label: 'Ações', align: 'actions', render: (event) => <EventActions event={event} disabled={saving || loading} onEdit={onEdit} onPublish={onPublish} onCancelEvent={onCancelEvent} onRemoveEvent={onRemoveEvent} /> },
  ];
  const changeFilter = ({ target: { name, value } }) => {
    setFilters((current) => ({ ...current, [name]: value }));
    setPage(1);
    if (name === 'month' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && !selected.startsWith(value)) {
      setSelected(`${value}-01`);
    }
  };
  const selectDay = (date) => {
    setSelected(date);
    if (filters.month && !date.startsWith(filters.month)) {
      setFilters((current) => ({ ...current, month: date.slice(0, 7) }));
      setPage(1);
    }
  };

  return <section className="admin-panel admin-agenda" aria-labelledby="admin-events-title">
    <div className="admin-panel__head">
      <div><h2 id="admin-events-title">Eventos cadastrados</h2>{!loading && !error && !datesInvalid && <p className="admin-count">{eventCount(shownCount)}{calendarView ? ' no mês' : ''}</p>}</div>
      <div className="admin-agenda__view" role="group" aria-label="Exibição da agenda">
        <button type="button" aria-pressed={!calendarView} onClick={() => setView('list')}>Lista</button>
        <button type="button" aria-pressed={calendarView} onClick={() => setView('calendar')}>Calendário</button>
      </div>
    </div>
    <div className="admin-filters admin-agenda__filters" role="group" aria-label="Filtros da agenda">
      <label className="field"><span>Buscar eventos</span><input name="query" type="search" value={filters.query} onChange={changeFilter} placeholder="Evento ou nome" /></label>
      <label className="field"><span id="admin-agenda-visibility">Visibilidade</span><select name="visibility" aria-labelledby="admin-agenda-visibility" value={filters.visibility} onChange={changeFilter}><option value="">Todos</option><option value="published">Publicados</option><option value="draft">Rascunhos</option><option value="cancelled">Cancelados</option></select></label>
      <label className="field"><span>Filtrar por comunidade</span><select name="location" value={filters.location} onChange={changeFilter}><option value="">Todos os locais</option><option value="pending">Local pendente</option><option value="external">Locais externos</option>{places.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <div className="admin-agenda__filter-actions">
        <details className="admin-agenda__extra-filters">
          <summary className="admin-row-button">Mais filtros{advancedCount > 0 && ` (${advancedCount})`} <Icon name="chevronDown" size={15} /></summary>
          <div className="admin-agenda__advanced-fields">
            <label className="field"><span>Mês</span><input name="month" type="month" value={filters.month} onChange={changeFilter} /></label>
            <label className="field"><span>Data inicial</span><input name="from" type="date" value={filters.from} onChange={changeFilter} /></label>
            <label className="field"><span>Data final</span><input name="to" type="date" value={filters.to} onChange={changeFilter} aria-invalid={datesInvalid} aria-describedby={datesInvalid ? 'admin-agenda-date-error' : undefined} /></label>
            {!calendarView && <label className="field"><span id="admin-agenda-order">Ordenação</span><select aria-labelledby="admin-agenda-order" value={order} onChange={(event) => { setOrder(event.target.value); setPage(1); }}><option value="asc">Data crescente</option><option value="desc">Data decrescente</option></select></label>}
          </div>
        </details>
        {hasFilters && <button type="button" className="admin-row-button admin-agenda__clear" onClick={() => { setFilters(clearFilters); setPage(1); }}>Limpar filtros</button>}
      </div>
    </div>
    {datesInvalid && <p className="alert alert--error admin-agenda__date-error" id="admin-agenda-date-error" role="alert">A data final precisa ser igual ou posterior à inicial.</p>}
    {loading && <p className="admin-panel__message" role="status">Carregando eventos…</p>}
    {!loading && !error && !datesInvalid && (calendarView
      ? <AgendaCalendar selected={selected} onSelect={selectDay} eventsByDay={eventsByDay} columns={columns} onCreate={(date) => onCreate(date, communities.some(({ id }) => id === filters.location) ? filters.location : '')} saving={saving} hasFilters={hasFilters} />
      : visible.length
        ? <>
          <AdminTable label="Eventos cadastrados" columns={columns} items={pageItems} />
          {pages > 1 && <AdminPagination label="Paginação da agenda" page={currentPage} totalPages={pages} total={visible.length} onPageChange={setPage} busy={saving} />}
        </>
        : <div className="admin-empty"><h3>{hasFilters ? 'Nenhum evento corresponde aos filtros' : 'Nenhum evento cadastrado'}</h3>{hasFilters && <p>Ajuste a busca, a visibilidade ou o período.</p>}</div>)}
  </section>;
}

