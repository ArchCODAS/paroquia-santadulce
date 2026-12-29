import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest, authHeaders } from '../../lib/api';
import { localDate, localDateTime } from '../../lib/format';

const tabs = [
  { value: 'ALL', label: 'Todas' },
  { value: 'COMMUNITY', label: 'Comunidades' },
  { value: 'MASS_INTENT', label: 'Intenções de Missa' },
];
const statusOptions = [
  ['', 'Todos os status'], ['PENDING', 'Pendente'], ['UNDER_REVIEW', 'Em análise'], ['APPROVED', 'Aprovada'],
  ['CONFIRMED', 'Confirmada'], ['CELEBRATED', 'Celebrada'], ['REFUSED', 'Recusada'], ['CANCELLED', 'Cancelada'],
];

function statusClass(status) { return `member-request-status member-request-status--${String(status || '').toLowerCase()}`; }

export default function MemberRequests({ token, onRequestCreated }) {
  const [type, setType] = useState('ALL');
  const [status, setStatus] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [membership, setMembership] = useState(null);
  const [communities, setCommunities] = useState([]);
  const [communityFormOpen, setCommunityFormOpen] = useState(false);
  const [toCommunityId, setToCommunityId] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const query = new URLSearchParams({ type, limit: '100' });
      if (status) query.set('status', status);
      const headers = authHeaders(token);
      const [response, current, options] = await Promise.all([
        apiRequest(`/member/requests?${query}`, { headers }),
        apiRequest('/member/community', { headers }),
        apiRequest('/communities/registration-options', { headers }),
      ]);
      setItems(response.items || []); setMembership(current); setCommunities(options || []);
    } catch (failure) { setError(failure.message); }
    finally { setLoading(false); }
  }, [token, type, status]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const openDetail = async (item) => {
    setDetailError(''); setDetailLoading(true); setSelected({ ...item, loading: true });
    try {
      const detail = await apiRequest(`/member/requests/${item.type === 'COMMUNITY_TRANSFER' ? 'COMMUNITY' : 'MASS_INTENT'}/${item.sourceId}`, { headers: authHeaders(token) });
      setSelected({ ...item, ...detail.request, details: detail.details, history: detail.history, loading: false });
    } catch (failure) { setDetailError(failure.message); setSelected({ ...item, loading: false }); }
    finally { setDetailLoading(false); }
  };

  const cancel = async (item) => {
    if (saving || !window.confirm('Cancelar esta solicitação?')) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const path = item.type === 'COMMUNITY_TRANSFER' ? `/member/requests/community/${item.sourceId}/cancel` : `/member/mass-intentions/${item.sourceId}/cancel`;
      await apiRequest(path, { method: 'PATCH', headers: authHeaders(token) });
      setNotice('Solicitação cancelada.'); setSelected(null); await load(); onRequestCreated?.();
    } catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  };

  const submitCommunity = async (event) => {
    event.preventDefault(); if (saving || !toCommunityId) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await apiRequest('/member/community-transfer', { method: 'POST', headers: { ...authHeaders(token), 'Content-Type': 'application/json' }, body: JSON.stringify({ toCommunityId, reason }) });
      setNotice('Solicitação de comunidade enviada para análise.'); setToCommunityId(''); setReason(''); setCommunityFormOpen(false); await load(); onRequestCreated?.();
    } catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  };

  const emptyText = useMemo(() => type === 'COMMUNITY' ? 'Você ainda não enviou solicitações de comunidade.' : type === 'MASS_INTENT' ? 'Você ainda não enviou intenções de Missa.' : 'Você ainda não possui solicitações.', [type]);

  return <section className="member-requests" aria-labelledby="member-requests-title">
    <div className="member-section-heading"><div><p className="member-eyebrow">Acompanhamento</p><h2 id="member-requests-title">Minhas solicitações</h2><p>Acompanhe pedidos enviados à secretaria em um só lugar.</p></div><button type="button" className="button button--ghost" onClick={() => { void load(); }} disabled={loading}>Atualizar</button></div>
    <div className="member-request-tabs" role="tablist" aria-label="Tipos de solicitação">
      {tabs.map((tab) => <button key={tab.value} type="button" role="tab" aria-selected={type === tab.value} className={type === tab.value ? 'is-active' : ''} onClick={() => setType(tab.value)}>{tab.label}</button>)}
    </div>
    <div className="member-request-filters"><label className="field"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}>{statusOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><span className="member-request-count">{loading ? 'Carregando…' : `${items.length} ${items.length === 1 ? 'solicitação' : 'solicitações'}`}</span><button type="button" className="button button--ghost" disabled={Boolean(membership?.pendingTransfer)} onClick={() => setCommunityFormOpen((open) => !open)}>{membership?.pendingTransfer ? 'Pedido de comunidade em análise' : membership?.community ? 'Solicitar alteração' : 'Solicitar vínculo'}</button></div>
    {communityFormOpen && !membership?.pendingTransfer && <form className="member-request-community-form stack-form" onSubmit={submitCommunity}><p className="member-eyebrow">Comunidade de origem</p><p>{membership?.community ? <>Vínculo atual: <strong>{membership.community.name}</strong>.</> : 'Escolha a comunidade à qual deseja solicitar vínculo.'}</p><label className="field"><span>Nova comunidade</span><select required value={toCommunityId} onChange={(event) => setToCommunityId(event.target.value)} disabled={saving}><option value="" disabled>Selecione uma comunidade</option>{communities.filter((item) => item.id !== membership?.community?.id).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label className="field"><span>Justificativa <small>(opcional)</small></span><textarea maxLength="1000" rows="3" value={reason} onChange={(event) => setReason(event.target.value)} disabled={saving} /></label><button className="button button--primary" type="submit" disabled={saving}>{saving ? 'Enviando…' : 'Enviar solicitação'}</button></form>}
    {notice && <p className="alert agenda-success" role="status">{notice}</p>}
    {error && <p className="alert alert--error" role="alert">{error}</p>}
    {loading && <div className="member-request-list" role="status"><div className="member-request-skeleton" /><div className="member-request-skeleton" /></div>}
    {!loading && !items.length && <div className="member-request-empty"><h3>{emptyText}</h3><p>Quando você enviar um pedido, ele aparecerá aqui com seu protocolo e histórico.</p></div>}
    {!loading && items.length > 0 && <div className="member-request-list">{items.map((item) => <article className="member-request-row" key={`${item.type}-${item.id}`}>
      <div className="member-request-row__main"><div className="member-request-row__heading"><span className="member-request-type">{item.typeLabel}</span><span className={statusClass(item.status)}>{item.statusLabel}</span></div><h3>{item.title}</h3><p>{item.summary}</p><small>{item.protocol} · enviado em {localDate(item.submittedAt)}</small></div>
      <div className="member-request-row__meta"><span>Atualizado {localDate(item.updatedAt)}</span><button type="button" className="text-button" onClick={() => { void openDetail(item); }}>Ver detalhes</button></div>
    </article>)}</div>}
    {selected && <div className="member-request-dialog" role="dialog" aria-modal="true" aria-labelledby="member-request-detail-title"><button type="button" className="member-request-dialog__backdrop" aria-label="Fechar detalhes" onClick={() => setSelected(null)} /><section className="member-request-dialog__panel"><div className="member-request-dialog__header"><div><p className="member-eyebrow">{selected.typeLabel}</p><h2 id="member-request-detail-title">{selected.title}</h2></div><button type="button" className="icon-button" aria-label="Fechar detalhes" onClick={() => setSelected(null)}>×</button></div>{detailLoading && <p role="status">Carregando detalhes…</p>}{detailError && <p className="alert alert--error" role="alert">{detailError}</p>}{!detailLoading && !detailError && <><div className="member-request-detail__summary"><span className={statusClass(selected.status)}>{selected.statusLabel}</span><strong>{selected.protocol}</strong><p>{selected.summary}</p>{selected.event && <p><b>Celebração:</b> {selected.event.title} em {localDateTime(selected.event.startsAt)}</p>}{selected.celebrationCommunity && <p><b>Comunidade:</b> {selected.celebrationCommunity.name}</p>}{selected.fromCommunity && <p><b>Comunidade atual:</b> {selected.fromCommunity.name}</p>}{selected.toCommunity && <p><b>Comunidade solicitada:</b> {selected.toCommunity.name}</p>}{selected.details?.description && <p><b>Descrição:</b> {selected.details.description}</p>}</div><ol className="member-request-timeline" aria-label="Histórico da solicitação">{(selected.history || []).map((entry, index) => <li key={`${entry.at}-${index}`}><span className={statusClass(entry.status)}>{entry.statusLabel}</span><time dateTime={entry.at}>{localDateTime(entry.at)}</time>{entry.note && <p>{entry.note}</p>}</li>)}</ol>{(selected.status === 'PENDING') && <button type="button" className="button button--danger" disabled={saving} onClick={() => { void cancel(selected); }}>{saving ? 'Cancelando…' : 'Cancelar solicitação'}</button>}</>}</section></div>}
  </section>;
}
