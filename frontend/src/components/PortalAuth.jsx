import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import Icon from './ui/Icon';
import './PortalAuth.css';

const initialForm = { nome: '', email: '', senha: '', telefone: '', verificationChannel: 'EMAIL', communityId: '' };
const post = (path, body) => apiRequest(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export default function PortalAuth({ staff, onAuthSuccess, sessionNotice }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState(initialForm);
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [communities, setCommunities] = useState([]);
  const heading = useRef(null);
  const focusHeading = useRef(false);

  const register = mode === 'register';
  const verify = mode === 'verify';
  const recover = mode === 'recover';
  const reset = mode === 'reset';
  const login = mode === 'login';
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  useEffect(() => {
    if (focusHeading.current) heading.current?.focus();
  }, [mode]);

  useEffect(() => {
    if (!register || staff) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiRequest('/communities/registration-options', { signal: controller.signal })
        .then((items) => { if (!controller.signal.aborted) setCommunities(items); })
        .catch(() => { if (!controller.signal.aborted) setCommunities([]); });
    }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [register, staff]);

  const switchMode = (next, message = '') => {
    focusHeading.current = true;
    setError('');
    setNotice(message);
    setCode('');
    setConfirmation('');
    setForm((current) => ({ ...current, senha: '' }));
    setMode(next);
  };

  const acceptAuth = (data) => {
    const { role } = data.user;
    if (staff && role !== 'ADMIN' && role !== 'SECRETARY') throw new Error('Acesse o Portal do fiel com esta conta.');
    if (!staff && role !== 'MEMBER') throw new Error('Acesse a Secretaria com esta conta.');
    onAuthSuccess(data);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const { email, senha } = form;
      if (register) {
        const data = await post('/register', form);
        switchMode('verify', data.message);
      } else if (verify) {
        acceptAuth(await post('/verify-account', { email, code }));
      } else if (recover) {
        const data = await post('/request-password-reset', { email });
        switchMode('reset', data.message);
      } else if (reset) {
        if (senha !== confirmation) throw new Error('Digite a mesma senha nos dois campos.');
        const data = await post('/reset-password', { email, code, senha });
        switchMode('login', data.message);
      } else {
        acceptAuth(await post('/login', { email, senha }));
      }
    } catch (requestError) {
      if (requestError.code === 'ACCOUNT_UNVERIFIED') {
        switchMode('verify', 'Informe o código enviado pelo canal escolhido para confirmar a conta.');
      } else {
        setError(requestError.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const data = await post(verify ? '/resend-verification' : '/request-password-reset', { email: form.email });
      setNotice(data.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const titles = { login: staff ? 'Secretaria paroquial' : 'Portal do fiel', register: 'Crie sua conta', verify: 'Informe o código', recover: 'Recuperar senha', reset: 'Definir nova senha' };
  const actions = { login: staff ? 'Entrar com segurança' : 'Acessar meu portal', register: 'Criar e enviar código', verify: 'Confirmar e acessar', recover: 'Enviar código', reset: 'Confirmar nova senha' };
  const descriptions = {
    login: staff ? 'Entre para gerir a agenda e as contribuições da comunidade.' : 'Entre para acompanhar suas contribuições e atualizar seus dados.',
    register: 'Escolha como deseja receber o código de confirmação.',
    verify: 'Use o código de seis dígitos enviado para o contato escolhido.',
    recover: 'Informe o e-mail cadastrado. O código será enviado pelo canal confirmado da conta.',
    reset: 'Use o código recebido para escolher uma nova senha.',
  };

  return <main className="auth-view" id="portal-main" tabIndex="-1">
    <div className="auth-view__frame">
      <div className="auth-view__intro">
        <h1 id="auth-title" ref={heading} tabIndex="-1">{titles[mode]}</h1>
        <p>{descriptions[mode]}</p>
      </div>
      <section className="auth-view__body" aria-labelledby="auth-title">
        {notice && <p className="alert agenda-success" role="status">{notice}</p>}
        {!notice && login && sessionNotice && <p className="alert alert--info" role="status">{sessionNotice}</p>}
        {error && <p className="alert alert--error" role="alert">{error}</p>}
        {(verify || reset) && <p className="auth-view__account">Conta <strong>{form.email}</strong></p>}
        <form onSubmit={submit} aria-busy={loading}>
          <fieldset className="auth-view__fields stack-form" disabled={loading}>
        {register && <>
          <label className="field"><span>Nome completo</span><input name="nome" minLength="3" maxLength="191" autoComplete="name" required value={form.nome} onChange={update} /></label>
          <label className="field"><span>Telefone para confirmação da conta</span><input name="telefone" type="tel" maxLength="32" autoComplete="tel" required value={form.telefone} onChange={update} /></label>
          <label className="field"><span>Comunidade de origem</span><select name="communityId" value={form.communityId} onChange={update}><option value="">Ainda não pertenço / não sei informar</option>{communities.map((community) => <option value={community.id} key={community.id}>{community.name}</option>)}</select><small className="field-help">Você poderá solicitar a alteração pelo portal depois do cadastro.</small></label>
        </>}
        {!verify && !reset && <label className="field"><span>E-mail</span><input name="email" type="email" maxLength="191" autoComplete={login ? 'username' : 'email'} required value={form.email} onChange={update} /></label>}
        {(verify || reset) && <label className="field"><span>{verify ? 'Código de confirmação' : 'Código recebido'}</span><input className="auth-view__code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength="6" required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} /></label>}
        {(login || register || reset) && <label className="field"><span>{reset ? 'Nova senha' : 'Senha'}</span><input name="senha" type="password" minLength={login ? undefined : 8} autoComplete={login ? 'current-password' : 'new-password'} required value={form.senha} onChange={update} /></label>}
        {login && <button type="button" className="text-button auth-view__recover" onClick={() => switchMode('recover')}>Esqueci minha senha</button>}
        {reset && <label className="field"><span>Repita a nova senha</span><input type="password" minLength="8" autoComplete="new-password" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>}
        {register && <>
          <label className="field"><span>Receber código por</span><select name="verificationChannel" value={form.verificationChannel} onChange={update}><option value="EMAIL">E-mail</option><option value="SMS">Telefone (SMS/WhatsApp)</option></select></label>
          <p className="privacy-notice">Usaremos seus dados para criar a conta e enviar o código. Consulte a <a href="/privacidade" className="inline-link" target="_blank" rel="noopener">Política de Privacidade</a> e os <a href="/termos-de-uso" className="inline-link" target="_blank" rel="noopener">Termos de Uso</a>.</p>
          <label className="checkbox-field"><input type="checkbox" required /><span>Li os Termos de Uso e estou ciente da Política de Privacidade.</span></label>
        </>}
            <button className="button button--primary button--full" type="submit" disabled={loading}>
              {loading ? <><span className="spinner" aria-hidden="true" />Processando…</> : <>{actions[mode]}<Icon name="arrowRight" size={17} /></>}
            </button>
          </fieldset>
        </form>
        {(!login || !staff) && <div className="auth-view__navigation">
          {login && <button type="button" className="text-button" disabled={loading} onClick={() => switchMode('register')}>Ainda não possui conta? Cadastre-se</button>}
          {(verify || reset) && <button type="button" className="text-button" disabled={loading} onClick={resend}>Reenviar código</button>}
          {!login && <button type="button" className="text-button" disabled={loading} onClick={() => switchMode('login')}>{register ? 'Já possui uma conta? Entrar' : 'Voltar ao acesso'}</button>}
        </div>}
      </section>
    </div>
  </main>;
}
