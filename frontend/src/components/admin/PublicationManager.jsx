import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, authHeaders } from '../../lib/api';
import ConfirmDialog from '../ui/ConfirmDialog';
import Icon from '../ui/Icon';
import Modal from '../ui/Modal';
import { isPublicationEditorPath, publicationsAdminPath } from '../../lib/publication-routes';
import { AdminListFeedback, AdminPagination } from './AdminListControls';
import AdminTable from './AdminTable';
import { publicationStatuses, publicationTypes } from './publicationLabels';
import './publication-admin.css';

const endpoint = '/admin/publications';
const PublicationEditor = lazy(() => import('./PublicationEditor'));
const rootPath = publicationsAdminPath;
const categoriesPath = '/admin/publication-categories';
const initialFilters = { q: '', type: '', status: '', categoryId: '', communityId: '', author: '', from: '', to: '', sort: '' };
const dateDisplay = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' });
const displayDate = (value) => value ? dateDisplay.format(new Date(value)) : '—';
const emptyOptions = { communities: [], events: [] };
const actionNames = { PUBLISHED: 'Publicar', UNPUBLISHED: 'Despublicar', ARCHIVED: 'Arquivar', DRAFT: 'Restaurar rascunho', DELETE: 'Excluir' };
const categoryArchived = (category) => Boolean(category.archivedAt || category.archived || category.status === 'ARCHIVED');
const statuses = [['', 'Todas'], ['PUBLISHED', 'Publicadas'], ['DRAFT', 'Rascunhos'], ['SCHEDULED', 'Agendadas'], ['ARCHIVED', 'Arquivadas']];
const additionalStatuses = [['UNPUBLISHED', 'Despublicadas'], ['EXPIRED', 'Expiradas']];
const sortChoices = [['oldest', 'Mais antigas'], ['updated', 'Atualizadas recentemente']];
const feedbackByStatus = { DRAFT: 'Rascunho salvo.', SCHEDULED: 'Publicação agendada.', PUBLISHED: 'Publicação salva.' };

function FilterSelect({ label, value, onChange, items, blank }) {
  return <label className="field"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">{blank}</option>{items.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select></label>;
}

function Toast({ message, onDismiss }) {
  return <div className="publication-toast"><p role="status">{message}</p><button type="button" aria-label="Fechar notificação" onClick={onDismiss}>×</button></div>;
}

function RowActions({ item, busy, administrator, onEdit, onPreview, onAction }) {
  const choices = {
    DRAFT: ['PUBLISHED', 'ARCHIVED'], PUBLISHED: ['UNPUBLISHED', 'ARCHIVED'], SCHEDULED: ['UNPUBLISHED', 'ARCHIVED'],
    EXPIRED: ['UNPUBLISHED', 'ARCHIVED'], UNPUBLISHED: ['PUBLISHED', 'ARCHIVED'], ARCHIVED: ['DRAFT'],
  }[item.status] || [];
  return <>
    <button type="button" className="admin-row-button" disabled={busy} onClick={onEdit}>Editar</button>
    <details className="admin-row-menu community-admin-actions" name="publication-actions" onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }} onKeyDown={(event) => {
      if (event.key !== 'Escape') return;
      event.currentTarget.open = false;
      event.currentTarget.querySelector('summary')?.focus();
    }}>
      <summary className="admin-row-button" aria-label={`Ações para ${item.title}`}><span aria-hidden="true">…</span></summary>
      <div className="admin-row-menu__actions">
        {item.status === 'PUBLISHED' && <a className="admin-row-button" href={`/noticias/${encodeURIComponent(item.slug)}`} target="_blank" rel="noreferrer">Visualizar</a>}
        <button type="button" className="admin-row-button" disabled={busy} onClick={onPreview}>Pré-visualizar</button>
        {choices.map((choice) => <button key={choice} type="button" className="admin-row-button" disabled={busy} onClick={() => onAction(choice)}>{actionNames[choice]}</button>)}
        {administrator && ['ARCHIVED', 'DRAFT'].includes(item.status) && <button type="button" className="admin-row-button admin-row-button--danger" disabled={busy} onClick={() => onAction('DELETE')}>Excluir</button>}
      </div>
    </details>
  </>;
}

