import { useId } from 'react';

export default function AdminProfile({ profile, setProfile, onSave, saving }) {
  const heading = useId();
  const emailHelp = useId();

  return <section className="profile-card admin-operation-profile" aria-labelledby={heading}>
    <h2 id={heading}>Editar perfil</h2><p>O nome identifica sua conta nos registros da secretaria.</p>
    <form className="stack-form" onSubmit={onSave} aria-busy={saving}>
      <fieldset className="admin-operation-fieldset stack-form" disabled={saving}>
        <label className="field"><span>Nome</span><input name="nome" required minLength="3" maxLength="191" autoComplete="name" value={profile.nome} onChange={(event) => setProfile((value) => ({ ...value, nome: event.target.value }))} /></label>
        <div>
          <label className="field"><span>E-mail</span><input name="email" type="email" readOnly value={profile.email} aria-describedby={emailHelp} /></label>
          <p id={emailHelp} className="admin-operation-help">Para alterar o e-mail de acesso, fale com a administração.</p>
        </div>
      </fieldset>
      <div className="admin-operation-form-footer"><button className="button button--primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar alterações'}</button></div>
    </form>
  </section>;
}
