import { useEffect, useRef, useState } from 'react';
import { apiRequest, authHeaders } from '../../lib/api';
import { communityPath, communityStatuses, communityTypes, placeAddress, massFrequencies, weekdays } from '../../lib/communities';
import ConfirmDialog from '../ui/ConfirmDialog';
import Icon from '../ui/Icon';
import { AdminListFeedback, AdminPagination, AdminRecordDialog } from './AdminListControls';
import AdminTable from './AdminTable';
import CommunityEditor from './CommunityEditor';
import './community-admin.css';

const emptyFilters = { q: '', type: '', status: '' };
const operations = {
  publish: { label: 'Publicar', title: 'Publicar comunidade', patch: { published: true } },
  hide: { label: 'Despublicar', title: 'Despublicar comunidade', patch: { published: false } },
  enable: { label: 'Ativar', title: 'Ativar comunidade', patch: { status: 'ACTIVE' } },
  disable: { label: 'Desativar', title: 'Desativar comunidade', patch: { status: 'INACTIVE' }, danger: true },
  archive: { label: 'Arquivar', title: 'Arquivar comunidade', patch: { status: 'ARCHIVED' }, danger: true },
  restore: { label: 'Restaurar como inativa', title: 'Restaurar comunidade', patch: { status: 'INACTIVE' } },
};
const resultFields = [
  ['Padroeiro', 'patron'], ['Festa do padroeiro (MM-DD)', 'feastDate'], ['Descrição', 'summary'], ['História', 'history'],
  ['Telefone', 'phone'], ['WhatsApp', 'whatsapp'], ['E-mail', 'email'], ['Atendimento', 'officeHours'], ['Informações adicionais', 'additionalInfo'],
];

function CommunityDetails({ item, onClose }) {
  const fields = [
    ['Nome', item.name], ['Slug', item.slug], ['Tipo', communityTypes[item.type]], ['Status', communityStatuses[item.status]],
    ['Visibilidade', item.published ? <a className="inline-link" href={communityPath(item.slug)} target="_blank" rel="noopener noreferrer">Abrir página pública</a> : 'Privada'],
    ...(placeAddress(item) ? [['Endereço', placeAddress(item)]] : []),
    ...(item.latitude !== null ? [['Coordenadas', `${item.latitude}, ${item.longitude}`]] : []),
    ...(item.mapUrl ? [['Link de localização', <a className="inline-link" href={item.mapUrl} target="_blank" rel="noopener noreferrer">Abrir localização</a>]] : []),
    ...resultFields.filter(([, key]) => item[key]).map(([label, key]) => [label, item[key]]),
    ...(item.images.length ? [['Fotografias', <ul>{item.images.map((image) => <li key={image.id}><a className="inline-link" href={image.url} target="_blank" rel="noopener noreferrer">{image.alt}</a></li>)}</ul>]] : []),
    ...(item.schedules.length ? [['Horários habituais', <ul>{item.schedules.map((schedule) => <li key={schedule.id}>{weekdays[schedule.weekday]} · {schedule.time} · {massFrequencies[schedule.frequency]}{!schedule.active && ' · Inativo'}</li>)}</ul>]] : []),
  ];
  return <AdminRecordDialog title="Detalhes da comunidade" fields={fields} onClose={onClose} />;
}

function CommunitySummary({ item, onClose }) {
  return <AdminRecordDialog title={`Indicadores · ${item.community.name}`} fields={[
    ['Fiéis vinculados', item.members], ['Contribuições de origem', item.contributions.count], ['Valor arrecadado', new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.contributions.total)], ['Intenções solicitadas por fiéis da comunidade', item.intentionsRequested], ['Intenções celebradas nesta comunidade', item.intentionsCelebrated], ['Eventos e celebrações', item.events],
  ]} onClose={onClose} />;
}

