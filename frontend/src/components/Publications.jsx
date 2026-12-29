import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { apiMediaUrl } from '../lib/publication-media';
import { dateTimeInput } from '../lib/format';
import Icon from './ui/Icon';
import './publications.css';

const listingPath = '/noticias';
const detailPath = (slug) => `${listingPath}/${encodeURIComponent(slug)}`;
const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Bahia' });
const eventFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Bahia' });
const importanceLabels = { INFO: 'Informativo', IMPORTANT: 'Importante', URGENT: 'Urgente' };

function safeExternal(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

function inline(text = '') {
  const marks = /\[([^\]\r\n]+)\]\((https:\/\/[^\s()]+)\)|\*\*([^*\r\n]+)\*\*|\*([^*\r\n]+)\*/gu;
  const result = [];
  let offset = 0;
  for (const match of text.matchAll(marks)) {
    result.push(text.slice(offset, match.index));
    const [literal, label, address, bold, italic] = match;
    const href = safeExternal(address);
    result.push(href ? <a key={match.index} href={href}>{label}</a> : bold ? <strong key={match.index}>{bold}</strong> : italic ? <em key={match.index}>{italic}</em> : literal);
    offset = match.index + literal.length;
  }
  result.push(text.slice(offset));
  return result;
}

function Figure({ image, eager = false, decorative = false, preview = false }) {
  const source = apiMediaUrl(image?.url, { preview });
  if (!source) return null;
  return <figure className="publication-figure">
    <img src={source} alt={decorative ? '' : image.alt || ''} loading={eager ? 'eager' : 'lazy'} decoding="async" />
    {!decorative && (image.caption || image.credit) && <figcaption>{[image.caption, image.credit].filter(Boolean).join(' · ')}</figcaption>}
  </figure>;
}

const coverFor = (item) => ({ url: item.coverUrl, alt: item.coverAlt, caption: item.coverCaption, credit: item.coverCredit });

export function PublicationContent({ blocks = [], preview = false }) {
  return <div className="publication-prose">{blocks.map(({ type, text, url, alt, caption, credit }, index) => {
    if (type === 'heading') return <h2 key={index}>{inline(text)}</h2>;
    if (type === 'quote') return <blockquote key={index}>{inline(text)}</blockquote>;
    if (type === 'image') return <Figure key={index} image={{ url, alt, caption, credit }} preview={preview} />;
    if (type === 'divider') return <hr key={index} />;
    if (type === 'link') return safeExternal(url) && <p key={index}><a href={safeExternal(url)}>{text}</a></p>;
    if (type === 'list' || type === 'orderedList') {
      const List = type === 'orderedList' ? 'ol' : 'ul';
      return <List key={index}>{(text || '').split(/\r?\n/).filter(Boolean).map((line, lineIndex) => <li key={lineIndex}>{inline(line)}</li>)}</List>;
    }
    return type === 'paragraph' ? <p key={index}>{inline(text)}</p> : null;
  })}</div>;
}

function DateLabel({ value }) {
  return value && <time dateTime={value}>{dateFormatter.format(new Date(value))}</time>;
}

function PublicationLabel({ item }) {
  return <p className="publication-label" data-importance={item.type === 'NOTICE' ? item.importance : undefined}>
    {item.type === 'NOTICE' ? ['Aviso', importanceLabels[item.importance], item.category?.name].filter(Boolean).join(' · ') : item.category?.name || 'Notícia'}
  </p>;
}

function Sharing({ item }) {
  const [feedback, setFeedback] = useState('');
  const url = new URL(detailPath(item.slug), window.location.origin).href;
  async function nativeShare() {
    try { await navigator.share({ title: item.title, url }); }
    catch (error) { if (error.name !== 'AbortError') setFeedback('Use as opções de copiar link ou WhatsApp.'); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setFeedback('Link copiado.'); }
    catch { setFeedback(url); }
  }
  return <div className="publication-share" role="group" aria-label="Compartilhar publicação">
    {typeof navigator.share === 'function' && <button type="button" className="button button--ghost" onClick={nativeShare}>Compartilhar</button>}
    <button type="button" className="button button--ghost" onClick={copy}>Copiar link</button>
    <a className="button button--ghost" href={`https://wa.me/?text=${encodeURIComponent(url)}`} rel="noopener noreferrer" target="_blank">WhatsApp</a>
    <p role="status">{feedback}</p>
  </div>;
}