function CategoryManager({ categories, error, busy, onSave, onClose }) {
  const [form, setForm] = useState({ name: '', slug: '' });
  const [archiving, setArchiving] = useState(null);
  const edit = (entry) => setForm({ id: entry.id, name: entry.name, slug: entry.slug });
  const clear = () => setForm({ name: '', slug: '' });
  const save = (event) => {
    event.preventDefault();
    const { id, ...fields } = form;
    onSave(id, fields, clear);
  };
  return <Modal title="Categorias de publicação" variant="drawer" busy={busy} onCancel={onClose}>
    {error && <p className="alert alert--error" role="alert">{error}</p>}
    <ul className="publication-category-list" aria-label="Categorias cadastradas">
      {categories.map((entry) => <li key={entry.id}>
        <div><strong>{entry.name}</strong>{categoryArchived(entry) && <small>Arquivada</small>}</div>
        <button type="button" className="admin-row-button" disabled={busy} onClick={() => edit(entry)}>Editar {entry.name}</button>
        <button type="button" className="admin-row-button" disabled={busy} onClick={() => setArchiving(entry)}>{categoryArchived(entry) ? 'Restaurar' : 'Arquivar'} {entry.name}</button>
      </li>)}
    </ul>
    {archiving && <div className="alert" role="group" aria-label="Confirmar alteração de categoria">
      <p>{categoryArchived(archiving) ? 'Restaurar' : 'Arquivar'} <strong>{archiving.name}</strong>? Os vínculos existentes serão preservados.</p>
      <div className="publication-editor__actions">
        <button type="button" className="button button--ghost" disabled={busy} onClick={() => setArchiving(null)}>Cancelar</button>
        <button type="button" className="button button--primary" disabled={busy} onClick={() => onSave(archiving.id, { archived: !categoryArchived(archiving), expectedUpdatedAt: archiving.updatedAt }, () => setArchiving(null))}>Confirmar</button>
      </div>
    </div>}
    <form className="stack-form" onSubmit={save}>
      <h3>{form.id ? 'Editar categoria' : 'Nova categoria'}</h3>
      <label className="field"><span>Nome da categoria</span><input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="field"><span>Slug da categoria</span><input maxLength={100} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} /></label>
      <div className="dialog-actions">
        <button type="button" className="button button--ghost" onClick={form.id ? clear : onClose} disabled={busy}>{form.id ? 'Cancelar edição' : 'Fechar'}</button>
        <button type="submit" className="button button--primary" disabled={busy}>Salvar categoria</button>
      </div>
    </form>
  </Modal>;
}

