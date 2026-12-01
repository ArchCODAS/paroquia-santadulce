import { useId, useState } from 'react';
import { localDate } from '../../lib/format';
import AdminTable from './AdminTable';
import { AdminDraftDialog, AdminListFeedback, AdminPagination } from './AdminListControls';
import { staffRoles } from './adminLabels';

const batchSize = 15;
const staffPermissions = {
  ADMIN: 'Acessa agenda, contribuições e fiéis. Também gerencia acessos e consulta a auditoria.',
  SECRETARY: 'Acessa agenda, contribuições e cadastros de fiéis.',
};

export function StaffEditor({ editor, setEditor, onCreate, onCancel, saving }) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const roleHelp = useId();
  const passwordHelp = useId();
  const form = editor.data;
  const dirty = Boolean(form.nome || form.email || form.senha || form.role !== 'SECRETARY');

  const change = ({ target: { name, value } }) => {
    setEditor((current) => ({ ...current, error: '', data: { ...current.data, [name]: value } }));
    if (name === 'senha') setPasswordError('');
  };
  const submit = (event) => {
    event.preventDefault();
    if (saving) return;
    if (new TextEncoder().encode(form.senha).length > 72) {
      setPasswordError('Senha longa demais. Use até 72 bytes.');
      return;
    }
    onCreate(event);
  };

  return <AdminDraftDialog title="Novo acesso" dirty={dirty} busy={saving} onCancel={onCancel} className="admin-editor">
    {(requestClose) => <form onSubmit={submit} className="stack-form" aria-busy={saving}>
      {editor.error && <p className="alert alert--error" role="alert">{editor.error}</p>}
      <fieldset className="admin-operation-fieldset stack-form" disabled={saving}>
        <label className="field"><span>Nome</span><input name="nome" required minLength="3" maxLength="191" autoComplete="off" value={form.nome} onChange={change} /></label>
        <label className="field"><span>E-mail</span><input type="email" name="email" maxLength="191" autoComplete="off" required value={form.email} onChange={change} /></label>
        <div>
          <label className="field"><span>Perfil de acesso</span><select name="role" value={form.role} onChange={change} aria-describedby={roleHelp}>{Object.entries(staffRoles).map(([role, roleLabel]) => <option key={role} value={role}>{roleLabel}</option>)}</select></label>
          <p id={roleHelp} className="admin-role-caption">{staffPermissions[form.role]}</p>
        </div>
        <div className="admin-operation-password">
          <label className="field"><span>Senha inicial</span><input name="senha" type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" required minLength="8" value={form.senha} onChange={change} aria-describedby={passwordHelp} aria-invalid={Boolean(passwordError)} /></label>
          <p id={passwordHelp} className="admin-operation-help" role={passwordError ? 'alert' : undefined}>{passwordError || 'Use pelo menos 8 caracteres.'}</p>
          <button className="button button--ghost button--small" type="button" onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible ? 'Ocultar senha' : 'Mostrar senha'}</button>
        </div>
      </fieldset>
      <div className="dialog-actions"><button className="button button--ghost" type="button" onClick={requestClose} disabled={saving}>Cancelar</button><button className="button button--primary" disabled={saving}>{saving ? 'Criando acesso…' : 'Criar acesso'}</button></div>
    </form>}
  </AdminDraftDialog>;
}

export default function AdminAccessManager({ accounts, userId, onDelete, saving, loading, error }) {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const search = query.trim().toLocaleLowerCase('pt-BR');
  const visible = accounts.filter((account) => (
    (!role || account.role === role) && (!search || `${account.nome} ${account.email}`.toLocaleLowerCase('pt-BR').includes(search))
  ));
  const pages = Math.ceil(visible.length / batchSize);
  const selectedPage = Math.min(page, Math.max(1, pages));
  const pageRows = visible.slice((selectedPage - 1) * batchSize, selectedPage * batchSize);
  const columns = [
    { key: 'nome', label: 'Nome', render: ({ nome, id }) => <><strong>{nome}</strong>{id === userId && <small className="admin-secondary-text">Sua conta</small>}</> },
    { key: 'email', label: 'E-mail' },
    { key: 'role', label: 'Perfil', render: ({ role }) => <span className={`admin-status ${role === 'ADMIN' ? 'admin-status--restricted' : 'admin-status--neutral'}`}>{staffRoles[role]}</span> },
    { key: 'createdAt', label: 'Criado em', render: ({ createdAt }) => <time dateTime={createdAt}>{localDate(createdAt)}</time> },
    { key: 'actions', label: 'Ações', align: 'actions', render: (account) => account.id === userId ? '—' : <button type="button" className="admin-row-button admin-row-button--danger" disabled={saving || loading} onClick={() => onDelete(account)}>Excluir</button> },
  ];

  return <section className="admin-panel admin-operation-section" aria-labelledby="admin-accounts-title">
    <div className="admin-panel__head admin-operation-head"><h2 id="admin-accounts-title">Contas da equipe</h2></div>
    <div className="admin-operation-filters" role="group" aria-label="Filtros de acessos">
      <div className="admin-filter-line admin-filter-line--staff">
        <label className="field"><span>Buscar acessos</span><input type="search" maxLength="191" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Nome ou e-mail" /></label>
        <label className="field"><span>Perfil</span><select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }}><option value="">Todos os perfis</option>{Object.entries(staffRoles).map(([value, roleLabel]) => <option key={value} value={value}>{roleLabel}</option>)}</select></label>
      </div>
    </div>
    <AdminListFeedback loading={loading} loadingText="Carregando acessos…">
      {!error && !visible.length && <><h3>{accounts.length ? 'Nenhum acesso corresponde aos filtros' : 'Nenhum acesso administrativo'}</h3>{accounts.length > 0 && <p>Ajuste o nome, e-mail ou perfil pesquisado.</p>}</>}
    </AdminListFeedback>
    {!loading && !error && pageRows.length > 0 && <>
      <AdminTable label="Contas da equipe" columns={columns} items={pageRows} />
      <AdminPagination label="Paginação de acessos" page={selectedPage} totalPages={pages} total={visible.length} onPageChange={setPage} />
    </>}
  </section>;
}
