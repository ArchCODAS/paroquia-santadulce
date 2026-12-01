import { useEffect, useId, useRef, useState } from 'react';
import Icon from '../ui/Icon';
import Modal from '../ui/Modal';
import ParishMark from '../ui/ParishMark';

const wideViewport = '(min-width: 821px)';

const sidebarPreference = (userId) => `paroquia_admin_sidebar_${userId}`;

function CompactLabel({ label, children }) {
  const [dismissed, setDismissed] = useState(false);

  return <div
    className="admin-nav__tip"
    data-dismissed={dismissed || undefined}
    onFocus={() => setDismissed(false)}
    onPointerEnter={() => setDismissed(false)}
    onKeyDown={(event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setDismissed(true);
    }}
  >
    {children}
    <span className="admin-nav__tooltip" role="tooltip">{label}</span>
  </div>;
}

function AdminNav({ tab, choose, sections, saving, onNavigateHome, compact = false }) {
  const maybeLabel = (label, control) => compact ? <CompactLabel label={label}>{control}</CompactLabel> : control;
  const home = (event) => {
    if (!onNavigateHome || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigateHome();
  };

  return <nav className="admin-nav" aria-label="Seções da secretaria">
    <ul className="admin-nav__items">
      {sections.map(({ id, icon, label }) => <li key={id} className={id === 'access' ? 'admin-nav__group-start' : undefined}>
        {maybeLabel(label, <button type="button" className="admin-nav__item" aria-label={compact ? label : undefined} aria-current={tab === id ? 'page' : undefined} onClick={() => choose(id)} disabled={saving}>
          <Icon name={icon} size={18} /><span>{label}</span>
        </button>)}
      </li>)}
    </ul>
    <div className="admin-nav__home">
      {maybeLabel('Ver site', <a href="/" className="admin-nav__item" aria-label={compact ? 'Ver site' : undefined} onClick={home}>
        <Icon name="external" size={17} /><span>Ver site</span>
      </a>)}
    </div>
  </nav>;
}

function Account({ user, role, onProfile, onLogout, loggingOut, saving }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const actionsId = useId();
  const name = user.nome.trim().split(/\s+/).filter(Boolean);
  const initials = [name[0], name.length > 1 ? name.at(-1) : ''].filter(Boolean).map((part) => Array.from(part)[0]).join('').toLocaleUpperCase('pt-BR');

  useEffect(() => {
    if (!open) return undefined;
    const dismiss = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  return <div className="admin-account" ref={root}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={(event) => {
      if (event.key !== 'Escape' || !open) return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }}>
    <button type="button" className="admin-account__trigger" ref={trigger} aria-expanded={open} aria-controls={actionsId} onClick={() => setOpen((value) => !value)}>
      <span className="admin-account__avatar">{initials || <Icon name="user" size={16} />}</span>
      <span className="admin-account__identity"><strong>{user.nome}</strong><span>{role}</span></span>
      <span className="admin-visually-hidden">Menu da conta</span>
      <Icon name="chevronDown" size={15} />
    </button>
    <div className="admin-account__popover" id={actionsId} hidden={!open}>
      <div className="admin-account__details"><strong>{user.nome}</strong><span>{role}</span></div>
      <button type="button" disabled={saving || loggingOut} onClick={() => {
        setOpen(false);
        trigger.current?.focus();
        onProfile();
      }}><Icon name="user" size={17} />Meu perfil</button>
      <button type="button" disabled={loggingOut} onClick={() => {
        setOpen(false);
        trigger.current?.focus();
        onLogout();
      }}><Icon name="logout" size={17} />{loggingOut ? 'Saindo…' : 'Sair'}</button>
    </div>
  </div>;
}

export default function AdminShell({ user, role, tab, location, navigation, choose, saving, onLogout, loggingOut, onNavigateHome, children }) {
  const [compact, setCompact] = useState(() => {
    try { return localStorage.getItem(sidebarPreference(user.id)) === 'compact'; }
    catch { return false; }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarId = useId();

  useEffect(() => {
    const viewport = window.matchMedia(wideViewport);
    const dismiss = (event) => { if (event.matches) setMobileOpen(false); };
    viewport.addEventListener('change', dismiss);
    return () => viewport.removeEventListener('change', dismiss);
  }, []);

  const toggleSidebar = () => {
    const next = !compact;
    setCompact(next);
    try { localStorage.setItem(sidebarPreference(user.id), next ? 'compact' : 'expanded'); }
    catch { /* The preference still applies during this session. */ }
  };
  const sections = navigation.filter(({ id }) => id !== 'profile');
  const navProps = { tab, choose, sections, saving, onNavigateHome };

  return <div className="admin-console" data-sidebar={compact ? 'compact' : 'expanded'}>
    <a className="skip-link" href="#portal-main">Pular para o conteúdo</a>
    <aside className="admin-sidebar" id={sidebarId} aria-label="Secretaria paroquial">
      <div className="admin-identity"><ParishMark /><div><strong>Santa Dulce</strong><span>Secretaria paroquial</span></div></div>
      <AdminNav {...navProps} compact={compact} />
    </aside>
    <div className="admin-workspace">
      <header className="admin-topbar">
        <div className="admin-topbar__left">
          <button type="button" className="admin-menu-button" aria-label="Abrir menu da secretaria" aria-haspopup="dialog" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Icon name="menu" size={21} /></button>
          <button type="button" className="admin-sidebar-toggle" aria-label={compact ? 'Expandir barra lateral' : 'Recolher barra lateral'} aria-expanded={!compact} aria-controls={sidebarId} onClick={toggleSidebar}><Icon name="sidebar" size={18} /></button>
          <nav className="admin-location" aria-label="Localização"><span>Secretaria</span><span aria-hidden="true">/</span><strong aria-current="page">{location.label}</strong></nav>
        </div>
        <Account user={user} role={role} onProfile={() => choose('profile')} saving={saving} onLogout={onLogout} loggingOut={loggingOut} />
      </header>
      {children}
    </div>
    {mobileOpen && <Modal title="Navegação da secretaria" variant="drawer" onCancel={() => setMobileOpen(false)} className="admin-mobile-nav">
      <button className="admin-mobile-nav__close" type="button" onClick={() => setMobileOpen(false)} aria-label="Fechar menu"><Icon name="x" size={21} /></button>
      <AdminNav {...navProps} choose={(next) => {
        setMobileOpen(false);
        choose(next);
      }} />
    </Modal>}
  </div>;
}
