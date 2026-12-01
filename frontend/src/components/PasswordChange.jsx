import { useState } from 'react';
import { apiRequest, authHeaders, notifySessionEnd } from '../lib/api';

const initial = { senhaAtual: '', novaSenha: '', confirmation: '' };

export default function PasswordChange({ token }) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const change = (event) => setForm((value) => ({ ...value, [event.target.name]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const { senhaAtual, novaSenha, confirmation } = form;
    if (novaSenha !== confirmation) {
      setError('Digite a mesma senha nos dois campos.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const data = await apiRequest('/me/change-password', {
        method: 'POST',
        headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ senhaAtual, novaSenha }),
      });
      setForm(initial);
      notifySessionEnd(token, data.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  return <section className="profile-card">
    <h2>Alterar senha</h2>
    <p>Depois de alterar a senha, entre novamente.</p>
    {error && <p className="alert alert--error" role="alert">{error}</p>}
    <form className="stack-form" onSubmit={submit}>
      <label className="field"><span>Senha atual</span><input type="password" name="senhaAtual" autoComplete="current-password" required value={form.senhaAtual} onChange={change} /></label>
      <label className="field"><span>Nova senha</span><input type="password" name="novaSenha" minLength="8" autoComplete="new-password" required value={form.novaSenha} onChange={change} /></label>
      <label className="field"><span>Repita a nova senha</span><input type="password" name="confirmation" minLength="8" autoComplete="new-password" required value={form.confirmation} onChange={change} /></label>
      <button className="button button--primary" disabled={saving}>{saving ? 'Alterando senha…' : 'Confirmar nova senha'}</button>
    </form>
  </section>;
}