function EventNote({ event }) {
  if (!event?.startsAt) return null;
  const query = new URLSearchParams({ month: dateTimeInput(event.startsAt).slice(0, 7) });
  if (event.community?.slug) query.set('community', event.community.slug);
  return <section className="publication-related-event">
    <h2>Evento relacionado</h2>
    <p><strong>{event.title}</strong> · <time dateTime={event.startsAt}>{eventFormatter.format(new Date(event.startsAt))}</time>{event.community?.name && ` · ${event.community.name}`}</p>
    <a href={`/agenda?${query}${event.id ? `#evento-${encodeURIComponent(event.id)}` : ''}`}>Ver na agenda paroquial</a>
  </section>;
}

export function PublicationArticle({ item, preview = false }) {
  const title = item.title || 'Publicação sem título';
  const Heading = preview ? 'h2' : 'h1';
  const updateVisible = item.updatedAt && item.publishAt && dateFormatter.format(new Date(item.updatedAt)) !== dateFormatter.format(new Date(item.publishAt)) && item.updatedAt > item.publishAt;
  return <article className="publication-article">
    <header>
      <PublicationLabel item={item} />
      <Heading>{title}</Heading>
      {item.subtitle && <p className="publication-subtitle">{item.subtitle}</p>}
      <div className="publication-meta">
        {item.publishAt && <span>Publicado em <DateLabel value={item.publishAt} /></span>}
        {item.authorName && <span>{item.authorName}</span>}
        {updateVisible && <span>Atualizado em <DateLabel value={item.updatedAt} /></span>}
      </div>
    </header>
    <Figure image={coverFor(item)} eager preview={preview} />
    <PublicationContent blocks={Array.isArray(item.content) ? item.content : []} preview={preview} />
    {item.gallery?.some(({ url }) => apiMediaUrl(url, { preview })) && <section className="publication-gallery" aria-label="Galeria de fotografias">
      <h2>Galeria</h2><div>{item.gallery.map((image, index) => <Figure key={index} image={image} preview={preview} />)}</div>
    </section>}
    {!preview && item.community?.slug && <p className="publication-community">Comunidade relacionada <a href={`/comunidades/${encodeURIComponent(item.community.slug)}`}>{item.community.name}</a></p>}
    {!preview && <EventNote event={item.event} />}
    {!preview && <Sharing item={item} />}
  </article>;
}

function usePublicationResource(path) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    apiRequest(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setResult({ path, attempt, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ path, attempt, error });
    });
    return () => controller.abort();
  }, [path, attempt]);
  return { ...(result?.path === path && result?.attempt === attempt ? result : { loading: Boolean(path) }), retry: () => setAttempt((value) => value + 1) };
}

function ListItem({ item, prominent = false }) {
  const Title = prominent ? 'h2' : 'h3';
  return <article className="publication-list-item" data-prominent={prominent || undefined}>
    <div>
      <PublicationLabel item={item} />
      <Title><a href={detailPath(item.slug)}>{item.title}</a></Title>
      {item.summary && <p>{item.summary}</p>}
      <div className="publication-meta"><DateLabel value={item.publishAt} />{item.community?.name && <span>{item.community.name}</span>}</div>
    </div>
    <Figure image={coverFor(item)} decorative eager={prominent} />
  </article>;
}

function NoticeList({ items }) {
  if (!items.length) return null;
  return <section className="publication-notices" aria-label="Avisos importantes">
    <h2>Avisos importantes</h2>
    <ul>{items.map((item) => <li key={item.slug} data-importance={item.importance}>
      <PublicationLabel item={item} /><h3><a href={detailPath(item.slug)}>{item.title}</a></h3><p>{item.summary}</p>
    </li>)}</ul>
  </section>;
}

const listQuery = (filters) => new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
const readFilters = () => {
  const query = new URLSearchParams(window.location.search);
  return Object.fromEntries(['q', 'type', 'category', 'community', 'page'].map((key) => [key, query.get(key) || '']));
};

