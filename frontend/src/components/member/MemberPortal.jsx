import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, authHeaders, notifySessionEnd } from '../../lib/api';
import { localDate, localDateTime, money } from '../../lib/format';
import PasswordChange from '../PasswordChange';
import TitheForm from '../TitheForm';
import ConfirmDialog from '../ui/ConfirmDialog';
import Icon from '../ui/Icon';
import './MemberPortal.css';

const labels = { APPROVED: 'Confirmada', PENDING: 'Pendente', CANCELLED: 'Cancelada' };
const kindLabels = { TITHE: 'Dízimo', DONATION: 'Doação' };
const panelLabels = { donation: 'Registrar contribuição', profile: 'Editar perfil', password: 'Alterar senha' };
const profileFor = (user) => ({ nome: user.nome, email: user.email, telefone: user.telefone || '', receberComunicados: Boolean(user.receberComunicados) });

export default function MemberPortal({ token, user, onUserUpdate, onLogout, loggingOut }) {
  const [donations, setDonations] = useState([]);
  const [titheStatus, setTitheStatus] = useState(null);
  const [panel, setPanel] = useState(null);
  const [profile, setProfile] = useState(() => profileFor(user));
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletion, setDeletion] = useState(null);
  const panelBody = useRef(null);
  const profileTrigger = useRef(null);

  const loadHistory = useCallback(async (signal) => {
    setLoading(true);
    setHistoryError('');
    try {
      const options = { headers: authHeaders(token), signal };
      const [history, tithe] = await Promise.all([
        apiRequest('/member/donations', options),
        apiRequest('/member/tithe-status', options),
      ]);
      if (!signal?.aborted) {
        setDonations(history);
        setTitheStatus(tithe);
      }
    } catch (requestError) {
      if (!signal?.aborted) setHistoryError(requestError.message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => { void loadHistory(controller.signal); }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadHistory]);

  useEffect(() => {
    if (panel) panelBody.current?.focus();
  }, [panel]);

  const choosePanel = (next) => {
    setPanel((current) => current === next ? null : next);
    if (next === 'profile') setProfile(profileFor(user));
    setError('');
    setNotice('');
  };

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest('/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify(profile),
      });
      onUserUpdate(data.user);
      setProfile(profileFor(data.user));
      setPanel(null);
      setNotice('Perfil atualizado com sucesso.');
      profileTrigger.current?.focus();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const updateProfile = (event) => {
    const { name, value, type, checked } = event.target;
    setProfile((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const exportData = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest('/me/export', { headers: authHeaders(token) });
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'meus-dados.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('Cópia dos dados baixada.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteAccount = async () => {
    if (saving) return;
    setSaving(true);
    setDeletion((current) => ({ ...current, error: '' }));
    try {
      await apiRequest('/me', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
        body: JSON.stringify({ senha: deletion.password }),
      });
      notifySessionEnd(token, 'Sua conta foi excluída.');
    } catch (requestError) {
      setDeletion((current) => ({ ...current, error: requestError.message }));
    } finally {
      setSaving(false);
    }
  };

  const approved = donations.filter((item) => item.status === 'APPROVED');
  const total = approved.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
  const firstName = user.nome.trim().split(/\s+/)[0];

  return <main className="member-portal" id="portal-main" tabIndex="-1"><div className="shell member-portal__shell">
    <header className="member-portal__header">
      <div className="member-portal__title">
        <h1>Olá, {firstName}.</h1>
        <button className="button member-portal__logout" type="button" disabled={loggingOut} onClick={onLogout}><Icon name="logout" size={16} />{loggingOut ? 'Saindo…' : 'Sair'}</button>
      </div>
      <div className="member-portal__actions" role="group" aria-label="Ações do portal">
        <button className="button button--primary" type="button" aria-expanded={panel === 'donation'} aria-controls={panel === 'donation' ? 'member-workspace' : undefined} disabled={saving} onClick={() => choosePanel('donation')}><Icon name="plus" size={18} />{panelLabels.donation}</button>
        <button ref={profileTrigger} className="button button--ghost" type="button" aria-expanded={panel === 'profile'} aria-controls={panel === 'profile' ? 'member-workspace' : undefined} disabled={saving} onClick={() => choosePanel('profile')}><Icon name="user" size={17} />{panelLabels.profile}</button>
        <button className="button button--ghost" type="button" aria-expanded={panel === 'password'} aria-controls={panel === 'password' ? 'member-workspace' : undefined} disabled={saving} onClick={() => choosePanel('password')}><Icon name="lock" size={17} />{panelLabels.password}</button>
      </div>
    </header>

    {notice && <p className="alert agenda-success" role="status">{notice}</p>}
    {panel && <section className="member-workspace" id="member-workspace" aria-label={panelLabels[panel]} ref={panelBody} tabIndex="-1">
      {panel === 'profile' && <div className="profile-card member-workspace__profile">
        <h2>Dados pessoais</h2><p>Para alterar o e-mail de acesso, fale com a secretaria.</p>
        {error && <p className="alert alert--error" role="alert">{error}</p>}
        <form className="stack-form" onSubmit={save}>
          <label className="field"><span>Nome</span><input name="nome" minLength="3" maxLength="191" autoComplete="name" required value={profile.nome} onChange={updateProfile} /></label>
          <label className="field"><span>E-mail</span><input name="email" type="email" readOnly value={profile.email} /></label>
          <label className="field"><span>Telefone</span><input name="telefone" type="tel" maxLength="32" autoComplete="tel" readOnly={Boolean(user.phoneVerifiedAt)} aria-describedby={user.phoneVerifiedAt ? 'verified-phone-hint' : undefined} required value={profile.telefone} onChange={updateProfile} /></label>
          {user.phoneVerifiedAt && <p className="privacy-notice" id="verified-phone-hint">Para alterar o telefone usado na recuperação da conta, fale com a secretaria.</p>}
          <label className="checkbox-field"><input type="checkbox" name="receberComunicados" checked={profile.receberComunicados} onChange={updateProfile} /><span>Quero receber comunicados da paróquia.</span></label>
          <button className="button button--primary" disabled={saving}>Salvar alterações</button>
        </form>
        <div className="data-controls">
          <h3>Seus dados</h3><p>Você pode baixar uma cópia ou excluir a conta. Dados financeiros sujeitos a retenção legal podem ser preservados sem identificação direta.</p>
          <div className="member-workspace__data-actions">
            <button className="button button--ghost" type="button" disabled={saving} onClick={exportData}>Baixar meus dados</button>
            <button className="button button--danger" type="button" disabled={saving} onClick={() => setDeletion({ password: '', error: '' })}>Excluir minha conta</button>
          </div>
          <p><a className="inline-link" href="/privacidade" target="_blank" rel="noopener">Leia a Política de Privacidade</a>.</p>
        </div>
      </div>}
      {panel === 'password' && <PasswordChange token={token} />}
      {panel === 'donation' && <TitheForm token={token} onRegistered={() => { void loadHistory(); }} />}
    </section>}
    {deletion && <ConfirmDialog title="Excluir minha conta" action="Excluir conta" danger busy={saving} onConfirm={deleteAccount} onCancel={() => setDeletion(null)}>
      <p>Confirme com sua senha. Os seus dados cadastrais serão excluídos ou anonimizados conforme a retenção dos registros financeiros.</p>
      {deletion.error && <p className="alert alert--error" role="alert">{deletion.error}</p>}
      <label className="field"><span>Senha atual</span><input type="password" autoComplete="current-password" required value={deletion.password} onChange={(event) => setDeletion((current) => ({ ...current, password: event.target.value }))} /></label>
    </ConfirmDialog>}

    {!loading && !historyError && <section className="member-summary" aria-label="Resumo das contribuições">
      <article className="member-summary__period">
        <h2><Icon name="calendar" size={17} />Dízimo deste mês</h2>
        <strong>{titheStatus?.currentMonthPaid ? 'Confirmado' : 'Aguardando confirmação'}</strong>
        {titheStatus?.currentMonthPaid
          ? <p>{money(titheStatus.payment.amount)} em {localDate(titheStatus.payment.confirmedAt)}</p>
          : <p>Se você já pagou, aguarde a conferência da secretaria.</p>}
      </article>
      <article className="member-summary__metric"><h2>Total confirmado</h2><strong>{money(total)}</strong></article>
      <article className="member-summary__metric"><h2>Contribuições</h2><strong>{donations.length}</strong><p>{approved.length} {approved.length === 1 ? 'confirmada' : 'confirmadas'}</p></article>
    </section>}

    <section className="member-history" aria-labelledby="member-history-title">
      <h2 id="member-history-title">Minhas contribuições</h2>
      {loading && <div className="member-history__loading" role="status">
        <p>Carregando seus dados…</p>
        <div aria-hidden="true" /><div aria-hidden="true" />
      </div>}
      {historyError && <div className="alert alert--error member-history__error"><p role="alert">{historyError}</p><button className="text-button" type="button" onClick={() => { void loadHistory(); }}>Tentar novamente</button></div>}
      {!loading && !historyError && (donations.length
        ? <table className="data-table member-history__table" role="table" aria-label="Histórico de contribuições">
          <thead role="rowgroup"><tr role="row">
            <th scope="col" role="columnheader">Tipo</th><th scope="col" role="columnheader">Valor</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Enviada</th><th scope="col" role="columnheader">Confirmada</th><th scope="col" role="columnheader">Referência</th>
          </tr></thead>
          <tbody role="rowgroup">{donations.map((item) => <tr key={item.id} role="row">
            <td className="member-history__kind" role="cell">{kindLabels[item.kind]}</td>
            <td className="member-history__amount" role="cell">{money(item.amount)}</td>
            <td className="member-history__status" role="cell"><span className={`status status--${item.status.toLowerCase()}`}>{labels[item.status]}</span></td>
            <td className="member-history__sent" role="cell"><span className="member-history__cell-label" aria-hidden="true">Enviada</span><time dateTime={item.createdAt}>{localDate(item.createdAt)}</time></td>
            <td className="member-history__confirmed" role="cell"><span className="member-history__cell-label" aria-hidden="true">Confirmada</span>{item.confirmedAt ? <time dateTime={item.confirmedAt}>{localDateTime(item.confirmedAt)}</time> : item.status === 'PENDING' ? 'Aguardando' : '—'}</td>
            <td className="member-history__reference" role="cell"><span className="member-history__cell-label" aria-hidden="true">Referência</span><details>
              <summary aria-label={`Referência ${item.reference.slice(0, 8).toUpperCase()}`}><code>{item.reference.slice(0, 8).toUpperCase()}</code></summary>
              <code className="member-history__reference-full">{item.reference}</code>
            </details></td>
          </tr>)}</tbody>
        </table>
        : <div className="member-history__empty"><h3>Ainda não há contribuições</h3><p>Quando você fizer uma contribuição, ela aparecerá aqui.</p></div>)}
    </section>
  </div></main>;
}