function CommunityActions({ item, onAction, onOpen, busy }) {
  const choices = item.status === 'ACTIVE' ? [item.published ? 'hide' : 'publish', 'disable', 'archive'] : item.status === 'INACTIVE' ? ['enable', 'archive'] : ['restore'];
  return <>
    <button className="admin-row-button" type="button" disabled={busy} onClick={() => onOpen('edit', item.id)}>Editar</button>
    <details className="admin-row-menu community-admin-actions" name="community-actions"
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.preventDefault();
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }}>
      <summary className="admin-row-button" aria-label={`Mais ações para ${item.name}`}><span aria-hidden="true">…</span></summary>
      <div className="admin-row-menu__actions">
        <button type="button" className="admin-row-button" disabled={busy} onClick={() => onOpen('detail', item.id)}>Detalhes</button>
        <button type="button" className="admin-row-button" disabled={busy} onClick={() => onOpen('summary', item.id)}>Indicadores</button>
        {choices.map((choice) => <button type="button" key={choice} className={`admin-row-button${operations[choice].danger ? ' admin-row-button--danger' : ''}`} disabled={busy} onClick={() => onAction(choice, item)}>{operations[choice].label}</button>)}
      </div>
    </details>
  </>;
}

export default function CommunityManager({ token }) {
  const [filters, setFilters] = useState(emptyFilters);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [resource, setResource] = useState({ key: '' });
  const [itemError, setItemError] = useState('');
  const [editor, setEditor] = useState(null);
  const [detail, setDetail] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const active = useRef(null);
  const end = '/admin/communities';
  const params = new URLSearchParams(Object.fromEntries(Object.entries({ ...filters, page }).filter(([, value]) => value)));
  const url = `${end}?${params}`;
  const key = `${url}:${revision}`;
  const loading = key !== resource.key;
  const data = !loading ? resource.data : null;
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(url, { headers: authHeaders(token), signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));
        else setResource({ key, data });
      })
      .catch((failure) => { if (!controller.signal.aborted) setResource({ key, error: failure.message }); });
    return () => controller.abort();
  }, [token, key, url]);
  useEffect(() => () => active.current?.abort(), []);

  const run = async (path, options, done, onError) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError('');
    setItemError('');
    setFeedback('');
    try {
      const result = await apiRequest(path, { headers: { ...authHeaders(token), 'Content-Type': 'application/json' }, signal: controller.signal, ...options });
      if (!controller.signal.aborted) done(result);
    } catch (failure) {
      if (!controller.signal.aborted) onError(failure);
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  };
  const open = (mode, id) => run(mode === 'summary' ? `/admin/community-summary/${id}` : `${end}/${id}`, {}, (item) => (mode === 'edit' ? setEditor({ item }) : setDetail(mode === 'summary' ? { summary: item } : item)), (failure) => setItemError(failure.message));
  const update = (fields, item) => run(item ? `${end}/${item.id}` : end, { method: item ? 'PATCH' : 'POST', body: JSON.stringify({ ...fields, expectedUpdatedAt: item?.updatedAt }) }, () => {
    setEditor(null);
    setConfirm(null);
    setFeedback(item ? 'Comunidade atualizada.' : 'Comunidade cadastrada.');
    refresh();
  }, (failure) => {
    const stale = failure.code === 'STALE_REVISION';
    if (stale) refresh();
    const message = stale && editor ? `${failure.message} Seu preenchimento continua aberto. Anote as mudanças antes de fechar e reabrir o formulário.`
      : stale && confirm ? `${failure.message} Feche esta confirmação e abra a ação pela lista atualizada.` : failure.message;
    setError(message);
  });
  const filter = (field, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [field]: value }));
  };
  const operation = confirm && operations[confirm.choice];
  const columns = [
    { key: 'name', label: 'Comunidade', render: (item) => <><strong>{item.name}</strong>{(item.district || item.city) && <small className="admin-secondary-text">{[item.district, item.city].filter(Boolean).join(' · ')}</small>}</> },
    { key: 'type', label: 'Tipo', render: (item) => communityTypes[item.type] },
    { key: 'status', label: 'Status', render: (item) => <span className={`admin-status admin-status--${item.status === 'ACTIVE' ? 'approved' : 'neutral'}`}>{communityStatuses[item.status]}</span> },
    { key: 'published', label: 'Visibilidade', render: (item) => item.published ? 'Publicada' : 'Privada' },
    { key: 'next', label: 'Eventos futuros', render: (item) => item._count.events },
    { key: 'actions', label: 'Ações', align: 'actions', render: (item) => <CommunityActions item={item} onOpen={open} busy={pending} onAction={(choice, selected) => { setError(''); setConfirm({ choice, item: selected }); }} /> },
  ];

  return <>
    {feedback && <p className="alert agenda-success" role="status">{feedback}</p>}
    {itemError && <p className="alert alert--error" role="alert">{itemError}</p>}
    <section className="admin-panel admin-operation-section community-admin-list" aria-labelledby="communities-table-title">
      <div className="admin-panel__head admin-operation-head">
        <div><h2 id="communities-table-title">Comunidades cadastradas</h2>{data && <p className="admin-count">{data.total} {data.total === 1 ? 'comunidade' : 'comunidades'}</p>}</div>
        <button type="button" className="button button--primary" disabled={pending} onClick={() => { setError(''); setEditor({ item: null }); }}><Icon name="plus" size={18} />Nova comunidade</button>
      </div>
      <div className="admin-operation-filters">
        <form className="community-admin-filters" onSubmit={(event) => { event.preventDefault(); filter('q', query.trim()); }}>
          <label className="field"><span>Buscar por nome</span><input type="search" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} /></label>
          <button className="button button--ghost" type="submit">Buscar</button>
          <label className="field"><span>Tipo</span><select value={filters.type} onChange={(event) => filter('type', event.target.value)}><option value="">Todos os tipos</option>{Object.entries(communityTypes).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          <label className="field"><span>Status</span><select value={filters.status} onChange={(event) => filter('status', event.target.value)}><option value="">Todos os status</option>{Object.entries(communityStatuses).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          {Object.values(filters).some(Boolean) && <button type="button" className="button button--ghost" onClick={() => { setFilters(emptyFilters); setQuery(''); setPage(1); }}>Limpar filtros</button>}
        </form>
      </div>
      <AdminListFeedback loading={loading} loadingText="Carregando comunidades…" error={!loading && resource.error} onRetry={refresh}>
        {data?.total === 0 && <h3>{Object.values(filters).some(Boolean) ? 'Nenhuma comunidade corresponde aos filtros' : 'Nenhuma comunidade cadastrada'}</h3>}
      </AdminListFeedback>
      {data?.items.length > 0 && <><AdminTable label="Lista de comunidades" columns={columns} items={data.items} />
        {data.totalPages > 1 && <AdminPagination label="Paginação de comunidades" page={page} totalPages={data.totalPages} total={data.total} onPageChange={setPage} />}</>}
    </section>
    {detail && (detail.summary ? <CommunitySummary item={detail.summary} onClose={() => setDetail(null)} /> : <CommunityDetails item={detail} onClose={() => setDetail(null)} />)}
    {editor && <CommunityEditor item={editor.item} error={error} busy={pending} onClose={() => setEditor(null)} onSave={(fields) => update(fields, editor.item)} />}
    {confirm && <ConfirmDialog title={operation.title} action={operation.label} danger={operation.danger} busy={pending} onCancel={() => setConfirm(null)}
      onConfirm={() => update({ ...operation.patch, contactsAuthorized: confirm.choice === 'publish', confirmUpcoming: Boolean(operation.danger) }, confirm.item)}>
      <p><strong>{confirm.item.name}</strong></p>
      {confirm.choice === 'publish' && <p>Ao publicar, confirme que as informações, fotos e contatos do cadastro podem ser divulgados.</p>}
      {operation.danger && <p>{confirm.item._count.events > 0 ? `Há ${confirm.item._count.events} evento(s) futuro(s) vinculado(s). ` : ''}Os vínculos serão preservados. Revise os eventos afetados na agenda para regularizar o local.</p>}
      {confirm.choice === 'hide' && <p>O endereço e os demais detalhes deixarão de aparecer no site e nos eventos públicos vinculados.</p>}
      {error && <p className="alert alert--error" role="alert">{error}</p>}
    </ConfirmDialog>}
  </>;
}
