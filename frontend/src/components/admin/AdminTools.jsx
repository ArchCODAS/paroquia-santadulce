import { useEffect, useRef, useState } from 'react';
import { apiRequest, authHeaders } from '../../lib/api';
import { localDate, localDateTime } from '../../lib/format';
import AdminTable from './AdminTable';
import { AdminListFeedback, AdminPagination, AdminRecordDialog } from './AdminListControls';
import { auditLabel } from './adminLabels';
import CommunityTransferManager from './CommunityTransferManager';

const initial = { items: null, loading: false, error: '' };
const pageSize = 10;
const auditBatchSize = 50;
const normalized = (value) => value.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const names = new Intl.Collator('pt-BR', { sensitivity: 'base' });
const pageItems = (items, page) => items.slice((page - 1) * pageSize, page * pageSize);

function detailFields({ type, item }) {
  if (type === 'member') {
    return [
      ['Nome', item.nome], ['E-mail', item.email || null], ['Telefone', item.telefone || null], ['Comunidade de origem', item.community?.name || 'Não informada'],
      ['Cadastro desde', localDate(item.createdAt)], ['Contribuições', item._count.donations],
    ];
  }
  return [
    ['Ação', auditLabel(item.action)], ['Código de auditoria', <code>{item.action}</code>],
    ['Quando', localDateTime(item.createdAt)], ['Responsável', item.actor?.nome || null], ['IP', item.ipAddress || null],
  ];
}

