import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../lib/api';
import { dateTimeInput, localDate, localDateTime } from '../lib/format';
import { communityPath, communityTypes, directions, eventKinds, hasCoordinates, massFrequencies, placeAddress, weekdays } from '../lib/communities';
import { institutionalInfo } from '../lib/institutional-info';
import { bahiaDateKey, liturgicalPath } from '../lib/liturgical-date';
import LiturgyEventLink from './LiturgyEventLink';
import Icon from './ui/Icon';
import './communities.css';

const PublicationTeasers = lazy(() => import('./Publications').then(({ PublicationTeasers }) => ({ default: PublicationTeasers })));

function useCommunityData(slug) {
  const [result, setResult] = useState({ key: null });
  const [retry, setRetry] = useState(0);
  const key = `${slug || ''}:${retry}`;
  useEffect(() => {
    const controller = new AbortController();
    apiRequest(slug ? `/communities/${encodeURIComponent(slug)}` : '/communities', { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ key, data }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ key, error }); });
    return () => controller.abort();
  }, [slug, key]);
  return { ...(result.key === key ? result : { loading: true }), refresh: () => setRetry((current) => current + 1) };
}

const nameOfParish = institutionalInfo.displayName;
function CommunityMetadata({ item, missing, slug }) {
  useEffect(() => {
    if (slug && !item && !missing) return undefined;
    const title = item?.name || (missing ? 'Comunidade não encontrada' : 'Comunidades');
    const oldTitle = document.title;
    const inserted = [];
    const update = (tag, attributes, selector) => {
      const existing = document.head.querySelector(selector);
      const node = existing?.cloneNode() ?? document.createElement(tag);
      Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
      if (existing) existing.replaceWith(node);
      else document.head.append(node);
      inserted.push([node, existing]);
    };
    const description = item?.summary || `Conheça ${item?.name || 'as comunidades'} da ${nameOfParish}.`;
    const url = new URL(slug ? communityPath(slug) : '/comunidades', window.location.origin).href;
    document.title = `${title} | ${nameOfParish}`;
    if (missing) update('meta', { name: 'robots', content: 'noindex, nofollow' }, 'meta[name="robots"]');
    else {
      update('link', { rel: 'canonical', href: url }, 'link[rel="canonical"]');
      update('meta', { name: 'description', content: description }, 'meta[name="description"]');
      for (const [property, content] of Object.entries({ 'og:title': title, 'og:description': description, 'og:url': url, 'og:type': 'website', ...(item?.images[0] ? { 'og:image': new URL(item.images[0].url, url).href } : {}) })) {
        update('meta', { property, content }, `meta[property="${property}"]`);
      }
    }
    return () => {
      document.title = oldTitle;
      inserted.forEach(([node, previous]) => previous ? node.replaceWith(previous) : node.remove());
    };
  }, [item, missing, slug]);
  return null;
}

const searchTerm = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

function CommunityPhoto({ photo, className, eager = false, decorative = false }) {
  const [failedUrl, setFailedUrl] = useState('');
  return failedUrl !== photo.url && <img className={className} src={photo.url} alt={decorative ? '' : photo.alt}
    loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" onError={() => setFailedUrl(photo.url)} />;
}

