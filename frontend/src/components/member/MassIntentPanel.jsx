import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest, authHeaders } from '../../lib/api';
import { localDateTime } from '../../lib/format';


export default function MassIntentPanel({ token, user, onOpenRequests, onCreated }) {
  const [options, setOptions] = useState({ categories: [], events: [], communities: [] });
  const [notifications, setNotifications] = useState([]);
  const [communityId, setCommunityId] = useState('');
  const [form, setForm] = useState({ categoryId: '', eventId: '', personNames: '', description: '', observations: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const headers = authHeaders(token);
      const [nextOptions, nextNotifications] = await Promise.all([
        apiRequest('/member/mass-intentions/options', { headers }),
        apiRequest('/member/notifications', { headers }),
      ]);
      setOptions(nextOptions); setNotifications(nextNotifications);
      setForm((current) => ({ ...current, categoryId: current.categoryId || nextOptions.categories[0]?.id || '' }));
    } catch (failure) { setError(failure.message); } finally { setLoading(false); }
  }, [token]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const events = useMemo(() => options.events.filter((event) => !communityId || event.communityId === communityId), [options.events, communityId]);
  const update = ({ target: { name, value } }) => setForm((current) => ({ ...current, [name]: value }));
  const submit = async (event) => {
    event.preventDefault(); if (saving) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await apiRequest('/member/mass-intentions', { method: 'POST', timeoutMs: 35000, headers: { ...authHeaders(token), 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      setForm((current) => ({ ...current, eventId: '', personNames: '', description: '', observations: '' }));
      setNotice('Sua solicitação foi registrada. A secretaria fará a análise da celebração.');
      onCreated?.();
      await load();
    } catch (failure) { setError(failure.message); } finally { setSaving(false); }
  };
  return <section className="member-intentions" aria-labelledby="member-intentions-title">
    <div className="member-intentions__heading"><div><h2 id="member-intentions-title">Intenções de Missa</h2><p>Solicite uma intenção para uma celebração disponível na agenda paroquial.</p></div><button className="button button--ghost" type="button" onClick={() => { void load(); }} disabled={loading || saving}>Atualizar</button></div>
    {error && <p className="alert alert--error" role="alert">{error}</p>}
    {notice && <p className="alert agenda-success" role="status">{notice}</p>}
    <form className="member-intentions__form stack-form" onSubmit={submit}>
      <label className="field"><span>Solicitante</span><input value={user.nome} readOnly aria-readonly="true" /></label>
      <label className="field"><span>Tipo de intenção</span><select name="categoryId" value={form.categoryId} onChange={update} required disabled={loading || saving || !options.categories.length}><option value="" disabled>Selecione uma categoria</option>{options.categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>{!loading && !error && !options.categories.length && <small className="field-help">Nenhuma categoria está disponível no momento. A secretaria pode cadastrar categorias no painel.</small>}</label>
      <label className="field"><span>Comunidade da celebração</span><select value={communityId} onChange={(event) => { setCommunityId(event.target.value); setForm((current) => ({ ...current, eventId: '' })); }} disabled={loading || saving}><option value="">Todas as comunidades</option>{options.communities.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <label className="field"><span>Data e horário da celebração</span><select name="eventId" value={form.eventId} onChange={update} required disabled={loading || saving}><option value="" disabled>Selecione uma celebração disponível</option>{events.map((item) => <option value={item.id} key={item.id}>{localDateTime(item.startsAt)} — {item.title}{item.community?.name ? ` · ${item.community.name}` : ''}</option>)}</select>{!loading && !events.length && <small className="field-help">Não há celebrações disponíveis para novas intenções neste filtro.</small>}</label>
      <label className="field"><span>Pessoa ou pessoas da intenção</span><input name="personNames" minLength="2" maxLength="500" required value={form.personNames} onChange={update} placeholder="Ex.: Maria da Silva e família" disabled={saving} /></label>
      <label className="field"><span>Descrição da intenção <small>(opcional)</small></span><textarea name="description" maxLength="4000" rows="4" value={form.description} onChange={update} disabled={saving} placeholder="Se desejar, acrescente detalhes sobre a intenção." /></label>
      <label className="field"><span>Observações adicionais <small>(opcional)</small></span><textarea name="observations" maxLength="1000" rows="3" value={form.observations} onChange={update} disabled={saving} /></label>
      <button className="button button--primary" disabled={saving || loading || !events.length || !options.categories.length}>{saving ? 'Enviando…' : 'Solicitar intenção'}</button>
    </form>
    <div className="member-intentions__history"><h3>Acompanhe depois do envio</h3>{!loading && notifications.length > 0 && <div className="member-intentions__notifications" aria-label="Notificações recentes"><strong>Atualizações recentes</strong>{notifications.slice(0, 3).map((item) => <p key={item.id}>{item.message}</p>)}</div>}<p>Depois de enviar, acompanhe o protocolo, o status e o histórico na central de solicitações.</p><button type="button" className="button button--ghost" onClick={onOpenRequests}>Abrir Minhas solicitações</button></div>
  </section>;
}