export default function PublicationManager({ token, administrator, route, navigate }) {
  const [filters, setFilters] = useState(initialFilters);
  const [query, setQuery] = useState('');
  const [advanced, setAdvanced] = useState(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [resource, setResource] = useState({ key: '' });
  const [references, setReferences] = useState({ categories: [], options: emptyOptions, error: '' });
  const [editorResource, setEditorResource] = useState(null);
  const [editorRetry, setEditorRetry] = useState(0);
  const [previewId, setPreviewId] = useState(null);
  const [categoryManager, setCategoryManager] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const operation = useRef(null);
  const filtersButton = useRef(null);
  const isEditor = isPublicationEditorPath(route || '');
  const editorSegment = isEditor ? route.split('/')[3] : null;
  const isNew = editorSegment === 'nova';
  const editorId = isNew ? null : editorSegment;
  const editorItem = editorResource?.id === editorId ? editorResource?.item : null;
  const params = new URLSearchParams(Object.entries({ ...filters, page }).filter(([, value]) => value));
  const path = `${endpoint}?${params}`;
  const key = `${path}:${revision}`;
  const loading = key !== resource.key;
  const data = loading ? null : resource.data;
  const refresh = () => setRevision((current) => current + 1);

  useEffect(() => {
    if (isEditor) return undefined;
    const controller = new AbortController();
    const options = { headers: authHeaders(token), signal: controller.signal };
    apiRequest(path, options).then((result) => {
      if (controller.signal.aborted) return;
      const pages = Math.max(1, result.pages ?? result.totalPages ?? 1);
      if (page > pages) setPage(pages);
      else setResource({ key, data: result });
    }).catch((failure) => { if (!controller.signal.aborted) setResource({ key, error: failure.message }); });
    return () => controller.abort();
  }, [token, path, key, page, isEditor]);
  useEffect(() => {
    if (!editorId) return undefined;
    const controller = new AbortController();
    apiRequest(`${endpoint}/${editorId}`, { headers: authHeaders(token), signal: controller.signal })
      .then((item) => { if (!controller.signal.aborted) setEditorResource({ id: editorId, item }); })
      .catch((failure) => { if (!controller.signal.aborted) setEditorResource({ id: editorId, error: failure.message }); });
    return () => controller.abort();
  }, [editorId, token, editorRetry]);
  useEffect(() => {
    const controller = new AbortController();
    const options = { headers: authHeaders(token), signal: controller.signal };
    Promise.all([apiRequest(categoriesPath, options), apiRequest(`${endpoint}/options`, options)])
      .then(([categories, choices]) => {
        if (!controller.signal.aborted) setReferences({ categories, options: { ...emptyOptions, ...choices }, error: '' });
      }).catch((failure) => {
        if (!controller.signal.aborted) setReferences((current) => ({ ...current, error: failure.message }));
      });
    return () => controller.abort();
  }, [token, revision]);
  useEffect(() => () => operation.current?.abort(), []);
  useEffect(() => {
    if (!feedback) return undefined;
    const timeout = window.setTimeout(() => setFeedback(''), 6500);
    return () => window.clearTimeout(timeout);
  }, [feedback]);
  useEffect(() => {
    if (isEditor) return undefined;
    const timeout = window.setTimeout(() => {
      if (filters.q === query.trim()) return;
      setPage(1);
      setFilters((current) => ({ ...current, q: query.trim() }));
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [filters.q, query, isEditor]);

  const run = async (url, method, body, done) => {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const result = await apiRequest(url, { method, headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
        ...(body && { body: JSON.stringify(body) }), signal: controller.signal });
      if (!controller.signal.aborted) done(result);
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (failure.code === 'STALE_REVISION') refresh();
        setError(failure.message);
      }
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  const save = (body, expected) => run(editorItem ? `${endpoint}/${editorItem.id}` : endpoint, editorItem ? 'PATCH' : 'POST', {
    ...body, expectedUpdatedAt: typeof expected === 'string' ? expected : expected?.expectedUpdatedAt || editorItem?.updatedAt,
  }, (result) => {
    setFeedback(feedbackByStatus[result?.status] || 'Publicação atualizada.');
    setEditorResource(null);
    navigate(rootPath, { replace: true, afterSave: true });
    refresh();
  });
  const autosave = useCallback((body, expectedUpdatedAt) => apiRequest(`${endpoint}/${editorId}`, {
    method: 'PATCH', headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, status: 'DRAFT', expectedUpdatedAt }),
  }), [editorId, token]);
  const performAction = () => {
    const { item, choice } = confirm;
    const deletion = choice === 'DELETE';
    return run(`${endpoint}/${item.id}`, deletion ? 'DELETE' : 'PATCH', {
      ...(deletion ? { confirm: true } : { status: choice, ...(choice === 'PUBLISHED' && { publishAt: new Date().toISOString() }) }),
      expectedUpdatedAt: item.updatedAt,
    }, () => {
      setConfirm(null);
      setFeedback(({ DELETE: 'Publicação excluída.', ARCHIVED: 'Publicação arquivada.', DRAFT: 'Publicação restaurada como rascunho.', UNPUBLISHED: 'Publicação despublicada.', PUBLISHED: 'Publicação salva.' })[choice]);
      refresh();
    });
  };
  const setFilter = (name, value) => { setPage(1); setFilters((current) => ({ ...current, [name]: value })); };
  const openEditor = (id, preview = false) => {
    setError('');
    setEditorResource(null);
    setPreviewId(preview ? id : null);
    navigate(id ? `${rootPath}/${id}/editar` : `${rootPath}/nova`);
  };
  const closeEditor = () => navigate(rootPath);
  const resetFilters = () => { setFilters(initialFilters); setQuery(''); setPage(1); setAdvanced(null); };
  const showAdvanced = () => setAdvanced(advanced ? null : { ...filters, status: additionalStatuses.some(([id]) => id === filters.status) ? filters.status : '' });
  const closeAdvanced = () => { setAdvanced(null); filtersButton.current?.focus(); };
  const applyAdvanced = (event) => {
    event.preventDefault();
    const { status, author, categoryId, communityId, from, to } = advanced;
    setFilters((current) => ({ ...current, author: author.trim(), categoryId, communityId, from, to,
      status: status || (additionalStatuses.some(([id]) => id === current.status) ? '' : current.status) }));
    setPage(1);
    closeAdvanced();
  };
  const filtered = Object.values(filters).some(Boolean);
  const chipLabels = {
    q: filters.q ? `Pesquisa: ${filters.q}` : '', type: publicationTypes[filters.type], status: publicationStatuses[filters.status],
    categoryId: references.categories.find(({ id }) => id === filters.categoryId)?.name,
    communityId: references.options.communities.find(({ id }) => id === filters.communityId)?.name,
    author: filters.author ? `Autor: ${filters.author}` : '', from: filters.from ? `Desde ${filters.from}` : '',
    to: filters.to ? `Até ${filters.to}` : '', sort: sortChoices.find(([key]) => key === filters.sort)?.[1],
  };
  const columns = [
    { key: 'title', label: 'Publicação', render: (item) => <div className="publication-record"><strong>{item.title}</strong>
      <small>{[publicationTypes[item.type], item.category?.name, item.community?.name, item.pinned && 'Fixada'].filter(Boolean).join(' · ')}</small></div> },
    { key: 'status', label: 'Status', render: (item) => <span className={`admin-status admin-status--${item.status === 'PUBLISHED' ? 'approved' : 'neutral'}`}>{publicationStatuses[item.status]}</span> },
    { key: 'author', label: 'Autor', render: (item) => item.authorName || '—' },
    { key: 'date', label: 'Datas', render: (item) => <div className="publication-record">
      {item.publishAt && item.status !== 'DRAFT' && <span>{item.status === 'SCHEDULED' ? 'Agendada' : ['PUBLISHED', 'EXPIRED'].includes(item.status) ? 'Publicada' : 'Data editorial'} em {displayDate(item.publishAt)}</span>}
      <small>Atualizada em {displayDate(item.updatedAt)}</small></div> },
    { key: 'actions', label: 'Ações', align: 'actions', render: (item) => <RowActions item={item} busy={busy} administrator={administrator}
      onEdit={() => openEditor(item.id)} onPreview={() => openEditor(item.id, true)}
      onAction={(choice) => { setError(''); setConfirm({ item, choice }); }} /> },
  ];

  if (isEditor) return <>
    {references.error && <div className="admin-list-error"><p role="alert">Não foi possível carregar categorias e vínculos. {references.error}</p><button type="button" className="button button--ghost" onClick={refresh}>Recarregar opções</button></div>}
    {!isNew && !editorItem ? <section className="admin-panel publication-page-state">
      <button type="button" className="button button--ghost" onClick={closeEditor}>Voltar às publicações</button>
      <AdminListFeedback loading={editorResource?.id !== editorId || !editorResource.error} loadingText="Carregando publicação…" error={editorResource?.id === editorId && editorResource.error} onRetry={() => { setEditorResource(null); setEditorRetry((count) => count + 1); }} />
    </section> : <Suspense fallback={<p className="publication-page-state" role="status">Abrindo editor…</p>}>
      <PublicationEditor key={editorId || 'new'} item={isNew ? null : editorItem} token={token} categories={references.categories} options={references.options} busy={busy} error={error}
        onSave={save} onAutosave={editorId ? autosave : undefined} onClose={closeEditor} initialPreview={Boolean(editorId && previewId === editorId)} />
    </Suspense>}
  </>;

  return <>
    {feedback && <Toast message={feedback} onDismiss={() => setFeedback('')} />}
    {!categoryManager && !confirm && error && <p className="alert alert--error" role="alert">{error}</p>}
    {references.error && <div className="admin-list-error"><p role="alert">Não foi possível carregar categorias e vínculos. {references.error}</p><button type="button" className="button button--ghost" onClick={refresh}>Recarregar opções</button></div>}
    <section className="publication-manager" aria-labelledby="publication-list-heading">
      <header className="publication-manager__heading">
        <div><h1 id="publication-list-heading">Publicações</h1><p>Notícias e avisos da vida paroquial.</p></div>
        <div className="publication-manager__actions">
          <button type="button" className="button button--ghost" disabled={busy} onClick={() => { setError(''); setCategoryManager(true); }}>Categorias</button>
          <button type="button" className="button button--primary" disabled={busy} onClick={() => openEditor()}><Icon name="plus" size={16} />Nova publicação</button>
        </div>
      </header>
      <div className="admin-panel admin-operation-section publication-index">
        <div className="publication-status-filter" role="group" aria-label="Filtrar por status">
          {statuses.map(([id, label]) => <button key={id} type="button" aria-pressed={filters.status === id} onClick={() => { setAdvanced(null); setFilter('status', id); }}>{label}</button>)}
        </div>
        <div className="publication-toolbar">
          <div className="publication-search">
            <Icon name="search" size={16} />
            <input type="search" aria-label="Pesquisar publicações" placeholder="Buscar por título, subtítulo ou resumo" maxLength={100} value={query} onChange={(event) => setQuery(event.target.value)} />
            {query && <button type="button" aria-label="Limpar pesquisa" onClick={() => { setQuery(''); setFilter('q', ''); }}>×</button>}
          </div>
          <FilterSelect label="Tipo" value={filters.type} onChange={(value) => setFilter('type', value)} items={Object.entries(publicationTypes)} blank="Todos os tipos" />
          <FilterSelect label="Ordenação" value={filters.sort} onChange={(value) => setFilter('sort', value)} items={sortChoices} blank="Mais recentes" />
          <button ref={filtersButton} type="button" className="button button--ghost" aria-expanded={Boolean(advanced)} aria-controls="publication-advanced" onClick={showAdvanced}>Filtros</button>
        </div>
        <div id="publication-advanced" hidden={!advanced}>
          {advanced && <form className="publication-advanced" onSubmit={applyAdvanced} onKeyDown={(event) => { if (event.key === 'Escape') closeAdvanced(); }}>
            <label className="field"><span>Filtrar por autor</span><input type="search" maxLength={120} value={advanced.author} onChange={(event) => setAdvanced({ ...advanced, author: event.target.value })} /></label>
            <FilterSelect label="Categoria" value={advanced.categoryId} onChange={(value) => setAdvanced({ ...advanced, categoryId: value })} items={references.categories.map(({ id, name }) => [id, name])} blank="Todas as categorias" />
            <FilterSelect label="Comunidade" value={advanced.communityId} onChange={(value) => setAdvanced({ ...advanced, communityId: value })} items={references.options.communities.map(({ id, name }) => [id, name])} blank="Todas as comunidades" />
            <FilterSelect label="Status adicionais" value={advanced.status} onChange={(value) => setAdvanced({ ...advanced, status: value })} items={additionalStatuses} blank="Sem status adicional" />
            <label className="field"><span>Publicação desde</span><input type="date" value={advanced.from} max={advanced.to || undefined} onChange={(event) => setAdvanced({ ...advanced, from: event.target.value })} /></label>
            <label className="field"><span>Publicação até</span><input type="date" value={advanced.to} min={advanced.from || undefined} onChange={(event) => setAdvanced({ ...advanced, to: event.target.value })} /></label>
            <div className="publication-manager__actions"><button type="button" className="button button--ghost" onClick={closeAdvanced}>Fechar filtros</button><button type="submit" className="button button--primary">Aplicar filtros</button></div>
          </form>}
        </div>
        {(filtered || data) && <div className="publication-results">
          {data && <p className="admin-count" role="status">{data.total} {data.total === 1 ? 'publicação' : 'publicações'}</p>}
          {filtered && <div className="publication-filter-chips" role="group" aria-label="Filtros ativos">
            {Object.entries(filters).filter(([, value]) => value).map(([name, value]) => <button key={name} type="button" className="publication-filter-chip"
              aria-label={`Remover filtro ${chipLabels[name] || value}`} onClick={() => { if (name === 'q') setQuery(''); setFilter(name, ''); }}>{chipLabels[name] || value} <span aria-hidden="true">×</span></button>)}
            <button type="button" className="publication-clear" onClick={resetFilters}>Limpar filtros</button>
          </div>}
        </div>}
        <AdminListFeedback loading={loading} loadingText="Carregando publicações…" error={!loading && resource.error} onRetry={refresh}>
          {data?.total === 0 && <h2>{filtered ? 'Nenhuma publicação corresponde aos filtros' : 'Nenhuma publicação cadastrada'}</h2>}
        </AdminListFeedback>
        {data?.items.length > 0 && <>
          <AdminTable label="Lista de publicações" columns={columns} items={data.items} />
          <AdminPagination label="Paginação de publicações" page={page} totalPages={data.pages ?? data.totalPages} total={data.total} onPageChange={setPage} busy={busy} />
        </>}
      </div>
    </section>
    {categoryManager && <CategoryManager categories={references.categories} error={error} busy={busy} onClose={() => setCategoryManager(false)}
      onSave={(id, body, done) => run(id ? `${categoriesPath}/${id}` : categoriesPath, id ? 'PATCH' : 'POST', body, () => { done(); setFeedback(id ? 'Categoria atualizada.' : 'Categoria criada.'); refresh(); })} />}
    {confirm && <ConfirmDialog title={`${actionNames[confirm.choice]} publicação`} action={actionNames[confirm.choice]} danger={['ARCHIVED', 'DELETE'].includes(confirm.choice)} busy={busy} onConfirm={performAction} onCancel={() => setConfirm(null)}>
      <p><strong>{confirm.item.title}</strong></p>
      {confirm.choice === 'DELETE' && <p>A exclusão é permanente.</p>}
      {error && <p className="alert alert--error" role="alert">{error}</p>}
    </ConfirmDialog>}
  </>;
}
