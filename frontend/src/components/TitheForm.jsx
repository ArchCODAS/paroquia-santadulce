import { useEffect, useId, useRef, useState } from 'react';
import { apiRequest, authHeaders } from '../lib/api';
import { money } from '../lib/format';
import Icon from './ui/Icon';
import './tithe-refinement.css';

const initialForm = { nome: '', email: '', telefone: '', amount: '', kind: 'TITHE', contactMethod: 'email', communityId: '' };

export default function TitheForm({ token = null, onRegistered, title = 'Contribua com a missão' }) {
  const [form, setForm] = useState(initialForm);
  const [pixCode, setPixCode] = useState('');
  const [donation, setDonation] = useState(null);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [communities, setCommunities] = useState([]);
  const idempotencyKey = useRef(null);
  const result = useRef(null);
  const kindField = useRef(null);
  const returnToForm = useRef(false);
  const titleId = useId();
  const amountHintId = `${titleId}-amount`;

  useEffect(() => {
    if (pixCode) result.current?.focus();
    else if (returnToForm.current) {
      returnToForm.current = false;
      kindField.current?.focus();
    }
  }, [pixCode]);

  useEffect(() => {
    if (token) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(() => { apiRequest('/communities/registration-options', { signal: controller.signal }).then((items) => { if (!controller.signal.aborted) setCommunities(items); }).catch(() => {}); }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [token]);

  const update = (event) => {
    idempotencyKey.current = null;
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      idempotencyKey.current ||= crypto.randomUUID();
      const payload = { kind: form.kind, amount: form.amount };
      if (!token) {
        payload.nome = form.nome;
        payload[form.contactMethod] = form[form.contactMethod];
        if (form.communityId) payload.communityId = form.communityId;
      }
      const data = await apiRequest('/donations/pix', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey.current,
          ...(token ? authHeaders(token) : {}),
        },
        body: JSON.stringify(payload),
      });
      setPixCode(data.pixCode);
      setMessage(data.message);
      setDonation(data.donation);
      onRegistered?.();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    setError('');
    try {
      await navigator.clipboard.writeText(pixCode);
      setCopied(true);
    } catch {
      setCopied(false);
      setError('Não foi possível copiar automaticamente. Selecione a chave Pix acima para copiá-la.');
    }
  };

  const registerAnother = () => {
    idempotencyKey.current = null;
    returnToForm.current = true;
    setPixCode('');
    setMessage('');
    setCopied(false);
    setError('');
    setDonation(null);
    setForm(initialForm);
  };

  return <section className="donation-card" aria-labelledby={titleId}>
    <div className="donation-card__header">
      <span className="icon-disc icon-disc--light"><Icon name="heart" /></span>
      <h3 id={titleId}>{title}</h3>
    </div>
    {!pixCode
      ? <form onSubmit={submit} aria-busy={loading}>
        <fieldset className="form-grid form-fields tithe-fields" disabled={loading}>
          <div className="form-grid field--full tithe-group tithe-group--amount" role="group" aria-label="Dados da contribuição">
            <label className="field field--full"><span>Tipo de contribuição</span><select ref={kindField} name="kind" required value={form.kind} onChange={update}><option value="TITHE">Dízimo</option><option value="DONATION">Doação</option></select></label>
            <div className="field--full tithe-amount">
              <label className="field"><span>Valor da contribuição</span><span className="currency-input"><span aria-hidden="true">R$</span><input name="amount" type="number" min="5" max="999999.99" step="0.01" inputMode="decimal" placeholder="0,00" aria-describedby={amountHintId} required value={form.amount} onChange={update} /></span></label>
              <p id={amountHintId} className="privacy-notice tithe-amount__hint">Valor mínimo de R$ 5,00.</p>
            </div>
          </div>
          {!token && <div className="form-grid field--full tithe-group tithe-group--contact" role="group" aria-label="Dados para contato">
            <label className="field field--full"><span>Nome</span><input name="nome" type="text" minLength="3" maxLength="191" autoComplete="name" required value={form.nome} onChange={update} /></label>
            <label className="field field--full tithe-contact-method"><span>Contato para retorno</span><select name="contactMethod" value={form.contactMethod} onChange={update}><option value="email">E-mail</option><option value="telefone">WhatsApp ou telefone</option></select></label>
            {form.contactMethod === 'email'
              ? <label className="field field--full tithe-contact-value"><span>E-mail</span><input name="email" type="email" maxLength="191" autoComplete="email" required value={form.email} onChange={update} /></label>
              : <label className="field field--full tithe-contact-value"><span>WhatsApp ou telefone</span><input name="telefone" type="tel" maxLength="32" autoComplete="tel" required value={form.telefone} onChange={update} /></label>}
            <label className="field field--full"><span>Comunidade de origem <small>(opcional)</small></span><select name="communityId" value={form.communityId} onChange={update}><option value="">Não informar</option>{communities.map((community) => <option value={community.id} key={community.id}>{community.name}</option>)}</select></label>
          </div>}
          <div className="field--full tithe-consent">
            <p className="privacy-notice">{token ? 'A contribuição será vinculada à sua conta.' : 'Usaremos seu nome e contato para registrar a contribuição e responder a dúvidas.'} Leia <a className="inline-link" href="/privacidade" target="_blank" rel="noopener">Privacidade</a>, <a className="inline-link" href="/termos-de-uso" target="_blank" rel="noopener">Termos</a> e <a className="inline-link" href="/contribuicoes-e-reembolsos" target="_blank" rel="noopener">regras de reembolso</a>.</p>
            <label className="checkbox-field"><input type="checkbox" required /><span>Confirmo que a contribuição é voluntária e que a confirmação do pagamento depende da conferência da secretaria.</span></label>
          </div>
          {error && <p className="alert alert--error field--full tithe-feedback" role="alert">{error}</p>}
          <button className="button button--primary button--full field--full" type="submit" disabled={loading}>{loading ? <><span className="spinner" aria-hidden="true" />Gerando instruções Pix…</> : <>Gerar instruções Pix <Icon name="arrowRight" size={17} /></>}</button>
        </fieldset>
      </form>
      : <div className="pix-result">
        <span className="icon-disc"><Icon name="check" /></span>
        <h3 ref={result} tabIndex="-1">Instruções de pagamento</h3>
        <p>{message}</p>
        {donation && <div className="pix-reference"><p>Valor registrado <strong>{money(donation.amount)}</strong></p><p>Referência <code>{donation.reference}</code></p></div>}
        <div className="tithe-key">
          <p>Chave Pix</p>
          <div className="pix-code"><code>{pixCode}</code></div>
        </div>
        {error && <p className="alert alert--error tithe-feedback" role="alert">{error}</p>}
        <button className="button button--primary button--full" type="button" onClick={copy}><Icon name={copied ? 'check' : 'copy'} size={17} />Copiar chave Pix</button>
        <p className="tithe-copy-confirmation" role="status">{copied ? 'Chave Pix copiada.' : ''}</p>
        <button className="text-button" type="button" onClick={registerAnother}>Registrar outra contribuição</button>
      </div>}
  </section>;
}
