import { useCallback, useEffect, useState } from 'react';
import { apiRequest, authHeaders, notifySessionEnd } from '../../lib/api';
import { localDate, localDateTime, money } from '../../lib/format';
import PasswordChange from '../PasswordChange';
import TitheForm from '../TitheForm';
import MassIntentPanel from './MassIntentPanel';
import MemberRequests from './MemberRequests';
import ConfirmDialog from '../ui/ConfirmDialog';
import Icon from '../ui/Icon';
import './MemberPortal.css';

const donationLabels = { TITHE: 'Dízimo', DONATION: 'Doação' };
const donationStatus = { APPROVED: 'Confirmada', PENDING: 'Pendente', CANCELLED: 'Cancelada', REFUSED: 'Recusada' };
const navItems = [
  { id: 'overview', label: 'Visão geral', icon: 'home' },
  { id: 'contributions', label: 'Minhas contribuições', icon: 'heart' },
  { id: 'intentions', label: 'Intenções de Missa', icon: 'calendar' },
  { id: 'requests', label: 'Minhas solicitações', icon: 'clipboard' },
];
const profileFor = (user) => ({ nome: user.nome, email: user.email, telefone: user.telefone || '', receberComunicados: Boolean(user.receberComunicados) });

export default function MemberPortal({ token, user, onUserUpdate, onLogout, loggingOut }) {
  const [view, setView] = useState(() => window.sessionStorage.getItem('member_portal_view') || 'overview');
  const [overview, setOverview] = useState(null);
  const [donations, setDonations] = useState([]);
  const [titheStatus, setTitheStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [notice, setNotice] = useState('');
  const [profile, setProfile] = useState(() => profileFor(user));
  const [saving, setSaving] = useState(false);
  const [deletion, setDeletion] = useState(null);

  const loadOverview = useCallback(async () => {
    setLoading(true); setError('');
    try { const data = await apiRequest('/member/overview', { headers: authHeaders(token) }); setOverview(data); setProfile(profileFor(data.user)); return data; }
    catch (failure) { setError(failure.message); } finally { setLoading(false); }
  }, [token]);
  const loadContributions = useCallback(async () => {
    setHistoryLoading(true); setHistoryError('');
    try { const headers = authHeaders(token); const [history, tithe] = await Promise.all([apiRequest('/member/donations', { headers }), apiRequest('/member/tithe-status', { headers })]); setDonations(history); setTitheStatus(tithe); }
    catch (failure) { setHistoryError(failure.message); } finally { setHistoryLoading(false); }
  }, [token]);
  useEffect(() => { const timer = window.setTimeout(() => { void loadOverview(); void loadContributions(); }, 0); return () => window.clearTimeout(timer); }, [loadOverview, loadContributions]);

  const selectView = (next) => { setView(next); window.sessionStorage.setItem('member_portal_view', next); setNotice(''); setError(''); window.scrollTo({ top: 0, behavior: 'instant' }); };
  const logout = () => { window.sessionStorage.removeItem('member_portal_view'); onLogout(); };
  const save = async (event) => {
    event.preventDefault(); if (saving) return; setSaving(true); setError('');
    try { const data = await apiRequest('/me', { method: 'PATCH', headers: { ...authHeaders(token), 'Content-Type': 'application/json' }, body: JSON.stringify(profile) }); onUserUpdate(data.user); setOverview((current) => current ? { ...current, user: data.user } : current); setNotice('Perfil atualizado com sucesso.'); }
    catch (failure) { setError(failure.message); } finally { setSaving(false); }
  };
  const updateProfile = ({ target: { name, value, type, checked } }) => setProfile((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  const exportData = async () => {
    if (saving) return; setSaving(true); setError('');
    try { const data = await apiRequest('/me/export', { headers: authHeaders(token) }); const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); const link = document.createElement('a'); link.href = url; link.download = 'meus-dados.json'; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice('Cópia dos dados baixada.'); }
    catch (failure) { setError(failure.message); } finally { setSaving(false); }
  };
  const deleteAccount = async () => {
    if (saving) return; setSaving(true); setDeletion((current) => ({ ...current, error: '' }));
    try { await apiRequest('/me', { method: 'DELETE', headers: { 'Content-Type': 'application/json', ...authHeaders(token) }, body: JSON.stringify({ senha: deletion.password }) }); notifySessionEnd(token, 'Sua conta foi excluída.'); }
    catch (failure) { setDeletion((current) => ({ ...current, error: failure.message })); } finally { setSaving(false); }
  };
  const firstName = (overview?.user?.nome || user.nome).trim().split(/\s+/)[0];
  const currentCommunity = overview?.user?.community || user.community;
  const approved = donations.filter((item) => item.status === 'APPROVED');
  const total = approved.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
  const activeRequests = (overview?.requests || []).filter((item) => !['CANCELLED', 'REFUSED', 'CELEBRATED'].includes(item.status)).length;

  return <main className="member-portal" id="portal-main" tabIndex="-1"><div className="member-portal__layout">
    <aside className="member-sidebar" aria-label="Navegação do Portal do Fiel"><div className="member-sidebar__brand"><span className="member-sidebar__mark">SD</span><div><strong>Portal do fiel</strong><small>Santa Dulce dos Pobres</small></div></div><nav className="member-sidebar__nav" aria-label="Portal do fiel"><p>Portal do fiel</p>{navItems.map((item) => <button type="button" key={item.id} className={view === item.id ? 'is-active' : ''} aria-current={view === item.id ? 'page' : undefined} onClick={() => selectView(item.id)}><Icon name={item.icon} size={17} />{item.label}</button>)}</nav><nav className="member-sidebar__nav member-sidebar__account" aria-label="Minha conta"><p>Minha conta</p><button type="button" className={view === 'profile' ? 'is-active' : ''} aria-label="Editar perfil" onClick={() => selectView('profile')}><Icon name="user" size={17} />Meu perfil</button><button type="button" className={view === 'security' ? 'is-active' : ''} aria-label="Alterar senha" onClick={() => selectView('security')}><Icon name="lock" size={17} />Segurança da conta</button><button type="button" onClick={logout} disabled={loggingOut}><Icon name="logout" size={17} />{loggingOut ? 'Saindo…' : 'Sair'}</button></nav></aside>
    <section className="member-portal__content"><header className="member-portal__header"><div><p className="member-eyebrow">Área reservada</p><h1>Olá, {firstName}.</h1><p className="member-portal__community">{currentCommunity ? <>Comunidade de origem: <strong>{currentCommunity.name}</strong></> : 'Sua comunidade de origem ainda não foi confirmada.'}</p></div><div className="member-portal__header-actions"><button type="button" className="button button--ghost button--small" onClick={() => selectView('requests')}><Icon name="bell" size={16} />Notificações{overview?.notifications?.some((item) => !item.readAt) ? <span className="member-notification-dot" aria-label="notificações não lidas" /> : null}</button><button type="button" className="button button--ghost button--small" onClick={() => selectView('profile')}><Icon name="user" size={16} />Minha conta</button></div></header>
      {notice && <p className="alert agenda-success" role="status">{notice}</p>}{error && <p className="alert alert--error" role="alert">{error}</p>}{loading && <p className="member-loading" role="status">Carregando sua área…</p>}
      {!loading && view === 'overview' && <Overview overview={overview} activeRequests={activeRequests} donations={donations} selectView={selectView} />}
      {view === 'contributions' && <Contributions donations={donations} titheStatus={titheStatus} total={total} loading={historyLoading} error={historyError} retry={loadContributions} token={token} onRegistered={() => { void loadContributions(); void loadOverview(); }} />}
      {view === 'intentions' && <MassIntentPanel token={token} user={overview?.user || user} onOpenRequests={() => selectView('requests')} onCreated={() => { void loadOverview(); }} />}
      {view === 'requests' && <MemberRequests token={token} onRequestCreated={() => { void loadOverview().then((data) => { if (data?.user) onUserUpdate(data.user); }); }} />}
      {view === 'profile' && <Profile profile={profile} user={overview?.user || user} saving={saving} error={error} updateProfile={updateProfile} save={save} exportData={exportData} onRequestCommunity={() => selectView('requests')} onContribute={() => selectView('contributions')} onDelete={() => setDeletion({ password: '', error: '' })} />}
      {view === 'security' && <section className="member-simple-section"><p className="member-eyebrow">Minha conta</p><h2>Segurança da conta</h2><p>Atualize sua senha para manter o acesso protegido.</p><PasswordChange token={token} /></section>}
    </section>
  </div>{deletion && <ConfirmDialog title="Excluir minha conta" action="Excluir conta" danger busy={saving} onConfirm={deleteAccount} onCancel={() => setDeletion(null)}><p>Confirme com sua senha. Dados financeiros sujeitos a retenção legal podem ser preservados sem identificação direta.</p>{deletion.error && <p className="alert alert--error" role="alert">{deletion.error}</p>}<label className="field"><span>Senha atual</span><input type="password" autoComplete="current-password" required value={deletion.password} onChange={(event) => setDeletion((current) => ({ ...current, password: event.target.value }))} /></label></ConfirmDialog>}</main>;
}

function Overview({ overview, activeRequests, donations, selectView }) {
  return <div className="member-overview"><div className="member-overview__intro"><div><p className="member-eyebrow">Resumo da sua vida paroquial</p><h2>O que você precisa hoje?</h2></div><div className="member-quick-actions"><button className="button button--primary" type="button" onClick={() => selectView('contributions')}><Icon name="plus" size={16} />Registrar contribuição</button><button className="button button--ghost" type="button" onClick={() => selectView('intentions')}><Icon name="calendar" size={16} />Solicitar intenção</button></div></div><div className="member-overview__grid"><section className="member-overview__section member-overview__community"><p className="member-eyebrow">Comunidade de origem</p><h3>{overview?.user?.community?.name || 'Ainda não informada'}</h3><p>{overview?.user?.community ? 'Seu vínculo atual aparece também nos registros da secretaria.' : 'Solicite o vínculo pela central de solicitações.'}</p>{!overview?.user?.community && <button className="text-button" type="button" onClick={() => selectView('requests')}>Escolher comunidade</button>}</section><section className="member-overview__section"><div className="member-overview__section-heading"><h3>Solicitações em andamento</h3><button className="text-button" type="button" onClick={() => selectView('requests')}>Ver todas</button></div><strong className="member-overview__number">{activeRequests}</strong><p>pedidos aguardando acompanhamento</p></section><section className="member-overview__section"><div className="member-overview__section-heading"><h3>Minhas contribuições</h3><button className="text-button" type="button" onClick={() => selectView('contributions')}>Ver histórico</button></div>{donations.slice(0, 3).map((item) => <p className="member-overview__line" key={item.id}><span>{donationLabels[item.kind]}</span><strong>{money(item.amount)}</strong></p>)}{!donations.length && <p>Ainda não há contribuições</p>}</section></div><div className="member-overview__columns"><section className="member-overview__section"><div className="member-overview__section-heading"><h3>Próximas celebrações</h3></div>{(overview?.upcomingEvents || []).map((event) => <p className="member-overview__line" key={event.id}><span>{event.title}<small>{event.community?.name || 'Paróquia'}</small></span><strong>{localDateTime(event.startsAt)}</strong></p>)}{!overview?.upcomingEvents?.length && <p>Nenhuma celebração publicada para os próximos dias.</p>}</section><section className="member-overview__section"><div className="member-overview__section-heading"><h3>Notificações recentes</h3><button className="text-button" type="button" onClick={() => selectView('requests')}>Acompanhar</button></div>{(overview?.notifications || []).slice(0, 3).map((item) => <button className="member-overview__notification" type="button" key={item.id} onClick={() => selectView('requests')}>{item.message}</button>)}{!overview?.notifications?.length && <p>Você não tem novas notificações.</p>}</section></div></div>;
}

function Contributions({ donations, titheStatus, total, loading, error, retry, token, onRegistered }) {
  return <div className="member-contributions"><div className="member-section-heading"><div><p className="member-eyebrow">Transparência</p><h2>Minhas contribuições</h2><p>Consulte os registros enviados e o status da conferência.</p></div></div><div className="member-summary"><div><span>Dízimo deste mês</span><strong>{titheStatus?.currentMonthPaid ? 'Confirmado' : 'Aguardando'}</strong></div><div><span>Total confirmado</span><strong>{money(total)}</strong></div><div><span>Registros</span><strong>{donations.length}</strong></div></div><TitheForm token={token} onRegistered={onRegistered} />{loading && <p role="status">Carregando histórico…</p>}{error && <div className="alert alert--error"><p role="alert">{error}</p><button className="text-button" type="button" onClick={() => { void retry(); }}>Tentar novamente</button></div>}{!loading && !error && <div className="member-history"><table className="data-table member-history__table"><thead><tr><th>Tipo / protocolo</th><th>Valor</th><th>Status</th><th>Enviada</th><th>Confirmada</th></tr></thead><tbody>{donations.map((item) => <tr key={item.id}><td><span>{donationLabels[item.kind]}</span><small className="member-history__reference">{item.reference}</small></td><td>{money(item.amount)}</td><td><span className={`status status--${item.status.toLowerCase()}`}>{donationStatus[item.status] || item.status}</span></td><td>{localDate(item.createdAt)}</td><td>{item.confirmedAt ? localDate(item.confirmedAt) : '—'}</td></tr>)}</tbody></table>{!donations.length && <div className="member-request-empty"><h3>Ainda não há contribuições</h3><p>Quando você registrar uma contribuição, ela aparecerá aqui.</p></div>}</div>}</div>;
}

function Profile({ profile, user, saving, error, updateProfile, save, exportData, onRequestCommunity, onContribute, onDelete }) {
  return <section className="member-simple-section"><p className="member-eyebrow">Minha conta</p><h2>Meu perfil</h2><p>Confira seus dados e mantenha suas informações atualizadas.</p><div className="member-profile-actions"><button className="button button--ghost" type="button" onClick={onContribute}>Registrar contribuição</button></div>{error && <p className="alert alert--error" role="alert">{error}</p>}<form className="stack-form member-profile-form" onSubmit={save}><label className="field"><span>Nome</span><input name="nome" minLength="3" maxLength="191" autoComplete="name" required value={profile.nome} onChange={updateProfile} /></label><label className="field"><span>E-mail</span><input name="email" type="email" readOnly value={profile.email} /></label><label className="field"><span>Telefone</span><input name="telefone" type="tel" maxLength="32" autoComplete="tel" readOnly={Boolean(user.phoneVerifiedAt)} required value={profile.telefone} onChange={updateProfile} /></label><label className="checkbox-field"><input type="checkbox" name="receberComunicados" checked={profile.receberComunicados} onChange={updateProfile} /><span>Quero receber comunicados da paróquia.</span></label><button className="button button--primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar alterações'}</button></form><div className="member-profile-community"><p className="member-eyebrow">Comunidade de origem</p><strong>{user.community?.name || 'Ainda não informada'}</strong><p>{user.community ? 'Você pode alterar sua comunidade diretamente.' : 'Escolha sua comunidade de origem.'}</p><button type="button" className="text-button" onClick={onRequestCommunity}>{user.community ? 'Alterar comunidade' : 'Escolher comunidade'}</button></div><div className="member-data-controls"><h3>Seus dados</h3><button className="button button--ghost" type="button" disabled={saving} onClick={exportData}>Baixar meus dados</button><button className="button button--danger" type="button" disabled={saving} onClick={onDelete}>Excluir minha conta</button></div></section>;
}
