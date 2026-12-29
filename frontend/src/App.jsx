import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, authHeaders } from './lib/api';
import TitheForm from './components/TitheForm';
import PortalAuth from './components/PortalAuth';
import MonthlyAgenda from './components/MonthlyAgenda';
import Communities from './components/Communities';
import ParishClergy from './components/ParishClergy';
import Icon from './components/ui/Icon';
import ParishMark from './components/ui/ParishMark';
import LegalPages from './components/LegalPages';
import InstitutionalDetails from './components/InstitutionalDetails';
import { institutionalInfo } from './lib/institutional-info';
import { isPublicationEditorPath, isPublicationsAdminPath } from './lib/publication-routes';
import './public.css';

const Dashboard = lazy(() => import('./components/admin/Dashboard'));
const MemberPortal = lazy(() => import('./components/member/MemberPortal'));
const Liturgy = lazy(() => import('./components/Liturgy'));
const LiturgyPreview = lazy(() => import('./components/Liturgy').then(({ LiturgyPreview }) => ({ default: LiturgyPreview })));
const Publications = lazy(() => import('./components/Publications'));
const PublicationTeasers = lazy(() => import('./components/Publications').then(({ PublicationTeasers }) => ({ default: PublicationTeasers })));
const SESSION_KEY = 'paroquia_session';
const COOKIE_KEY = 'paroquia_cookie_choice';
const viewPaths = { site: '/', clergy: '/paroquia/clero', communities: '/comunidades', agenda: '/agenda', liturgy: '/liturgia-diaria', publications: '/noticias', member: '/fiel', admin: '/secretaria', privacy: '/privacidade', terms: '/termos-de-uso', refund: '/contribuicoes-e-reembolsos', cookies: '/cookies' };
const viewTitles = { clergy: 'Pároco e diácono', communities: 'Comunidades', agenda: 'Agenda mensal', publications: 'Notícias e avisos', member: 'Portal do fiel', admin: 'Secretaria', privacy: 'Política de Privacidade', terms: 'Termos de Uso', refund: 'Contribuições e Reembolsos', cookies: 'Cookies', notFound: 'Página não encontrada' };
const isStaff = (role) => role === 'ADMIN' || role === 'SECRETARY';

function viewFromLocation() {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (isPublicationsAdminPath(pathname)) return 'admin';
  if (/^\/comunidades\/[a-z\d]+(?:-[a-z\d]+)*$/.test(pathname)) return 'community';
  if (/^\/noticias\/[a-z\d]+(?:-[a-z\d]+)*$/.test(pathname)) return 'publication';
  return Object.keys(viewPaths).find((view) => viewPaths[view] === pathname) || 'notFound';
}

function readSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    const value = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    return value?.token && value?.user ? value : null;
  } catch {
    return null;
  }
}

function storeSession(value) {
  try {
    if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // A sessão atual continua disponível em memória com armazenamento bloqueado.
  }
}

function readCookieChoice() {
  try { return localStorage.getItem(COOKIE_KEY); }
  catch { return null; }
}

function RouteLink({ to, navigate, onNavigate, children, ...props }) {
  return <a {...props} href={viewPaths[to]} onClick={(event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate?.();
    navigate(to);
  }}>{children}</a>;
}

function PortalHeader({ navigate }) {
  return <>
    <a className="skip-link" href="#portal-main">Pular para o conteúdo</a>
    <header className="portal-header">
      <div className="shell portal-header__content">
        <RouteLink className="brand brand--portal" to="site" navigate={navigate} aria-label="Santa Dulce, página inicial"><ParishMark /><span>Santa Dulce</span></RouteLink>
        <RouteLink className="button button--ghost button--small" to="site" navigate={navigate}>Voltar ao site</RouteLink>
      </div>
    </header>
  </>;
}

function PortalLoading() {
  return <main className="auth-page" id="portal-main" tabIndex="-1" role="status">Carregando sua área…</main>;
}

class PortalBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="auth-page" id="portal-main" tabIndex="-1"><section className="auth-card">
      <h1>Painel indisponível</h1>
      <p className="auth-card__lead" role="alert">Não foi possível carregar sua área. Recarregue a página para tentar novamente.</p>
      <button className="button button--primary" type="button" onClick={() => window.location.reload()}>Recarregar página</button>
      {this.props.showHomeLink && <a className="button button--ghost" href="/">Voltar ao site</a>}
    </section></main>;
  }
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const shouldFocus = useRef(false);
  const [view, setViewState] = useState(viewFromLocation);
  const [adminPath, setAdminPath] = useState(() => window.location.pathname.replace(/\/$/, ''));
  const [session, setSession] = useState(readSession);
  const activeToken = useRef(session?.token);
  const [sessionCheck, setSessionCheck] = useState(null);
  const [retryCheck, setRetryCheck] = useState(0);
  const [sessionNotice, setSessionNotice] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [cookieChoice, setCookieChoice] = useState(readCookieChoice);
  const token = session?.token;
  const user = session?.user;
  const allowAdminNavigation = useCallback(() => !isPublicationEditorPath(adminPath)
    || window.dispatchEvent(new Event('paroquia:before-admin-navigation', { cancelable: true })), [adminPath]);
  const navigateAdmin = useCallback((path, { replace = false, afterSave = false } = {}) => {
    if (path === adminPath) return true;
    if (!afterSave && !allowAdminNavigation()) return false;
    window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
    setAdminPath(path);
    window.scrollTo(0, 0);
    return true;
  }, [adminPath, allowAdminNavigation]);
  const setView = useCallback((nextView) => {
    const nextPath = viewPaths[nextView];
    if (!nextPath || !allowAdminNavigation()) return;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      shouldFocus.current = true;
      setViewState(nextView);
      setAdminPath(nextPath);
    } else if (window.location.hash) {
      window.history.pushState({}, '', `${nextPath}${window.location.search}`);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [allowAdminNavigation]);
  const saveSession = ({ token, user }) => {
    const nextSession = { token, user };
    activeToken.current = token;
    storeSession(nextSession);
    setSessionNotice('');
    setSession(nextSession);
  };
  const clearSession = useCallback((notice = '') => {
    activeToken.current = undefined;
    storeSession(null);
    setSessionCheck(null);
    setSession(null);
    setSessionNotice(notice);
  }, []);
  const logout = async () => {
    if (!token || loggingOut || !allowAdminNavigation()) return;
    setLoggingOut(true);
    try {
      await apiRequest('/logout', { method: 'POST', headers: authHeaders(token), suppressSessionExpired: true });
      if (activeToken.current === token) clearSession('Você saiu da sua conta.');
    } catch (error) {
      if (activeToken.current === token) clearSession(error.status === 401 ? 'Você saiu da sua conta.' : 'Você saiu deste navegador. A conexão caiu antes da confirmação do servidor.');
    } finally {
      setLoggingOut(false);
    }
  };
  useEffect(() => {
    if (!menuOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    const desktop = window.matchMedia('(width > 1100px)');
    const closeOnDesktop = (event) => { if (event.matches) setMenuOpen(false); };
    document.addEventListener('keydown', closeOnEscape);
    desktop.addEventListener('change', closeOnDesktop);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      desktop.removeEventListener('change', closeOnDesktop);
    };
  }, [menuOpen]);
  const updateUser = (user) => {
    if (activeToken.current !== token) return;
    const nextSession = { token, user };
    storeSession(nextSession);
    setSession(nextSession);
  };
  const changeCookieChoice = (choice) => {
    try {
      if (choice) localStorage.setItem(COOKIE_KEY, choice);
      else localStorage.removeItem(COOKIE_KEY);
    } catch {
      // A escolha permanece disponível durante esta visita.
    }
    setCookieChoice(choice);
  };
  useEffect(() => {
    const expire = (event) => {
      if (event.detail?.token && event.detail.token === activeToken.current) clearSession(event.detail.notice || 'Sua sessão foi encerrada. Entre novamente.');
    };
    window.addEventListener('paroquia:session-expired', expire);
    return () => window.removeEventListener('paroquia:session-expired', expire);
  }, [clearSession]);
  useEffect(() => {
    const syncLocation = () => {
      const path = window.location.pathname.replace(/\/$/, '');
      if (path !== adminPath && !allowAdminNavigation()) {
        window.history.pushState(null, '', adminPath);
        return;
      }
      setMenuOpen(false);
      setViewState(viewFromLocation());
      setAdminPath(path);
    };
    window.addEventListener('popstate', syncLocation);
    return () => window.removeEventListener('popstate', syncLocation);
  }, [adminPath, allowAdminNavigation]);
  useEffect(() => {
    if (view !== 'liturgy') document.title = viewTitles[view] ? `${viewTitles[view]} | ${institutionalInfo.displayName}` : institutionalInfo.displayName;
    if (shouldFocus.current) {
      document.querySelector('main')?.focus({ preventScroll: true });
      shouldFocus.current = false;
    }
  }, [view]);
  useEffect(() => {
    if (view !== 'admin' && view !== 'member' && view !== 'notFound') return undefined;
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.append(robots);
    return () => robots.remove();
  }, [view]);
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    apiRequest('/me', { headers: authHeaders(token), suppressSessionExpired: true, signal: controller.signal })
      .then(({ user }) => {
        if (controller.signal.aborted || activeToken.current !== token) return;
        const nextSession = { token, user };
        storeSession(nextSession);
        setSession(nextSession);
        setSessionCheck({ token });
      })
      .catch((error) => {
        if (controller.signal.aborted || activeToken.current !== token) return;
        if (error.status === 401) clearSession('Sua sessão foi encerrada. Entre novamente.');
        else setSessionCheck({ token, error: error.message });
      });
    return () => controller.abort();
  }, [token, retryCheck, clearSession]);
  useEffect(() => {
    if (!token) return undefined;
    let delay = 0;
    try {
      const [, payload] = token.split('.');
      const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
      delay = Math.max(0, exp * 1000 - Date.now());
    } catch {
      // Um token ilegível precisa ser removido.
    }
    const timer = window.setTimeout(() => {
      if (activeToken.current === token) clearSession('Sua sessão expirou. Entre novamente.');
    }, delay);
    return () => window.clearTimeout(timer);
  }, [token, clearSession]);

  const sessionReady = Boolean(token && sessionCheck?.token === token && !sessionCheck.error);
  if (view === 'admin' || view === 'member') {
    const staffView = view === 'admin';
    const authorized = staffView ? isStaff(user?.role) : user?.role === 'MEMBER';
    const Portal = staffView ? Dashboard : MemberPortal;
    const staffConsole = staffView && authorized && sessionReady;
    const portalClass = staffConsole ? 'portal-page--console' : staffView ? 'portal-page--staff' : 'portal-page--member';
    return <div className={`portal-page ${portalClass}`}>{!staffConsole && <PortalHeader navigate={setView} />}{
      token && sessionCheck?.token === token && sessionCheck.error
        ? <main className="auth-page" id="portal-main" tabIndex="-1"><section className="auth-card"><h1>Não foi possível validar a sessão</h1><p className="alert alert--error" role="alert">{sessionCheck.error}</p><button className="button button--primary" type="button" onClick={() => { setSessionCheck(null); setRetryCheck((value) => value + 1); }}>Tentar novamente</button><button className="text-button auth-card__switch" type="button" onClick={logout} disabled={loggingOut}>Sair</button></section></main>
        : token && !sessionReady
          ? <PortalLoading />
          : authorized && sessionReady
            ? <PortalBoundary key={view} showHomeLink={staffConsole}><Suspense fallback={<PortalLoading />}><Portal token={token} user={user} onUserUpdate={updateUser} onLogout={logout} loggingOut={loggingOut} onNavigateHome={() => setView('site')} adminPath={adminPath} navigateAdmin={navigateAdmin} /></Suspense></PortalBoundary>
            : <PortalAuth key={view} staff={staffView} onAuthSuccess={saveSession} sessionNotice={sessionNotice} />
    }</div>;
  }


  const closeMenu = () => setMenuOpen(false);
  const isHome = view === 'site';
  const isAgenda = view === 'agenda';
  const isLiturgy = view === 'liturgy';
  const isPublications = view === 'publications' || view === 'publication';
  const isCommunities = view === 'communities' || view === 'community';
  const notFound = view === 'notFound';
  const mainId = isHome ? 'main-content' : view === 'clergy' ? 'clergy-main' : isAgenda ? 'agenda-main' : isLiturgy ? 'liturgy-main' : isPublications ? 'publications-main' : isCommunities ? 'communities-main' : notFound ? 'not-found-main' : 'legal-main';

  return <div className="site-page public-site">
    <a className="skip-link" href={`#${mainId}`}>Pular para o conteúdo</a>
    <header className="site-header" onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeMenu();
    }}>
      <div className="shell site-header__content">
        <RouteLink className="public-brand" to="site" navigate={setView} onNavigate={closeMenu}>
          <ParishMark className="public-brand__mark" />
          <span><small>Paróquia</small><strong>Santa Dulce dos Pobres</strong></span>
        </RouteLink>
        <button ref={menuButtonRef} className="menu-button" type="button" aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'} aria-expanded={menuOpen} aria-controls="site-nav" onClick={() => setMenuOpen((open) => !open)}><Icon name={menuOpen ? 'x' : 'menu'} size={19} /><span>Menu</span></button>
        <nav id="site-nav" className={`site-nav ${menuOpen ? 'site-nav--open' : ''}`} aria-label="Navegação principal">
          <a href={isHome ? '#comunidade' : '/#comunidade'} onClick={closeMenu}>A paróquia</a>
          <RouteLink to="clergy" navigate={setView} onNavigate={closeMenu} aria-current={view === 'clergy' ? 'page' : undefined}>Párocos</RouteLink>
          <RouteLink to="communities" navigate={setView} onNavigate={closeMenu} aria-current={isCommunities ? 'page' : undefined}>Comunidades</RouteLink>
          <RouteLink to="agenda" navigate={setView} onNavigate={closeMenu} aria-current={isAgenda ? 'page' : undefined}>Agenda do mês</RouteLink>
          <RouteLink to="liturgy" navigate={setView} onNavigate={closeMenu} aria-current={isLiturgy ? 'page' : undefined}>Liturgia Diária</RouteLink>
          <RouteLink to="publications" navigate={setView} onNavigate={closeMenu} aria-current={isPublications ? 'page' : undefined}>Notícias e avisos</RouteLink>
          <a href={isHome ? '#contribua' : '/#contribua'} onClick={closeMenu}>Dízimo e doações</a>
          <div className="public-access">
            <RouteLink className="button button--primary button--small" to="member" navigate={setView} onNavigate={closeMenu}><Icon name="user" size={17} />Área do fiel</RouteLink>
          </div>
        </nav>
      </div>
    </header>

    {isHome && <main id={mainId} tabIndex="-1">
      <section id="inicio" className="public-hero">
        <div className="shell public-hero__layout">
          <div className="public-hero__intro">
            <h1>Paróquia Santa Dulce <em>dos Pobres</em></h1>
            <p>Encontre os horários das missas e acompanhe a programação da comunidade.</p>
            <div className="public-hero__actions">
              <RouteLink className="button button--primary" to="agenda" navigate={setView}><Icon name="calendar" size={19} />Consultar agenda do mês</RouteLink>
              <a href="#comunidade" className="public-arrow-link">A vida na paróquia <Icon name="arrowRight" size={17} /></a>
            </div>
          </div>
          <figure className="public-portrait">
            <img src="/santadulce.jpeg" alt="Santa Dulce dos Pobres ao lado de crianças" width="835" height="835" fetchPriority="high" />
            <figcaption>Santa Dulce dos Pobres</figcaption>
          </figure>
        </div>
      </section>

      <MonthlyAgenda compact onOpenAgenda={() => setView('agenda')} />

      <section id="comunidade" className="public-community" aria-labelledby="community-title" tabIndex="-1">
        <div className="shell public-community__layout">
          <div className="public-community__intro">
            <h2 id="community-title">A vida na paróquia</h2>
            <p>A paróquia é lugar de celebrar a fé e cuidar uns dos outros. O exemplo de Santa Dulce dos Pobres dá sentido a esse compromisso.</p>
            {institutionalInfo.communityPhoto && <img className="public-community__photo" {...institutionalInfo.communityPhoto} loading="lazy" decoding="async" />}
          </div>
          <div className="public-community__themes">
            <div className="public-community__lead">
              <h3>Celebração e oração</h3><p>Na missa, a comunidade se reúne em oração.</p>
              <RouteLink className="public-arrow-link" to="agenda" navigate={setView}>Consultar horários das missas <Icon name="arrowRight" size={16} /></RouteLink>
            </div>
            <div className="public-community__pair">
              <div><h3>Vida comunitária</h3><p>Os encontros são uma oportunidade de conhecer quem vive e participa da comunidade.</p></div>
              <div><h3>Serviço e acolhimento</h3><p>O exemplo de Santa Dulce nos chama a olhar para quem precisa de cuidado.</p></div>
            </div>
          </div>
        </div>
      </section>

      <Suspense fallback={null}><LiturgyPreview onOpen={() => setView('liturgy')} /></Suspense>
      <Suspense fallback={null}><PublicationTeasers /></Suspense>

      <section id="contribua" className="public-contributions" aria-labelledby="contribution-title" tabIndex="-1">
        <div className="shell public-contributions__layout">
          <div className="public-contributions__guide">
            <h2 id="contribution-title">Dízimo e doações</h2>
            <p>A contribuição é voluntária. O registro aqui prepara as instruções para o Pix.</p>
            <ol className="public-pix-steps">
              <li><strong>Registre a contribuição</strong><span>Escolha o tipo, informe o valor e gere as instruções Pix.</span></li>
              <li><strong>Faça o Pix pelo seu banco</strong><span>Copie a chave e confira o destinatário antes de concluir o pagamento.</span></li>
              <li><strong>Aguarde a conferência</strong><span>A secretaria confirma o registro após verificar o recebimento.</span></li>
            </ol>
            <RouteLink to="refund" navigate={setView} className="public-arrow-link">Contribuições e reembolsos <Icon name="arrowRight" size={17} /></RouteLink>
          </div>
          {token && user?.role === 'MEMBER' && !sessionReady
            ? <div className="donation-card public-donation-card"><p role="status">{sessionCheck?.error || 'Validando sua sessão…'}</p><RouteLink to="member" navigate={setView} className="button button--ghost">Abrir portal do fiel</RouteLink></div>
            : <TitheForm key={user?.id || 'public'} title="Registrar contribuição" token={sessionReady && user?.role === 'MEMBER' ? token : null} />}
        </div>
      </section>
    </main>}

    {isAgenda && <main id={mainId} tabIndex="-1"><MonthlyAgenda onBack={() => setView('site')} /></main>}
    {view === 'clergy' && <ParishClergy mainId={mainId} />}
    {isLiturgy && <main id={mainId} tabIndex="-1">
      <Suspense fallback={<p className="shell" role="status">Carregando a Liturgia Diária…</p>}><Liturgy /></Suspense>
    </main>}
    {isCommunities && <Communities slug={view === 'community' ? window.location.pathname.split('/')[2] : undefined} mainId={mainId} />}
    {isPublications && <Suspense fallback={<main id={mainId} tabIndex="-1" className="shell"><p role="status">Carregando publicações…</p></main>}>
      <Publications mainId={mainId} slug={view === 'publication' ? window.location.pathname.split('/')[2] : undefined} />
    </Suspense>}
    {notFound && <main id={mainId} className="legal-page public-not-found" tabIndex="-1">
      <div className="shell legal-content">
        <p className="public-page-label">Erro 404</p>
        <h1>Página não encontrada</h1>
        <p>Confira o endereço ou volte à página inicial.</p>
        <RouteLink className="button button--primary" to="site" navigate={setView}>Voltar ao início <Icon name="arrowRight" size={17} /></RouteLink>
      </div>
    </main>}
    {!isHome && view !== 'clergy' && !isAgenda && !isLiturgy && !isPublications && !isCommunities && !notFound && <LegalPages page={view} onBack={() => setView('site')} />}
    <SiteFooter navigate={setView} onCookieSettings={() => changeCookieChoice(null)} />
    {!cookieChoice && <CookieBanner onChoice={changeCookieChoice} navigate={setView} />}
  </div>;
}

