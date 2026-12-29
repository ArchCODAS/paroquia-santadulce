import { useEffect, useRef, useState } from 'react';
import { apiRequest, authHeaders } from '../../lib/api';
import { localDateTime, money } from '../../lib/format';
import Icon from '../ui/Icon';
import AdminTable from './AdminTable';
import { AdminDraftDialog, AdminListFeedback, AdminPagination, AdminRecordDialog } from './AdminListControls';

const statuses = { '': 'Todos os status', PENDING: 'Pendente', APPROVED: 'Confirmada', CANCELLED: 'Cancelada' };
const kinds = { '': 'Todos os tipos', TITHE: 'Dízimo', DONATION: 'Doação' };
const sorts = { 'createdAt:desc': 'Mais recentes', 'createdAt:asc': 'Mais antigas', 'amount:desc': 'Maior valor', 'amount:asc': 'Menor valor' };
const initialFilters = { q: '', status: '', kind: '', from: '', to: '', communityId: '', sorting: 'createdAt:desc' };
const initialList = { items: [], page: 1, total: 0, totalPages: 0 };
const formatFilterDate = (value) => value.split('-').reverse().join('/');

function donationFields(item) {
  return [
    ['Contribuinte', item.contributor.nome],
    ['Comunidade de origem', item.originCommunity?.name || item.contributor.community?.name || 'Não informada'],
    ...(item.destinationCommunity ? [['Comunidade destinatária', item.destinationCommunity.name]] : []),
    ['E-mail', item.contributor.email || null],
    ['Telefone', item.contributor.telefone || null],
    ['Tipo', kinds[item.kind]],
    ['Valor', money(item.amount)],
    ['Status', statuses[item.status]],
    ['Enviada em', localDateTime(item.createdAt)],
    ['Referência', <code>{item.reference}</code>],
    ...(item.confirmedAt ? [['Confirmada em', localDateTime(item.confirmedAt)], ['Conferida por', item.confirmedBy?.nome]] : []),
    ...(item.cancelReason ? [['Motivo do cancelamento', item.cancelReason]] : []),
  ];
}

