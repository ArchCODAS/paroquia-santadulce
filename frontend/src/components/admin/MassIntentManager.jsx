import { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { apiRequest, authHeaders } from '../../lib/api';
import { localDateTime } from '../../lib/format';
import AdminTable from './AdminTable';
import MassIntentPrintSheet from './MassIntentPrintSheet';
import './admin-mass-intentions.css';

const statusLabels = { PENDING: 'Pendente', UNDER_REVIEW: 'Em análise', CONFIRMED: 'Confirmada', CELEBRATED: 'Celebrada', REFUSED: 'Recusada', CANCELLED: 'Cancelada' };
const transitions = { PENDING: ['UNDER_REVIEW', 'CONFIRMED', 'REFUSED', 'CANCELLED'], UNDER_REVIEW: ['CONFIRMED', 'REFUSED', 'CANCELLED'], CONFIRMED: ['CELEBRATED', 'CANCELLED'], CELEBRATED: [], REFUSED: [], CANCELLED: [] };

export default function MassIntentManager({ token }) {
  const [items, setItems] = useState([]); const [options, setOptions] = useState({ categories: [], events: [], communities: [] });
  const [filters, setFilters] = useState({ q: '', status: '', categoryId: '', communityId: '' }); const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [categoryName, setCategoryName] = useState('');
  const [printOpen, setPrintOpen] = useState(false); const [printEvent, setPrintEvent] = useState(''); const [printing, setPrinting] = useState(false); const [printItems, setPrintItems] = useState(null);
  const load = useCallback(async () => { setLoading(true); setError(''); try { const headers = authHeaders(token); const [list, opts] = await Promise.all([apiRequest(`/admin/mass-intentions?${new URLSearchParams(filters)}`, { headers }), apiRequest('/admin/mass-intentions/options', { headers })]); setItems(list.items); setOptions(opts); } catch (failure) { setError(failure.message); } finally { setLoading(false); } }, [token, filters]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  useEffect(() => {
    const clearPrintSheet = () => setPrintItems(null);
    window.addEventListener('afterprint', clearPrintSheet);
    return () => window.removeEventListener('afterprint', clearPrintSheet);
  }, []);
  const filter = ({ target: { name, value } }) => setFilters((current) => ({ ...current, [name]: value }));
  const save = async (event) => { event.preventDefault(); if (!selected || saving) return; setSaving(true); setError(''); try { const body = selected.new ? { requesterEmail: selected.requesterEmail, requesterName: selected.requesterName, categoryId: selected.categoryId, eventId: selected.eventId, personNames: selected.personNames, description: selected.description, observations: selected.observations, status: 'CONFIRMED' } : { status: selected.nextStatus || undefined, secretaryNotes: selected.secretaryNotes, eventId: selected.eventId, changeReason: selected.changeReason }; await apiRequest(selected.new ? '/admin/mass-intentions' : `/admin/mass-intentions/${selected.id}`, { method: selected.new ? 'POST' : 'PATCH', headers: { ...authHeaders(token), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); setSelected(null); setNotice(selected.new ? 'Intenção presencial cadastrada.' : 'Intenção atualizada.'); await load(); } catch (failure) { setError(failure.message); } finally { setSaving(false); } };
  const columns = useMemo(() => [
    { key: 'protocol', label: 'Protocolo', render: (item) => <strong>{item.protocol}</strong> },
    { key: 'requester', label: 'Fiel', render: (item) => <>{item.requester?.nome || item.requesterName || 'Não informado'}<small className="admin-secondary-text">{item.personNames}</small></> },
    { key: 'celebration', label: 'Celebração', render: (item) => <>{item.event ? <time dateTime={item.event.startsAt}>{localDateTime(item.event.startsAt)} · {item.event.title}</time> : '—'}<small className="admin-secondary-text">{item.celebrationCommunity?.name || 'Local não definido'}</small></> },
    { key: 'category', label: 'Categoria', render: (item) => item.category.name },
    { key: 'status', label: 'Status', render: (item) => <span className={`admin-status admin-status--${item.status === 'CONFIRMED' || item.status === 'CELEBRATED' ? 'approved' : item.status === 'REFUSED' || item.status === 'CANCELLED' ? 'danger' : 'neutral'}`}>{statusLabels[item.status]}</span> },
    { key: 'actions', label: 'Ações', align: 'actions', render: (item) => <button className="admin-row-button" type="button" onClick={async () => { try { const data = await apiRequest(`/admin/mass-intentions/${item.id}`, { headers: authHeaders(token) }); setSelected({ ...data.intent, eventId: data.intent.event?.id || '', nextStatus: '', secretaryNotes: data.intent.secretaryNotes || '', changeReason: '' }); } catch (failure) { setError(failure.message); } }}>Gerenciar</button> },
  ], [token]);
  const print = async () => {
    if (printing) return;
    setPrinting(true); setError('');
    try {
      const query = new URLSearchParams({ q: filters.q, categoryId: filters.categoryId, communityId: filters.communityId, status: 'CONFIRMED', limit: '100' });
      if (printEvent) query.set('eventId', printEvent);
      const all = [];
      let page = 1;
      let totalPages = 1;
      do {
        query.set('page', String(page));
        const result = await apiRequest(`/admin/mass-intentions?${query}`, { headers: authHeaders(token) });
        all.push(...result.items);
        totalPages = result.totalPages;
        page += 1;
      } while (page <= totalPages);
      if (!all.length) { setError('Não há intenções confirmadas para imprimir com esta seleção.'); return; }
      flushSync(() => { setPrintItems(all); setPrintOpen(false); });
      window.print();
    } catch (failure) { setError(failure.message); }
    finally { setPrinting(false); }
  };
  const createCategory = async (event) => { event.preventDefault(); if (!categoryName.trim() || saving) return; setSaving(true); try { await apiRequest('/admin/mass-intentions/categories', { method: 'POST', headers: { ...authHeaders(token), 'Content-Type': 'application/json' }, body: JSON.stringify({ name: categoryName }) }); setCategoryName(''); setNotice('Categoria criada.'); await load(); } catch (failure) { setError(failure.message); } finally { setSaving(false); } };
  const toggleCategory = async (category) => { if (saving) return; setSaving(true); try { await apiRequest(`/admin/mass-intentions/categories/${category.id}`, { method: 'PATCH', headers: { ...authHeaders(token), 'Content-Type': 'application/json' }, body: JSON.stringify({ name: category.name, active: !category.active }) }); await load(); } catch (failure) { setError(failure.message); } finally { setSaving(false); } };
  return <section className="admin-panel admin-intentions" aria-labelledby="admin-intentions-title">
    <div className="admin-panel__head"><div><h2 id="admin-intentions-title">Intenções de Missa</h2><p className="admin-count">{items.length} solicitações carregadas</p></div><div className="admin-titlebar__actions"><button type="button" className="button button--primary" onClick={() => setSelected({ new: true, requesterEmail: '', requesterName: '', categoryId: options.categories[0]?.id || '', eventId: options.events[0]?.id || '', personNames: '', description: '', observations: '' })}>Nova intenção presencial</button><button type="button" className="button button--ghost" onClick={() => { setPrintOpen(!printOpen); setError(''); }} aria-expanded={printOpen}>Imprimir intenções</button><button type="button" className="button button--ghost" onClick={() => { void load(); }} disabled={loading}>Atualizar</button></div></div>
    {printOpen && <div className="admin-intentions__print-options">
      <p>A impressão inclui apenas intenções confirmadas, respeitando a busca, a categoria e a comunidade selecionadas.</p>
      <label className="field"><span>Celebração</span><select value={printEvent} onChange={(event) => setPrintEvent(event.target.value)}>
        <option value="">Todas as celebrações</option>
        {options.events.map((event) => <option key={event.id} value={event.id}>{localDateTime(event.startsAt)} · {event.title}</option>)}
      </select></label>
      <button type="button" className="button button--primary" disabled={printing || loading} onClick={() => { void print(); }}>{printing ? 'Preparando…' : 'Abrir impressão / PDF'}</button>
      <button type="button" className="button button--ghost" onClick={() => setPrintOpen(false)}>Fechar</button>
    </div>}
    {error && <p className="alert alert--error" role="alert">{error}</p>}{notice && <p className="alert agenda-success" role="status">{notice}</p>}
    <div className="admin-filters admin-intentions__filters"><label className="field"><span>Buscar fiel ou protocolo</span><input name="q" type="search" value={filters.q} onChange={filter} placeholder="Nome ou INT-…" /></label><label className="field"><span>Status</span><select name="status" value={filters.status} onChange={filter}><option value="">Todos</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="field"><span>Categoria</span><select name="categoryId" value={filters.categoryId} onChange={filter}><option value="">Todas</option>{options.categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label className="field"><span>Comunidade</span><select name="communityId" value={filters.communityId} onChange={filter}><option value="">Todas</option>{options.communities.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><button className="button button--ghost" type="button" onClick={() => { setFilters({ q: '', status: '', categoryId: '', communityId: '' }); }}>Limpar filtros</button></div>
    {loading ? <p className="admin-panel__message" role="status">Carregando intenções…</p> : items.length ? <AdminTable label="Solicitações de intenções" columns={columns} items={items} /> : <div className="admin-empty"><h3>Nenhuma intenção encontrada</h3><p>Ajuste os filtros ou aguarde novas solicitações.</p></div>}
    {printItems && <MassIntentPrintSheet items={printItems} />}
    <section className="admin-intentions__categories" aria-labelledby="intent-categories-title"><h3 id="intent-categories-title">Categorias disponíveis</h3><form onSubmit={createCategory}><label className="field"><span>Nova categoria</span><input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Nome da categoria" maxLength="100" /></label><button className="button button--ghost" disabled={saving}>Adicionar</button></form><ul>{options.categories.map((category) => <li key={category.id}><span>{category.name}</span><button type="button" className="admin-row-button" onClick={() => toggleCategory(category)} disabled={saving}>{category.active ? 'Desativar' : 'Ativar'}</button></li>)}</ul></section>
    {selected && <div className="admin-intentions__drawer" role="dialog" aria-modal="true" aria-labelledby="intent-detail-title"><div className="admin-intentions__drawer-body"><div className="admin-panel__head"><div><h3 id="intent-detail-title">{selected.new ? 'Nova intenção presencial' : selected.protocol}</h3>{!selected.new && <p>{selected.requester?.nome || selected.requesterName || 'Solicitante não informado'} · {selected.category.name}</p>}</div><button className="button button--ghost" type="button" onClick={() => setSelected(null)}>Fechar</button></div>{!selected.new && <><p><strong>Intenção:</strong> {selected.personNames}</p><p>{selected.description}</p></>}<form className="stack-form" onSubmit={save}>{selected.new && <><label className="field"><span>Nome do solicitante <small>(opcional)</small></span><input maxLength={191} value={selected.requesterName} onChange={(event) => setSelected((current) => ({ ...current, requesterName: event.target.value }))} /></label><label className="field"><span>E-mail do fiel cadastrado <small>(opcional)</small></span><input type="email" value={selected.requesterEmail} onChange={(event) => setSelected((current) => ({ ...current, requesterEmail: event.target.value }))} /></label><label className="field"><span>Categoria</span><select required value={selected.categoryId} onChange={(event) => setSelected((current) => ({ ...current, categoryId: event.target.value }))}>{options.categories.filter((item) => item.active).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label className="field"><span>Pessoa ou pessoas</span><input required minLength="2" value={selected.personNames} onChange={(event) => setSelected((current) => ({ ...current, personNames: event.target.value }))} /></label><label className="field"><span>Descrição <small>(opcional)</small></span><textarea maxLength={4000} rows="4" value={selected.description} onChange={(event) => setSelected((current) => ({ ...current, description: event.target.value }))} /></label><label className="field"><span>Observações</span><textarea rows="3" value={selected.observations} onChange={(event) => setSelected((current) => ({ ...current, observations: event.target.value }))} /></label></>}{!selected.new && <><label className="field"><span>Próximo status</span><select value={selected.nextStatus} onChange={(event) => setSelected((current) => ({ ...current, nextStatus: event.target.value }))}><option value="">Manter status ({statusLabels[selected.status]})</option>{transitions[selected.status].map((value) => <option value={value} key={value}>{statusLabels[value]}</option>)}</select></label></>}<label className="field"><span>Celebração</span><select required value={selected.eventId || ''} onChange={(event) => setSelected((current) => ({ ...current, eventId: event.target.value }))}>{options.events.map((event) => <option value={event.id} key={event.id}>{localDateTime(event.startsAt)} · {event.title}</option>)}</select></label>{!selected.new && <><label className="field"><span>Observações da secretaria</span><textarea rows="4" maxLength="2000" value={selected.secretaryNotes} onChange={(event) => setSelected((current) => ({ ...current, secretaryNotes: event.target.value }))} /></label><label className="field"><span>Justificativa para mudança</span><textarea rows="3" maxLength="2000" value={selected.changeReason} onChange={(event) => setSelected((current) => ({ ...current, changeReason: event.target.value }))} /></label></>}<button className="button button--primary" disabled={saving}>{saving ? 'Salvando…' : selected.new ? 'Cadastrar intenção' : 'Salvar alterações'}</button></form>{selected.history?.length > 0 && <div><h4>Histórico</h4><ul>{selected.history.map((entry) => <li key={entry.id}>{statusLabels[entry.toStatus]} — {entry.note || 'Sem observação'}</li>)}</ul></div>}</div></div>}
  </section>;
}