function SiteFooter({ navigate, onCookieSettings }) {
  return <footer className="site-footer">
    <div className="shell footer-grid">
      <RouteLink className="public-brand public-brand--footer" to="site" navigate={navigate}>
        <ParishMark className="public-brand__mark" />
        <span><small>Paróquia</small><strong>Santa Dulce dos Pobres</strong></span>
      </RouteLink>
      <div>
        <h2>Contato institucional</h2>
        <address className="institutional-details"><InstitutionalDetails /></address>
      </div>
      <nav className="public-footer-shortcuts" aria-label="Atalhos do site">
        <h2>Acesso rápido</h2>
        <RouteLink to="agenda" navigate={navigate}>Agenda paroquial</RouteLink>
        <RouteLink to="clergy" navigate={navigate}>Párocos</RouteLink>
        <RouteLink to="communities" navigate={navigate}>Comunidades</RouteLink>
        <RouteLink to="liturgy" navigate={navigate}>Liturgia Diária</RouteLink>
        <RouteLink to="publications" navigate={navigate}>Notícias e avisos</RouteLink>
        <RouteLink to="member" navigate={navigate}>Portal do fiel</RouteLink>
      </nav>
    </div>
    <div className="shell public-footer-bar">
      <p>© {new Date().getFullYear()} {institutionalInfo.displayName}</p>
      <nav className="legal-links" aria-label="Informações legais">
        <RouteLink to="privacy" navigate={navigate}>Privacidade</RouteLink>
        <RouteLink to="terms" navigate={navigate}>Termos de uso</RouteLink>
        <RouteLink to="refund" navigate={navigate}>Contribuições e reembolsos</RouteLink>
        <RouteLink to="cookies" navigate={navigate}>Cookies</RouteLink>
        <button type="button" onClick={onCookieSettings}>Preferências de cookies</button>
      </nav>
    </div>
  </footer>;
}

function CookieBanner({ onChoice, navigate }) {
  return <aside className="cookie-banner" aria-label="Preferências de cookies">
    <p>Usamos armazenamento local para manter a sessão e salvar sua preferência. <RouteLink className="inline-link" to="cookies" navigate={navigate}>Saiba mais</RouteLink></p>
    <div><button type="button" className="button button--ghost button--small" onClick={() => onChoice('rejected')}>Recusar não essenciais</button><button type="button" className="button button--primary button--small" onClick={() => onChoice('accepted')}>Aceitar</button></div>
  </aside>;
}
