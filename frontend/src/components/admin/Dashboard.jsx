import { useEffect, useRef, useState } from 'react';
import { apiRequest, authHeaders } from '../../lib/api';
import { dateTimeInput } from '../../lib/format';
import { isPublicationsAdminPath, publicationsAdminPath } from '../../lib/publication-routes';
import ConfirmDialog from '../ui/ConfirmDialog';
import Icon from '../ui/Icon';
import PasswordChange from '../PasswordChange';
import AdminTools from './AdminTools';
import AdminAccessManager, { StaffEditor } from './AdminAccessManager';
import AdminOverview from './AdminOverview';
import AdminProfile from './AdminProfile';
import AdminShell from './AdminShell';
import AgendaManager, { AgendaEditor } from './AgendaManager';
import DonationManager from './DonationManager';
import CommunityManager from './CommunityManager';
import PublicationManager from './PublicationManager';
import MassIntentManager from './MassIntentManager';
import { staffRoles } from './adminLabels';
import './admin.css';

const initialEvent = { id: '', startsAt: '', title: '', celebrant: '', notes: '', published: false, cancelled: false, kind: 'OTHER', communityId: '', externalName: '', externalAddress: '', locationChoice: '', acceptsIntentions: false, intentionsDeadline: '', intentionLimit: '', intentionsAutoConfirm: false };
const initialStaff = { nome: '', email: '', senha: '', role: 'SECRETARY' };
const emptyResource = { revision: null, items: [], error: '' };
const sections = [
  { id: 'overview', icon: 'overview', label: 'Visão geral', title: 'Painel administrativo' },
  { id: 'agenda', icon: 'calendar', label: 'Agenda', title: 'Agenda', description: 'Programação pública e rascunhos.' },
  { id: 'communities', icon: 'people', label: 'Comunidades', title: 'Comunidades', description: 'Locais, informações públicas e horários habituais.' },
  { id: 'publications', icon: 'publication', label: 'Publicações', title: 'Publicações', description: 'Notícias, avisos e calendário editorial.' },
  { id: 'donations', icon: 'heart', label: 'Contribuições', title: 'Contribuições', description: 'Consulta e conciliação de registros Pix.' },
  { id: 'intentions', icon: 'calendar', label: 'Intenções de Missa', title: 'Intenções de Missa', description: 'Solicitações, confirmações e lista para as celebrações.' },
  { id: 'tools', icon: 'people', label: 'Membros', title: 'Membros' },
  { id: 'access', icon: 'lock', label: 'Acessos', title: 'Acessos', description: 'Gerencie as contas e permissões da equipe.' },
  { id: 'profile', label: 'Meu perfil', title: 'Meu perfil' },
];
const endpoints = { overview: '/admin/agenda', agenda: '/admin/agenda', access: '/admin/users' };