function CommunityList({ items }) {
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('');
  const districts = useMemo(() => [...new Set(items.map((item) => item.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [items]);
  const visible = items.filter((item) => searchTerm(item.name).includes(searchTerm(search)) && (!district || item.district === district));
  return <>
    {items.length >= 5 && <div className="community-filters">
      <label className="field"><span>Buscar comunidade</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {districts.length > 1 && <label className="field"><span>Bairro</span><select value={district} onChange={(event) => setDistrict(event.target.value)}>
        <option value="">Todos os bairros</option>{districts.map((value) => <option key={value}>{value}</option>)}
      </select></label>}
    </div>}
    {!visible.length && <p className="community-message">{items.length ? 'Nenhuma comunidade corresponde aos filtros.' : 'Ainda não há comunidades publicadas.'}</p>}
    <div className="community-directory">{visible.map((item) => <article className="community-directory__item" key={item.slug} data-matrix={item.type === 'MATRIX' || undefined}>
      {item.photo && <CommunityPhoto photo={item.photo} decorative />}
      <div>
        <p className="community-kicker">{communityTypes[item.type]}{item.district && ` · ${item.district}`}{!item.district && item.city && ` · ${item.city}`}</p>
        <h2><a href={communityPath(item.slug)}>{item.name}</a></h2>
        {item.summary && <p>{item.summary}</p>}
        {item.nextEvent && <p className="community-next"><strong>Próxima celebração</strong> {item.nextEvent.title} · <time dateTime={item.nextEvent.startsAt}>{localDateTime(item.nextEvent.startsAt)}</time></p>}
        <a className="public-arrow-link" href={communityPath(item.slug)} aria-label={`Conhecer a comunidade ${item.name}`}>Conhecer a comunidade <Icon name="arrowRight" size={17} /></a>
      </div>
    </article>)}</div>
  </>;
}

function Location({ item }) {
  const [mapOpen, setMapOpen] = useState(false);
  const [copyNotice, setCopyNotice] = useState('');
  const address = placeAddress(item);
  const route = directions(item);
  if (!address && !route) return null;
  const coordinates = hasCoordinates(item);
  const bounds = coordinates && [Math.max(-180, item.longitude - 0.007), Math.max(-90, item.latitude - 0.005), Math.min(180, item.longitude + 0.007), Math.min(90, item.latitude + 0.005)].join(',');
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setCopyNotice('Endereço copiado.'); }
    catch { setCopyNotice('Selecione e copie o endereço exibido.'); }
  };
  return <section className="community-section" aria-labelledby="community-location">
    <h2 id="community-location">Localização</h2>
    {address && <address>{address}</address>}
    <div className="community-actions">
      {route && <a className="button button--primary" href={route} target="_blank" rel="noopener noreferrer">Como chegar <Icon name="external" size={16} /></a>}
      {address && <button type="button" className="button button--ghost" onClick={copy}>Copiar endereço</button>}
      {coordinates && <button type="button" className="button button--ghost" aria-expanded={mapOpen} aria-controls="community-map" onClick={() => setMapOpen((value) => !value)}>{mapOpen ? 'Fechar mapa' : 'Mostrar mapa'}</button>}
    </div>
    <p role="status">{copyNotice}</p>
    {coordinates && <div id="community-map" hidden={!mapOpen}>
      {mapOpen && <iframe title={`Mapa de ${item.name}`} src={`https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bounds)}&layer=mapnik&marker=${item.latitude}%2C${item.longitude}`} loading="lazy" referrerPolicy="no-referrer" />}
      <p>© <a href="https://www.openstreetmap.org/copyright">Colaboradores do OpenStreetMap</a></p>
    </div>}
  </section>;
}

function EventList({ title, events }) {
  return events.length > 0 && <div className="community-event-group"><h3>{title}</h3><ul className="community-lines">{events.map((event) => <li key={event.id}>
    <time dateTime={event.startsAt}>{localDateTime(event.startsAt)}</time>
    <div><strong>{event.title}</strong><p>{eventKinds[event.kind]} · {event.celebrant}</p>{event.notes && <p>{event.notes}</p>}
      {event.kind === 'MASS' && <LiturgyEventLink date={bahiaDateKey(event.startsAt)} />}
    </div>
  </li>)}</ul></div>;
}

function CommunityDetail({ item }) {
  const [hero, ...gallery] = item.images;
  const targetMonth = item.events[0] ? `&month=${dateTimeInput(item.events[0].startsAt).slice(0, 7)}` : '';
  const agenda = `/agenda?community=${encodeURIComponent(item.slug)}${targetMonth}`;
  return <>
    <header className="community-heading">
      <div><p className="community-kicker">{communityTypes[item.type]}{item.district && ` · ${item.district}`}</p>
        <h1>{item.name}</h1>{item.summary && <p>{item.summary}</p>}
      </div>
      {hero && <CommunityPhoto className="community-hero-photo" photo={hero} eager />}
    </header>
    {(item.history || item.patron || item.feastDate) && <section className="community-section community-prose">
      <h2>Sobre a comunidade</h2>{item.history && <p>{item.history}</p>}
      {item.patron && <p><strong>Padroeiro</strong> {item.patron}</p>}{item.feastDate && <p><strong>Festa do padroeiro</strong> {item.feastDate.split('-').reverse().join('/')}</p>}
    </section>}
    {item.schedules.length > 0 && <section className="community-section">
      <h2>Horários habituais das missas</h2><p>Consulte a agenda para conferir as celebrações confirmadas.</p>
      <ul className="community-lines">{item.schedules.map((schedule, index) => <li key={index}>
        <strong>{weekdays[schedule.weekday]} · {schedule.time}</strong>
        <div><p>{massFrequencies[schedule.frequency]}</p>
          {schedule.validFrom && <p>A partir de {localDate(`${schedule.validFrom.slice(0, 10)}T12:00:00Z`)}</p>}
          {schedule.validUntil && <p>Até {localDate(`${schedule.validUntil.slice(0, 10)}T12:00:00Z`)}</p>}
          {schedule.notes && <p>{schedule.notes}</p>}</div>
      </li>)}</ul>
    </section>}
    <section className="community-section">
      <h2>Próximas celebrações e eventos</h2>
      {!item.events.length && <p>Nenhum evento futuro publicado para esta comunidade.</p>}
      <EventList title="Missas" events={item.events.filter(({ kind }) => kind === 'MASS')} />
      <EventList title="Outros eventos" events={item.events.filter(({ kind }) => kind !== 'MASS')} />
      <a className="public-arrow-link" href={agenda}>Ver na agenda da paróquia <Icon name="arrowRight" size={17} /></a>
      <p><a className="public-arrow-link" href={liturgicalPath()}>Liturgia de hoje</a></p>
    </section>
    <Location item={item} />
    {(item.phone || item.whatsapp || item.email || item.officeHours || item.additionalInfo) && <section className="community-section community-prose">
      <h2>Atendimento e contatos</h2>
      {item.officeHours && <p>{item.officeHours}</p>}
      {item.phone && <p><a href={`tel:${item.phone.replace(/[^+\d]/g, '')}`}>{item.phone}</a></p>}
      {item.whatsapp && <p><a href={`https://wa.me/${item.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">WhatsApp · {item.whatsapp}</a></p>}
      {item.email && <p><a href={`mailto:${encodeURIComponent(item.email).replace('%40', '@')}`}>{item.email}</a></p>}
      {item.additionalInfo && <p>{item.additionalInfo}</p>}
    </section>}
    {gallery.length > 0 && <section className="community-section"><h2>Galeria</h2><div className="community-gallery">
      {gallery.map((photo) => <CommunityPhoto key={photo.url} photo={photo} />)}
    </div></section>}
    <Suspense fallback={null}><PublicationTeasers community={item.slug} /></Suspense>
    <a className="public-arrow-link community-return" href="/comunidades">Voltar às comunidades <Icon name="arrowRight" size={17} /></a>
  </>;
}

export default function Communities({ slug, mainId }) {
  const { data, error, loading, refresh } = useCommunityData(slug);
  const missing = error?.status === 404;
  return <main className="community-page" id={mainId} tabIndex="-1">
    <CommunityMetadata item={slug ? data : null} missing={missing} slug={slug} />
    <div className="shell">
      <nav className="community-breadcrumb" aria-label="Localização no site">
        <a href="/">Início</a><span aria-hidden="true">/</span>
        {slug ? <a href="/comunidades">Comunidades</a> : <span aria-current="page">Comunidades</span>}
        {data?.name && <><span aria-hidden="true">/</span><span aria-current="page">{data.name}</span></>}
      </nav>
      {!slug && <header className="community-heading"><h1>Comunidades</h1><p>Igrejas e capelas da Paróquia Santa Dulce dos Pobres.</p></header>}
      {loading && <p className="community-message" role="status">Carregando comunidades…</p>}
      {missing && <div className="community-heading"><h1>Comunidade não encontrada</h1><a className="public-arrow-link" href="/comunidades">Voltar às comunidades</a></div>}
      {error && !missing && <div className="community-message"><p role="alert">Não foi possível carregar as informações.</p><button className="button button--ghost" type="button" onClick={refresh}>Tentar novamente</button></div>}
      {data && (slug ? <CommunityDetail item={data} /> : <CommunityList items={data} />)}
    </div>
  </main>;
}