function Listing() {
  const [filters, setFilters] = useState(readFilters);
  const [search, setSearch] = useState(filters.q);
  const list = usePublicationResource(`/publications?${listQuery(filters)}`);
  const categories = usePublicationResource('/publication-categories');
  const communities = usePublicationResource('/communities');
  const showHighlights = !Object.values(filters).some(Boolean);
  const highlights = usePublicationResource(showHighlights ? '/publications?featured=true&limit=1' : null);
  const notices = usePublicationResource(showHighlights ? '/publications?type=NOTICE&important=true&limit=3' : null);
  const update = (next) => {
    const query = listQuery(next);
    window.history.replaceState(null, '', `${listingPath}${query ? `?${query}` : ''}`);
    setFilters(next);
  };
  const change = (key, value) => update({ ...filters, [key]: value, page: '' });
  const featured = highlights.data?.items?.[0];
  const important = (notices.data?.items || []).filter((item) => item.importance !== 'INFO' && item.slug !== featured?.slug);
  const visible = (list.data?.items || []).filter((item) => item.slug !== featured?.slug && !important.some((notice) => notice.slug === item.slug));
  return <>
    <header className="publication-directory-heading"><h1>Notícias e avisos</h1><p>Acompanhe as notícias da paróquia, das comunidades e os comunicados da secretaria.</p></header>
    {important.length > 0 && <NoticeList items={important} />}
    {featured && <ListItem item={featured} prominent />}
    <form className="publication-filters" onSubmit={(event) => { event.preventDefault(); change('q', search.trim()); }}>
      <div className="publication-search"><label className="field"><span>Buscar publicações</span><input type="search" value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} /></label><button type="submit" className="button button--primary">Buscar</button></div>
      <label className="field"><span>Tipo</span><select value={filters.type || ''} onChange={(event) => change('type', event.target.value)}><option value="">Todos</option><option value="NEWS">Notícias</option><option value="NOTICE">Avisos</option></select></label>
      <label className="field"><span>Categoria</span><select value={filters.category || ''} onChange={(event) => change('category', event.target.value)}><option value="">Todas</option>{(categories.data || []).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      <label className="field"><span>Comunidade</span><select value={filters.community || ''} onChange={(event) => change('community', event.target.value)}><option value="">Todas</option>{(communities.data || []).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      {(search || Object.values(filters).some(Boolean)) && <button type="button" className="button button--ghost publication-clear" onClick={() => { setSearch(''); update({}); }}>Limpar filtros</button>}
    </form>
    {list.loading && <p role="status">Carregando publicações…</p>}
    {list.error && <RequestError retry={list.retry} />}
    {list.data && <section className="publication-list" aria-label="Publicações recentes">
      {visible.length > 0 && <h2>{showHighlights ? 'Publicações recentes' : 'Resultado da busca'}</h2>}
      {visible.map((item) => <ListItem item={item} key={item.slug} />)}
      {visible.length === 0 && !featured && important.length === 0 && <p>Nenhuma publicação encontrada.</p>}
      {list.data.pages > 1 && <nav className="publication-paging" aria-label="Paginação">
        <button type="button" className="button button--ghost" disabled={list.data.page <= 1} onClick={() => update({ ...filters, page: String(list.data.page - 1) })}>Anterior</button>
        <span>Página {list.data.page} de {list.data.pages}</span>
        <button type="button" className="button button--ghost" disabled={list.data.page >= list.data.pages} onClick={() => update({ ...filters, page: String(list.data.page + 1) })}>Próxima</button>
      </nav>}
    </section>}
  </>;
}

function RequestError({ retry }) {
  return <div className="publication-request-error"><p role="alert">Não foi possível carregar as publicações.</p><button type="button" className="button button--ghost" onClick={retry}>Tentar novamente</button></div>;
}

function Detail({ slug }) {
  const { data, error, loading, retry } = usePublicationResource(`/publications/${encodeURIComponent(slug)}`);
  useEffect(() => {
    if (data) document.title = `${data.seoTitle || data.title} | Paróquia Santa Dulce dos Pobres`;
  }, [data]);
  if (loading) return <p role="status">Carregando publicação…</p>;
  if (error?.status === 404) return <header className="publication-directory-heading"><h1>Publicação não encontrada</h1><a href={listingPath}>Voltar para notícias e avisos</a></header>;
  if (error) return <RequestError retry={retry} />;
  return data && <>
    <PublicationArticle item={data} />
    {data.related?.length > 0 && <section className="publication-list publication-related" aria-label="Publicações relacionadas">
      <h2>Publicações relacionadas</h2>{data.related.map((item) => <ListItem item={item} key={item.slug} />)}
    </section>}
  </>;
}

export function PublicationTeasers({ community }) {
  const recent = usePublicationResource(`/publications?${listQuery({ community, type: community ? null : 'NEWS', limit: 3 })}`);
  const featured = usePublicationResource(community ? null : '/publications?type=NEWS&featured=true&limit=1');
  const notices = usePublicationResource(community ? null : '/publications?type=NOTICE&featured=true&important=true&limit=2');
  const lead = featured.data?.items?.find((item) => item.type === 'NEWS');
  const important = (notices.data?.items || []).filter((item) => item.importance !== 'INFO').slice(0, 2);
  const items = [...(lead ? [lead] : []), ...(recent.data?.items || [])].filter((item, index, all) => all.findIndex(({ slug }) => slug === item.slug) === index && !important.some(({ slug }) => slug === item.slug)).slice(0, 3);
  if (!items.length && !important.length) return null;
  return <section className={community ? 'publication-teasers publication-teasers--community' : 'publication-teasers'} aria-label={community ? 'Notícias da comunidade' : 'Notícias e avisos recentes'}>
    <div className={community ? undefined : 'shell'}>
      <header><h2>{community ? 'Notícias da comunidade' : 'Notícias e avisos'}</h2><a className="public-arrow-link" href={`${listingPath}${community ? `?community=${encodeURIComponent(community)}` : ''}`}>Ver todas as notícias <Icon name="arrowRight" size={17} /></a></header>
      <NoticeList items={important} />
      <div className="publication-list">{items.map((item) => <ListItem key={item.slug} item={item} />)}</div>
    </div>
  </section>;
}

export default function Publications({ mainId, slug }) {
  return <main className="publication-page" id={mainId} tabIndex="-1">
    <div className="shell">
      <nav aria-label="Localização no site" className="publication-breadcrumb"><a href="/">Início</a><span aria-hidden="true">/</span>{slug ? <><a href={listingPath}>Notícias e avisos</a><span aria-hidden="true">/</span><span aria-current="page">Publicação</span></> : <span aria-current="page">Notícias e avisos</span>}</nav>
      {slug ? <Detail key={slug} slug={slug} /> : <Listing />}
    </div>
  </main>;
}