export default function DonationManager({ token, revision }) {
  const [summaryResult, setSummaryResult] = useState(null);
  const [listResult, setListResult] = useState(null);
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [refresh, setRefresh] = useState(0);
  const [details, setDetails] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [filterError, setFilterError] = useState('');
  const [notice, setNotice] = useState('');
  const [communities, setCommunities] = useState([]);
  const listHeading = useRef(null);

  const { sorting, ...searchFields } = filters;
  const [sort, order] = sorting.split(':');
  const query = new URLSearchParams({ page: String(page), limit: String(limit), sort, order });
  for (const [name, value] of Object.entries(searchFields)) {
    if (value) query.set(name, value);
  }
  const requestQuery = query.toString();
  const revisionKey = `${revision}:${refresh}`;
  const listKey = `${revisionKey}:${requestQuery}`;
  const currentSummary = summaryResult?.token === token ? summaryResult : null;
  const currentList = listResult?.token === token ? listResult : null;
  const loadingSummary = currentSummary?.key !== revisionKey;
  const loadingItems = currentList?.key !== listKey;
  const summary = currentSummary?.data;
  const pageData = currentList?.data ?? initialList;
  const summaryError = !loadingSummary && currentSummary?.error;
  const listError = !loadingItems && currentList?.error;

  useEffect(() => {
    if (notice && !dialog) listHeading.current?.focus({ preventScroll: true });
  }, [notice, dialog]);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/admin/dashboard', { headers: authHeaders(token), signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setSummaryResult({ token, key: revisionKey, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setSummaryResult({ token, key: revisionKey, error: error.message });
      });
    return () => controller.abort();
  }, [token, revisionKey]);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/admin/communities/options', { headers: authHeaders(token), signal: controller.signal }).then((items) => { if (!controller.signal.aborted) setCommunities(items); }).catch(() => {});
    return () => controller.abort();
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/admin/donations?${requestQuery}`, { headers: authHeaders(token), signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        const lastPage = Math.max(1, data.totalPages);
        if (data.page > lastPage) setPage(lastPage);
        else setListResult({ token, key: listKey, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setListResult({ token, key: listKey, error: error.message });
      });
    return () => controller.abort();
  }, [token, requestQuery, listKey]);

  const retry = () => setRefresh((value) => value + 1);
  const updateStatus = async () => {
    if (busy || dialog.conflict) return;
    const { item, status, cancelReason } = dialog;
    const reason = cancelReason.trim();
    if (status === 'CANCELLED' && !reason) {
      setDialog((current) => ({ ...current, error: 'Informe o motivo do cancelamento.' }));
      return;
    }
    setBusy(true);
    setNotice('');
    setDialog((current) => ({ ...current, error: '' }));
    try {
      await apiRequest(`/admin/donations/${item.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({ status, ...(status === 'CANCELLED' ? { cancelReason: reason } : {}) }),
      });
      setNotice(status === 'APPROVED' ? 'Pagamento confirmado e registrado na auditoria.' : 'Contribuição cancelada.');
      setDialog(null);
      retry();
    } catch (error) {
      setDialog((current) => ({ ...current, error: error.message, conflict: error.status === 409 }));
      if (error.status === 409) retry();
    } finally {
      setBusy(false);
    }
  };

  const changeDraft = ({ target: { name, value } }) => {
    setDraft((current) => ({ ...current, [name]: value }));
    setFilterError('');
  };
  const applyFilters = (event) => {
    event.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      setFilterError('Escolha uma data inicial até a data final.');
      return;
    }
    setFilterError('');
    setFilters({ ...draft, q: draft.q.trim() });
    setPage(1);
  };
  const clearFilters = () => {
    setDraft(initialFilters);
    setFilters(initialFilters);
    setFilterError('');
    setPage(1);
  };
  const removeFilter = (name) => {
    setDraft((current) => ({ ...current, [name]: initialFilters[name] }));
    setFilters((current) => ({ ...current, [name]: initialFilters[name] }));
    setFilterError('');
    setPage(1);
  };
  const start = (item, status) => {
    setNotice('');
    setDialog({ item, status, cancelReason: '', error: '' });
  };

  const cancelling = dialog?.status === 'CANCELLED';
  const interacted = Object.keys(initialFilters).some((name) => draft[name] !== initialFilters[name] || filters[name] !== initialFilters[name]);
  const activeFilters = [
    filters.q && ['q', 'Busca'], filters.status && ['status', statuses[filters.status]], filters.kind && ['kind', kinds[filters.kind]], filters.communityId && ['communityId', communities.find(({ id }) => id === filters.communityId)?.name || 'Comunidade'],
    filters.from && ['from', `De ${formatFilterDate(filters.from)}`], filters.to && ['to', `Até ${formatFilterDate(filters.to)}`],
    filters.sorting !== initialFilters.sorting && ['sorting', sorts[filters.sorting]],
  ].filter(Boolean);
  const columns = [
    { key: 'contributor', label: 'Contribuinte', render: ({ contributor }) => <><strong>{contributor.nome}</strong><small className="admin-secondary-text">{contributor.community?.name || 'Comunidade não informada'}</small></> },
    { key: 'kind', label: 'Tipo', align: 'kind', render: ({ kind }) => kinds[kind] },
    { key: 'amount', label: 'Valor', align: 'amount', render: ({ amount }) => money(amount) },
    { key: 'status', label: 'Status', render: ({ status }) => <span className={`status status--${status.toLowerCase()}`}>{statuses[status]}</span> },
    { key: 'createdAt', label: 'Enviada em', render: ({ createdAt }) => <time dateTime={createdAt}>{localDateTime(createdAt)}</time> },
    { key: 'actions', label: 'Ações', align: 'actions', render: (item) => <>
      {item.status === 'PENDING' && <>
        <button type="button" className="admin-row-button" disabled={loadingItems || busy} onClick={() => start(item, 'APPROVED')}>Confirmar</button>
        <button type="button" className="admin-row-button admin-row-button--danger" disabled={loadingItems || busy} onClick={() => start(item, 'CANCELLED')}>Cancelar</button>
      </>}
      <button type="button" className="admin-row-button admin-row-button--detail" disabled={loadingItems || busy} onClick={() => setDetails(item)}>Detalhes</button>
    </> },
  ];

  return <>
    {summaryError && <p className="alert alert--error" role="alert">Resumo financeiro indisponível. {summaryError}</p>}
    {notice && <div className="alert agenda-success alert--toast admin-operation-toast"><span role="status">{notice}</span><button type="button" aria-label="Dispensar aviso" onClick={() => setNotice('')}><Icon name="x" size={16} /></button></div>}
    <dl className="admin-metrics admin-metrics--financial" aria-label="Resumo geral das contribuições" aria-busy={loadingSummary}>
      <div className="admin-metric"><dt>Total confirmado</dt><dd>{summary ? money(summary.totalReceived) : loadingSummary ? <span className="admin-skeleton" aria-label="Carregando" /> : '—'}</dd></div>
      <div className="admin-metric"><dt>Confirmadas</dt><dd>{summary?.approvedDonations ?? (loadingSummary ? <span className="admin-skeleton" aria-label="Carregando" /> : '—')}</dd></div>
      <div className="admin-metric"><dt>Pendentes</dt><dd>{summary?.pendingDonations ?? (loadingSummary ? <span className="admin-skeleton" aria-label="Carregando" /> : '—')}</dd></div>
    </dl>

    <section className="admin-panel admin-operation-section" aria-labelledby="admin-donation-list-title">
      <div className="admin-panel__head admin-operation-head"><div><h2 id="admin-donation-list-title" ref={listHeading} tabIndex="-1">Contribuições ({pageData.total})</h2><p className="admin-operation-subtitle">Conciliação e consulta de registros</p></div></div>
      <form className="admin-operation-filters" onSubmit={applyFilters}>
        <div className="admin-filter-line admin-filter-line--donation">
          <label className="field"><span>Buscar contribuições</span><input type="search" name="q" maxLength="128" placeholder="Nome, contato ou referência" value={draft.q} onChange={changeDraft} /></label>
          <label className="field"><span>Status</span><select name="status" value={draft.status} onChange={changeDraft}>{Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="field"><span>Tipo</span><select name="kind" value={draft.kind} onChange={changeDraft}>{Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="field"><span>Comunidade de origem</span><select name="communityId" value={draft.communityId} onChange={changeDraft}><option value="">Todas</option>{communities.map((community) => <option value={community.id} key={community.id}>{community.name}</option>)}</select></label>
          <label className="field"><span>Ordenação</span><select name="sorting" value={draft.sorting} onChange={changeDraft}>{Object.entries(sorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        </div>
        <div className="admin-filter-line admin-filter-line--period">
          <label className="field"><span>De</span><input type="date" name="from" value={draft.from} onChange={changeDraft} aria-invalid={Boolean(filterError)} aria-describedby={filterError ? 'admin-donation-period-error' : undefined} /></label>
          <label className="field"><span>Até</span><input type="date" name="to" value={draft.to} onChange={changeDraft} aria-invalid={Boolean(filterError)} aria-describedby={filterError ? 'admin-donation-period-error' : undefined} /></label>
          <div className="admin-filter-actions">
            {interacted && <button type="button" className="button button--ghost" disabled={loadingItems || busy} onClick={clearFilters}>Limpar filtros</button>}
            <button type="submit" className="button button--primary" disabled={loadingItems || busy}>Aplicar filtros</button>
          </div>
        </div>
        {filterError && <p id="admin-donation-period-error" className="alert alert--error" role="alert">{filterError}</p>}
        {activeFilters.length > 0 && <div className="admin-filters-summary" role="group" aria-label="Filtros aplicados">
          <span>Filtrando por</span>{activeFilters.map(([name, label]) => <button className="admin-filter-pill" key={name} type="button" onClick={() => removeFilter(name)} disabled={loadingItems || busy} aria-label={`Remover filtro: ${label}`}>
            {label}<Icon name="x" size={13} />
          </button>)}
        </div>}
      </form>
      <AdminListFeedback loading={loadingItems} loadingText="Atualizando contribuições…" error={listError} onRetry={retry}>
        {!pageData.items.length && <><h3>Nenhuma contribuição encontrada</h3><p>{activeFilters.length ? 'Ajuste ou limpe os filtros para buscar outros registros.' : 'Os novos registros aparecerão aqui.'}</p></>}
      </AdminListFeedback>
      {!listError && pageData.items.length > 0 && <AdminTable label="Lista de contribuições da comunidade" columns={columns} items={pageData.items} busy={loadingItems} className={`admin-table--transactions${loadingItems ? ' admin-table--updating' : ''}`} />}
      {!listError && <AdminPagination label="Paginação de contribuições" page={pageData.page} totalPages={pageData.totalPages} total={pageData.total} onPageChange={setPage} pageSize={limit} onPageSizeChange={(size) => { setLimit(size); setPage(1); }} busy={loadingItems || busy} />}
    </section>

    {details && <AdminRecordDialog title="Detalhes da contribuição" fields={donationFields(details)} onClose={() => setDetails(null)} />}
    {dialog && <AdminDraftDialog title={cancelling ? 'Cancelar contribuição' : 'Confirmar pagamento'} dirty={cancelling && Boolean(dialog.cancelReason)} busy={busy} onCancel={() => setDialog(null)} variant="dialog">
      {(requestClose) => <form className="stack-form" aria-busy={busy} onSubmit={(event) => { event.preventDefault(); void updateStatus(); }}>
        <p><strong>{money(dialog.item.amount)}</strong> · {dialog.item.contributor.nome}</p>
        {dialog.error && <p className="alert alert--error" role="alert">{dialog.error}</p>}
        {cancelling
          ? <label className="field"><span>Motivo do cancelamento</span><textarea required maxLength="500" value={dialog.cancelReason} disabled={busy || dialog.conflict} onChange={(event) => setDialog((current) => ({ ...current, cancelReason: event.target.value, error: '' }))} /></label>
          : <p>Confira o recebimento no extrato antes de confirmar.</p>}
        <div className="dialog-actions">
          <button className="button button--ghost" type="button" disabled={busy} onClick={requestClose}>Voltar</button>
          <button className={`button ${cancelling ? 'button--danger' : 'button--primary'}`} disabled={busy || dialog.conflict}>
            {busy ? 'Processando…' : cancelling ? 'Cancelar contribuição' : 'Confirmar pagamento'}
          </button>
        </div>
      </form>}
    </AdminDraftDialog>}
  </>;
}