export default function Dashboard({ token, user, onUserUpdate, onLogout, loggingOut, onNavigateHome, adminPath, navigateAdmin }) {
  const administrator = user.role === 'ADMIN';
  const role = staffRoles[user.role];
  const [localTab, setTab] = useState('overview');
  const tab = isPublicationsAdminPath(adminPath) ? 'publications' : localTab;
  const [resources, setResources] = useState({});
  const [profile, setProfile] = useState({ nome: user.nome, email: user.email });
  const [dialog, setDialog] = useState(null);
  const [editor, setEditor] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [communityResource, setCommunityResource] = useState(emptyResource);
  const title = useRef(null);
  const moveFocus = useRef(false);
  const mutation = useRef(false);
  const path = endpoints[tab];
  const resource = resources[path] || emptyResource;
  const loading = Boolean(path && resource.revision !== revision);
  const requestError = loading ? '' : resource.error;
  const optionsActive = tab === 'agenda';

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    apiRequest(path, { headers: authHeaders(token), signal: controller.signal })
      .then((items) => {
        if (!controller.signal.aborted) setResources((current) => ({ ...current, [path]: { revision, items, error: '' } }));
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setResources((current) => ({ ...current, [path]: { revision, items: [], error: failure.message } }));
      });
    return () => controller.abort();
  }, [path, token, revision]);

  useEffect(() => {
    if (!optionsActive) return undefined;
    const controller = new AbortController();
    apiRequest('/admin/communities/options', { headers: authHeaders(token), signal: controller.signal })
      .then((items) => { if (!controller.signal.aborted) setCommunityResource({ items, revision, error: '' }); })
      .catch((failure) => { if (!controller.signal.aborted) setCommunityResource({ items: [], revision, error: failure.message }); });
    return () => controller.abort();
  }, [optionsActive, token, revision]);

  useEffect(() => {
    if (moveFocus.current) {
      title.current?.focus();
      moveFocus.current = false;
    }
  }, [tab]);

  const refresh = () => {
    setError('');
    setRevision((value) => value + 1);
  };
  const choose = (nextTab) => {
    if (tab === nextTab) return;
    if (nextTab === 'publications') {
      navigateAdmin(publicationsAdminPath);
    } else if (tab === 'publications' && !navigateAdmin('/secretaria')) return;
    setError('');
    setNotice('');
    moveFocus.current = true;
    if (nextTab !== 'publications') setTab(nextTab);
  };
  const mutate = async (url, { method, body, success, complete, reload = true }) => {
    if (mutation.current) return;
    mutation.current = true;
    setSaving(true);
    setError('');
    setNotice('');
    if (editor) setEditor((current) => ({ ...current, error: '' }));
    if (dialog) setDialog((current) => ({ ...current, error: '' }));
    try {
      const data = await apiRequest(url, {
        method,
        headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      complete?.(data);
      setNotice(success);
      if (reload) refresh();
    } catch (failure) {
      const stale = failure.code === 'STALE_REVISION';
      if (stale) refresh();
      const message = stale && editor ? `${failure.message} Seu preenchimento continua aberto. Anote as mudanças antes de fechar e reabrir o formulário.`
        : stale && dialog ? `${failure.message} Feche esta confirmação e abra a ação pela lista atualizada.` : failure.message;
      if (editor) setEditor((current) => ({ ...current, error: message }));
      else if (dialog) setDialog((current) => ({ ...current, error: message }));
      else setError(message);
    } finally {
      mutation.current = false;
      setSaving(false);
    }
  };

  const newEvent = (date = '', communityId = '') => setEditor({ type: 'event', data: { ...initialEvent, startsAt: date, communityId, locationChoice: communityId } });
  const editEvent = (item) => setEditor({ type: 'event', expectedUpdatedAt: item.updatedAt, community: item.community, data: {
    ...initialEvent, id: item.id, startsAt: dateTimeInput(item.startsAt), title: item.title, celebrant: item.celebrant, notes: item.notes || '',
    published: item.published, cancelled: item.cancelled, kind: item.kind, communityId: item.communityId || '',
    externalName: item.externalName || '', externalAddress: item.externalAddress || '',
    acceptsIntentions: Boolean(item.acceptsIntentions), intentionsDeadline: item.intentionsDeadline ? dateTimeInput(item.intentionsDeadline) : '', intentionLimit: item.intentionLimit || '', intentionsAutoConfirm: Boolean(item.intentionsAutoConfirm),
    locationChoice: item.communityId || (item.externalName ? 'external' : ''),
  } });
  const closeEditor = () => setEditor(null);
  const saveEvent = (event) => {
    event.preventDefault();
    const { id, locationChoice, communityId, externalName, externalAddress, ...fields } = editor.data;
    const body = { ...fields, expectedUpdatedAt: editor.expectedUpdatedAt, communityId: locationChoice === 'external' ? null : communityId || null,
      externalName: locationChoice === 'external' ? externalName : null, externalAddress: locationChoice === 'external' ? externalAddress : null };
    void mutate(id ? `/admin/agenda/${id}` : '/admin/agenda', {
      method: id ? 'PATCH' : 'POST', body, success: 'Programação salva com sucesso.', complete: closeEditor,
    });
  };
  const publish = (item) => mutate(`/admin/agenda/${item.id}`, {
    method: 'PATCH', body: { published: !item.published, expectedUpdatedAt: item.updatedAt },
    success: item.published ? 'Evento retirado da agenda pública.' : 'Evento publicado na agenda pública.',
  });
  const remove = () => {
    if (dialog.type === 'cancel-event') {
      const cancelled = !dialog.item.cancelled;
      return mutate(`/admin/agenda/${dialog.item.id}`, { method: 'PATCH', body: { cancelled, published: false, expectedUpdatedAt: dialog.item.updatedAt },
        success: cancelled ? 'Evento cancelado.' : 'Evento restaurado como rascunho.', complete: () => setDialog(null) });
    }
    const event = dialog.type === 'event';
    return mutate(event ? `/admin/agenda/${dialog.item.id}` : `/admin/users/${dialog.item.id}`, {
      method: 'DELETE', body: event ? { expectedUpdatedAt: dialog.item.updatedAt } : undefined, success: event ? 'Evento removido.' : 'Acesso removido.',
      complete: () => {
        setDialog(null);
        requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
      },
    });
  };
  const saveProfile = (event) => {
    event.preventDefault();
    void mutate('/me', {
      method: 'PATCH', body: profile, success: 'Perfil atualizado.', reload: false,
      complete: ({ user: updatedUser }) => {
        setProfile({ nome: updatedUser.nome, email: updatedUser.email });
        onUserUpdate(updatedUser);
      },
    });
  };
  const createStaff = (event) => {
    event.preventDefault();
    void mutate('/admin/users', { method: 'POST', body: editor.data, success: 'Acesso administrativo criado.', complete: closeEditor });
  };

  const navigation = sections.filter(({ id }) => administrator || id !== 'access').map((section) => section.id !== 'tools' ? section : {
    ...section,
    label: administrator ? 'Membros e auditoria' : section.label,
    title: administrator ? 'Membros e auditoria' : section.title,
    description: administrator ? 'Consulte cadastros de fiéis e alterações registradas no sistema.' : 'Consulte os cadastros de fiéis da comunidade.',
  });
  const location = navigation.find(({ id }) => id === tab) || navigation[0];
  const allowRefresh = ['overview', 'agenda', 'donations', 'access'].includes(tab);

  return <AdminShell user={user} role={role} tab={tab} location={location} navigation={navigation} choose={choose} saving={saving} onLogout={onLogout} loggingOut={loggingOut} onNavigateHome={onNavigateHome}>
      <main className="admin-content" id="portal-main" tabIndex="-1">
        {tab !== 'publications' && <div className="admin-titlebar">
          <div><h1 tabIndex="-1" ref={title}>{location.title}</h1>{location.description && <p>{location.description}</p>}</div>
          <div className="admin-titlebar__actions">
            {allowRefresh && <button type="button" className="button button--ghost" disabled={loading || saving} onClick={refresh}><Icon name="refresh" size={17} />Atualizar</button>}
            {tab === 'agenda' && <button type="button" className="button button--primary" onClick={() => newEvent()} disabled={saving}><Icon name="plus" size={18} />Novo evento</button>}
            {tab === 'access' && <button type="button" className="button button--primary" onClick={() => setEditor({ type: 'staff', data: initialStaff })} disabled={saving}><Icon name="plus" size={18} />Novo acesso</button>}
          </div>
        </div>}
        {(error || (tab !== 'overview' && requestError)) && <p className="alert alert--error" role="alert">{error || requestError}</p>}
        {notice && <div className="alert agenda-success alert--toast"><span role="status">{notice}</span><button type="button" aria-label="Dispensar aviso" onClick={() => setNotice('')}><Icon name="x" size={16} /></button></div>}

        {tab === 'overview' && <AdminOverview token={token} administrator={administrator} events={resource.items} eventError={requestError} eventsLoading={loading} revision={revision} onNavigate={choose} />}
        {tab === 'agenda' && <AgendaManager events={resource.items} communities={communityResource.items} onCreate={newEvent} onEdit={editEvent} onPublish={publish} onCancelEvent={(item) => setDialog({ type: 'cancel-event', item })} onRemoveEvent={(item) => setDialog({ type: 'event', item })} saving={saving} loading={loading} error={requestError} />}
        {tab === 'communities' && <CommunityManager token={token} />}
        {tab === 'publications' && <PublicationManager token={token} administrator={administrator} route={adminPath} navigate={navigateAdmin} />}
        {tab === 'donations' && <DonationManager token={token} revision={revision} />}
        {tab === 'intentions' && <MassIntentManager token={token} />}
        {tab === 'access' && administrator && <AdminAccessManager accounts={resource.items} userId={user.id} onDelete={(item) => setDialog({ type: 'staff', item })} saving={saving} loading={loading} error={requestError} />}
        {tab === 'tools' && <AdminTools token={token} administrator={administrator} />}
        {tab === 'profile' && <div className="admin-profile-grid"><AdminProfile profile={profile} setProfile={setProfile} onSave={saveProfile} saving={saving} /><PasswordChange token={token} /></div>}
      </main>
    {editor?.type === 'event' && <AgendaEditor editor={editor} communityResource={communityResource} optionsLoading={communityResource.revision !== revision} onRetryOptions={refresh} setEditor={setEditor} onSave={saveEvent} onCancel={closeEditor} saving={saving} />}
    {editor?.type === 'staff' && <StaffEditor editor={editor} setEditor={setEditor} onCreate={createStaff} onCancel={closeEditor} saving={saving} />}
    {dialog?.type === 'cancel-event' && <ConfirmDialog
      title={dialog.item.cancelled ? 'Restaurar evento' : 'Cancelar evento'} action={dialog.item.cancelled ? 'Restaurar como rascunho' : 'Confirmar cancelamento'}
      danger={!dialog.item.cancelled} busy={saving} onConfirm={remove} onCancel={() => setDialog(null)}>
      <p><strong>{dialog.item.title}</strong></p>
      <p>{dialog.item.cancelled ? 'O evento voltará para a lista de rascunhos.' : 'O evento permanecerá no histórico e sairá da programação pública.'}</p>
      {dialog.error && <p className="alert alert--error" role="alert">{dialog.error}</p>}
    </ConfirmDialog>}
    {dialog && dialog.type !== 'cancel-event' && <ConfirmDialog
      title={dialog.type === 'event' ? 'Excluir evento' : 'Excluir acesso'}
      action={dialog.type === 'event' ? 'Excluir evento' : 'Excluir acesso'}
      danger busy={saving} onConfirm={remove} onCancel={() => setDialog(null)}>
      <p>Confirme a exclusão de <strong>{dialog.item.title || dialog.item.nome}</strong>.</p>
      {dialog.error && <p className="alert alert--error" role="alert">{dialog.error}</p>}
    </ConfirmDialog>}
  </AdminShell>;
}