export default function AdminTools({ token, administrator }) {
  const [query, setQuery] = useState('');
  const [requestedQuery, setRequestedQuery] = useState('');
  const [memberOrder, setMemberOrder] = useState('asc');
  const [memberPage, setMemberPage] = useState(1);
  const [members, setMembers] = useState(initial);
  const [communities, setCommunities] = useState([]);
  const [communityFilter, setCommunityFilter] = useState('');
  const [auditQuery, setAuditQuery] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [logs, setLogs] = useState(initial);
  const [detail, setDetail] = useState(null);
  const requests = useRef({});

  useEffect(() => {
    const active = requests.current;
    return () => Object.values(active).forEach((request) => request.abort());
  }, [token]);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/admin/communities/options', { headers: authHeaders(token), signal: controller.signal }).then((items) => { if (!controller.signal.aborted) setCommunities(items); }).catch(() => {});
    return () => controller.abort();
  }, [token]);

  const load = async (key, path, setResult) => {
    requests.current[key]?.abort();
    const request = new AbortController();
    requests.current[key] = request;
    setResult((current) => ({ ...current, loading: true, error: '' }));
    try {
      const items = await apiRequest(path, { headers: authHeaders(token), signal: request.signal });
      if (!request.signal.aborted) setResult({ items, loading: false, error: '' });
    } catch (error) {
      if (!request.signal.aborted) setResult({ items: null, loading: false, error: error.message });
    }
  };
  const searchMembers = (term, selectedCommunity = communityFilter) => {
    setRequestedQuery(term);
    setMemberPage(1);
    const queryString = new URLSearchParams({ q: term, ...(selectedCommunity ? { communityId: selectedCommunity } : {}) });
    void load('members', `/admin/members?${queryString}`, setMembers);
  };
  const search = (event) => {
    event.preventDefault();
    if (!members.loading) searchMembers(query.trim());
  };
  const clearMemberSearch = () => {
    requests.current.members?.abort();
    setMembers(initial);
    setRequestedQuery('');
    setQuery('');
    setMemberPage(1);
  };
  const loadAudit = () => {
    setAuditPage(1);
    void load('audit', `/admin/audit-logs?limit=${auditBatchSize}`, setLogs);
  };
  const openDetail = (type, item) => setDetail({ type, item });

  const memberColumns = [
    { key: 'nome', label: 'Nome', render: ({ nome }) => <strong>{nome}</strong> },
    { key: 'community', label: 'Comunidade', render: ({ community }) => community?.name || 'Não informada' },
    { key: 'createdAt', label: 'Cadastro desde', render: ({ createdAt }) => <time dateTime={createdAt}>{localDate(createdAt)}</time> },
    { key: 'donations', label: 'Contribuições', render: ({ _count }) => _count.donations },
    { key: 'actions', label: 'Ações', align: 'actions', render: (item) => <button className="admin-row-button admin-row-button--detail" type="button" disabled={members.loading} onClick={() => openDetail('member', item)}>Detalhes</button> },
  ];
  const auditColumns = [
    { key: 'action', label: 'Ação', render: ({ action }) => <strong>{auditLabel(action)}</strong> },
    { key: 'createdAt', label: 'Quando', render: ({ createdAt }) => <time dateTime={createdAt}>{localDateTime(createdAt)}</time> },
    { key: 'actor', label: 'Responsável', render: ({ actor }) => actor?.nome || '—' },
    { key: 'actions', label: 'Ações', align: 'actions', render: (item) => <button className="admin-row-button admin-row-button--detail" type="button" disabled={logs.loading} onClick={() => openDetail('audit', item)}>Detalhes</button> },
  ];
  const sortedMembers = (members.items ?? []).slice().sort((first, second) => (
    names.compare(first.nome, second.nome) * (memberOrder === 'asc' ? 1 : -1)
  ));
  const auditTerm = normalized(auditQuery);
  const filteredAudit = (logs.items ?? []).filter((item) => !auditTerm || normalized(`${auditLabel(item.action)} ${item.action} ${item.actor?.nome ?? ''}`).includes(auditTerm));

  return <div className="admin-operation-stack">
    <section className="admin-panel admin-operation-section" aria-labelledby="members-title">
      <div className="admin-panel__head admin-operation-head"><h2 id="members-title">Cadastros de fiéis</h2></div>
      <form className="admin-operation-filters" onSubmit={search}>
        <div className="admin-filter-line admin-filter-line--search">
          <label className="field"><span>Buscar membros por nome, e-mail ou telefone</span><input type="search" maxLength="100" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nome, e-mail ou telefone" /></label>
          <label className="field"><span>Comunidade de origem</span><select value={communityFilter} onChange={(event) => { setCommunityFilter(event.target.value); if (members.items) searchMembers(query.trim(), event.target.value); }}><option value="">Todas</option>{communities.map((community) => <option value={community.id} key={community.id}>{community.name}</option>)}</select></label>
          <div className="admin-filter-actions">
            {(query || members.items || members.error) && <button className="button button--ghost" type="button" onClick={clearMemberSearch}>Limpar busca</button>}
            <button className="button button--primary" type="submit" disabled={members.loading}>{members.loading ? 'Buscando…' : 'Buscar'}</button>
          </div>
        </div>
      </form>
      <AdminListFeedback loading={members.loading} loadingText="Buscando cadastros…" error={members.error} onRetry={() => searchMembers(requestedQuery)}>
        {!members.items ? <p>Digite um nome, e-mail ou telefone para consultar um cadastro.</p> : !members.items.length ? <><h3>Nenhum cadastro encontrado</h3><p>Ajuste a busca e tente novamente.</p></> : null}
      </AdminListFeedback>
      {!members.error && sortedMembers.length > 0 && <>
        <div className="admin-operation-meta admin-operation-head admin-member-results">
          <p role="status">{sortedMembers.length} {sortedMembers.length === 1 ? 'cadastro encontrado' : 'cadastros encontrados'}{sortedMembers.length === 100 ? ' · limite da busca' : ''}</p>
          <label className="admin-list-page-size">Ordenar<select value={memberOrder} disabled={members.loading} onChange={(event) => { setMemberOrder(event.target.value); setMemberPage(1); }}><option value="asc">Nome A–Z</option><option value="desc">Nome Z–A</option></select></label>
        </div>
        <AdminTable label="Resultados da busca por membros" items={pageItems(sortedMembers, memberPage)} columns={memberColumns} busy={members.loading} />
        <AdminPagination label="Paginação de membros" page={memberPage} total={sortedMembers.length} totalPages={Math.ceil(sortedMembers.length / pageSize)} onPageChange={setMemberPage} busy={members.loading} />
      </>}
    </section>

    <CommunityTransferManager token={token} />

    {administrator && <section className="admin-panel admin-operation-section" aria-labelledby="audit-title">
      <div className="admin-panel__head admin-operation-head"><h2 id="audit-title">Auditoria</h2>
        <button className="button button--ghost" type="button" disabled={logs.loading} onClick={loadAudit}>{logs.loading ? 'Carregando…' : 'Carregar trilha de auditoria'}</button>
      </div>
      {logs.items?.length > 0 && <div className="admin-operation-filters">
        <label className="field"><span>Filtrar auditoria</span><input type="search" maxLength="100" value={auditQuery} onChange={(event) => { setAuditQuery(event.target.value); setAuditPage(1); }} placeholder="Ação ou responsável" /></label>
      </div>}
      <AdminListFeedback loading={logs.loading} loadingText="Carregando trilha de auditoria…" error={logs.error} onRetry={loadAudit}>
        {!logs.items ? <p>Consulte até {auditBatchSize} registros recentes de auditoria.</p> : !filteredAudit.length ? <h3>{auditTerm ? 'Nenhum registro corresponde ao filtro' : 'Nenhum registro de auditoria encontrado'}</h3> : null}
      </AdminListFeedback>
      {!logs.error && filteredAudit.length > 0 && <>
        <AdminTable label="Registros da auditoria" items={pageItems(filteredAudit, auditPage)} columns={auditColumns} busy={logs.loading} />
        <AdminPagination label="Paginação da auditoria" page={auditPage} total={filteredAudit.length} totalPages={Math.ceil(filteredAudit.length / pageSize)} onPageChange={setAuditPage} busy={logs.loading} />
      </>}
    </section>}

    {detail && <AdminRecordDialog title={detail.type === 'member' ? 'Detalhes do fiel' : 'Detalhes da auditoria'} fields={detailFields(detail)} onClose={() => setDetail(null)} />}
  </div>;
}
