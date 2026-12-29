import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { institutionalInfo } from '../lib/institutional-info';
import { bahiaDateKey, dateShift, liturgicalPath, liturgyRangeDays, liturgyTimeZone, validLiturgicalDate } from '../lib/liturgical-date';
import Icon from './ui/Icon';
import LiturgyCalendar from './LiturgyCalendar';
import './liturgy.css';

const officialLiturgy = 'https://www.cnbb.org.br/liturgia-diaria/';
const providerUrl = 'https://github.com/Dancrf/liturgia-diaria';
const unavailableMessage = 'Não foi possível carregar a liturgia desta data. Tente novamente em instantes.';
const colors = { Verde: 'green', Branco: 'white', Vermelho: 'red', Roxo: 'violet', Rosa: 'rose' };
const readableDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'full' });
const syncTime = new Intl.DateTimeFormat('pt-BR', { timeZone: liturgyTimeZone, dateStyle: 'short', timeStyle: 'short' });

const formatDate = (date) => readableDate.format(new Date(`${date}T00:00:00Z`));
const isReadingGroup = (group) => group && typeof group.key === 'string' && typeof group.label === 'string'
  && Array.isArray(group.items) && group.items.every((entry) => entry && typeof entry === 'object');

function timeUntilMidnight(now, today) {
  let exact = now;
  let next = now + 26 * 60 * 60 * 1000;
  while (next - exact > 1) {
    const middle = Math.floor((exact + next) / 2);
    if (bahiaDateKey(middle) === today) exact = middle;
    else next = middle;
  }
  return next - now + 20;
}

function useBahiaToday() {
  const [today, setToday] = useState(bahiaDateKey);
  useEffect(() => {
    let timer;
    const update = () => {
      window.clearTimeout(timer);
      const now = Date.now();
      const day = bahiaDateKey(now);
      setToday(day);
      timer = window.setTimeout(update, timeUntilMidnight(now, day));
    };
    update();
    window.addEventListener('pageshow', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pageshow', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return today;
}

function selectionFromLocation() {
  return new URLSearchParams(window.location.search).get('data');
}

function useLiturgySelection() {
  const today = useBahiaToday();
  const [selection, setSelection] = useState(selectionFromLocation);
  useEffect(() => {
    const sync = () => setSelection(selectionFromLocation());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const choose = (date) => {
    if (date !== null && !validLiturgicalDate(date)) return;
    const path = liturgicalPath(date);
    if (`${window.location.pathname}${window.location.search}` !== path) window.history.pushState(null, '', path);
    setSelection(date);
  };
  const invalid = selection !== null && !validLiturgicalDate(selection);
  return { date: invalid ? '' : selection ?? today, today, followToday: selection === null, choose };
}

function useDailyLiturgy(date, followToday) {
  const [request, setRequest] = useState({ key: null });
  const [attempt, setAttempt] = useState(0);
  const [missingDates, setMissingDates] = useState(() => new Set());
  const key = `${date}:${followToday}:${attempt}`;
  useEffect(() => {
    if (!date) return undefined;
    const controller = new AbortController();
    const path = `/liturgia/${followToday ? 'hoje' : date}`;
    apiRequest(path, { signal: controller.signal }).then((item) => {
      if (controller.signal.aborted) return;
      if (item?.date !== date || typeof item.title !== 'string' || !Array.isArray(item.readings) || !item.readings.every(isReadingGroup)) {
        setRequest({ key, error: { code: 'LITURGY_UNAVAILABLE' } });
      } else {
        setRequest({ key, item });
        setMissingDates((previous) => previous.has(date) ? new Set([...previous].filter((day) => day !== date)) : previous);
      }
    }).catch((error) => {
      if (controller.signal.aborted) return;
      setRequest({ key, error });
      if (error.status === 404) setMissingDates((previous) => previous.has(date) ? previous : new Set([...previous, date]));
    });
    return () => controller.abort();
  }, [date, followToday, key]);
  return {
    ...(request.key === key ? request : { loading: Boolean(date) }),
    missingDates,
    retry: () => setAttempt((value) => value + 1),
  };
}

function LiturgicalColor({ color }) {
  return color ? <span className="liturgy-color" data-color={colors[color]}>
    <span className="liturgy-color__sample" aria-hidden="true" />{`Cor litúrgica: ${color}`}
  </span> : null;
}

function DateControls({ date, first, last, choose }) {
  return <div className="liturgy-controls" role="group" aria-label="Navegação por data">
    <div className="liturgy-controls__buttons">
      <button className="button button--ghost" type="button" disabled={!date || date <= first || date > last} onClick={() => choose(dateShift(date, -1))}>Dia anterior</button>
      <button className="button button--ghost" type="button" disabled={!date || date >= last || date < first} onClick={() => choose(dateShift(date, 1))}>Próximo dia</button>
    </div>
  </div>;
}

function CalendarDisclosure({ date, today, first, last, unavailable, choose, followToday }) {
  const details = useRef(null);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 850px)');
    const update = () => { if (details.current) details.current.open = desktop.matches; };
    update();
    desktop.addEventListener('change', update);
    return () => desktop.removeEventListener('change', update);
  }, []);
  return <section aria-label="Escolha de data" className="liturgy-date-tools">
    <details ref={details} className="liturgy-calendar-panel">
    <summary>Calendário litúrgico</summary>
    <LiturgyCalendar {...{ date, today, first, last, unavailable, choose }} />
    </details>
    <div className="liturgy-date-tools__actions">
      <button type="button" className="button button--ghost" disabled={followToday} onClick={() => choose(null)}>Ir para hoje</button>
      <details className="liturgy-date-jump">
        <summary>Ir para data</summary>
        <label className="field liturgy-controls__date">
          <span>Escolher data</span>
          <input type="date" min={first} max={last} value={date} onChange={(event) => choose(event.target.value)} />
        </label>
      </details>
    </div>
  </section>;
}

const fontPreference = 'paroquia_liturgy_font';
const fontLevels = ['menor', 'padrão', 'maior', 'ampliado'];

function storedFontLevel() {
  try {
    const saved = window.localStorage.getItem(fontPreference);
    return /^[0-3]$/.test(saved ?? '') ? Number(saved) : 1;
  } catch { return 1; }
}

function FontControls({ level, change }) {
  return <div className="liturgy-tools" role="group" aria-label="Tamanho do texto">
    <p>Tamanho do texto <span aria-live="polite">{fontLevels[level]}</span></p>
    <div className="liturgy-font-buttons">
      <button type="button" aria-label="A− Diminuir tamanho do texto" disabled={level === 0} onClick={() => change(level - 1)}>A−</button>
      <button type="button" aria-label="A, restaurar tamanho padrão" aria-pressed={level === 1} onClick={() => change(1)}>A</button>
      <button type="button" aria-label="A+ Aumentar tamanho do texto" disabled={level === 3} onClick={() => change(level + 1)}>A+</button>
    </div>
  </div>;
}

function ReadingIndex({ sections }) {
  const [active, setActive] = useState('');
  useEffect(() => {
    let frame;
    const headings = sections.map(([id]) => document.getElementById(id)).filter(Boolean);
    const measure = () => {
      const passed = headings.filter((heading) => heading.getBoundingClientRect().top <= 145);
      const nearest = passed.at(-1) || headings.find((heading) => heading.getBoundingClientRect().top < window.innerHeight);
      setActive(nearest?.id || '');
    };
    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [sections]);
  return <nav className="liturgy-contents" aria-label="Seções da liturgia">
    <p>Nesta liturgia</p>
    <ul>{sections.map(([id, name]) => <li key={id}><a href={`#${id}`} aria-current={id === active ? 'location' : undefined}>{name}</a></li>)}</ul>
  </nav>;
}

function ShareActions({ date }) {
  const [feedback, setFeedback] = useState('');
  const [exposeLink, setExposeLink] = useState(false);
  const link = useRef(null);
  const url = new URL(liturgicalPath(date), window.location.origin).href;
  const showLink = () => {
    setExposeLink(true);
    setFeedback('Selecione e copie o endereço para compartilhar.');
  };
  useEffect(() => {
    if (exposeLink) link.current?.select();
  }, [exposeLink]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('Link copiado.');
    } catch {
      showLink();
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Liturgia Diária', url });
    } catch (error) {
      if (error.name !== 'AbortError') showLink();
    }
  };
  return <div className="liturgy-share" role="group" aria-label="Compartilhar liturgia">
    <details className="liturgy-share__options">
      <summary>Compartilhar</summary>
      <div>
        {typeof navigator.share === 'function' && <button type="button" onClick={share}>Compartilhar no dispositivo</button>}
        <button type="button" onClick={copy}>Copiar link</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </div>
    </details>
    {exposeLink && <label className="field liturgy-share__link"><span>Endereço para compartilhar</span><input ref={link} readOnly value={url} /></label>}
    <p className="liturgy-share__status" role="status">{feedback}</p>
  </div>;
}

const numberedGroups = new Set(['primeiraLeitura', 'segundaLeitura', 'evangelho']);

function ReadingText({ text, numbered }) {
  const segments = numbered ? text.split(/(?<!\S)([1-9]\d{0,2})(?=[\p{L}“‘«])/u) : [text];
  return <p className="liturgy-reading-text" dir="auto">{segments.map((part, index) => index % 2
    ? <sup key={index} className="liturgy-verse">{part}</sup>
    : part)}</p>;
}

function getReaderContent(item) {
  const fullText = item.fullText === true;
  const readings = item.readings.map((group, index) => ({
    ...group,
    id: `liturgy-reading-${index + 1}`,
    items: group.items.filter((entry) => entry.reference || (fullText && (entry.title || entry.refrain || entry.text))),
  })).filter((group) => group.items.length);
  const prayers = fullText ? item.prayers || [] : [];
  const antiphons = fullText ? item.antiphons || [] : [];
  const sections = [
    ...readings.map(({ id, label }) => [id, label]),
    ...(prayers.length ? [['liturgy-prayers', 'Orações']] : []),
    ...(antiphons.length ? [['liturgy-antiphons', 'Antífonas']] : []),
  ];
  return { fullText, readings, prayers, antiphons, sections };
}

function ReadingSections({ content }) {
  const { fullText, readings, prayers, antiphons } = content;
  const references = readings.filter(({ items }) => items.some((entry) => entry.reference));
  return <>
    {references.length > 0 && <nav className="liturgy-references" aria-label="Referências bíblicas">
      <h3>Referências bíblicas</h3>
      <dl>{references.map(({ id, label, items }) => <div key={id}>
        <dt>{label}</dt><dd><a href={`#${id}`}>{[...new Set(items.map((entry) => entry.reference).filter(Boolean))].join(' · ')}</a></dd>
      </div>)}</dl>
    </nav>}
    {readings.length > 0 && <section className="liturgy-section" aria-labelledby="liturgy-word">
      <h2 id="liturgy-word" tabIndex={-1}>Liturgia da Palavra</h2>
      {readings.some((group) => group.key === 'extras') && <p className="liturgy-note">A fonte agrupa as leituras por tipo. Em celebrações especiais, a sequência integral pode variar.</p>}
      {readings.map((group) => <div key={group.key} className="liturgy-reading-group" data-reading={group.key}>
        <h3 id={group.id} tabIndex={-1}>{group.label}</h3>
        {group.items.map((entry, index) => <div key={index} className="liturgy-reading">
          {(entry.reference || entry.type) && <p className="liturgy-reference">{[entry.type, entry.reference].filter(Boolean).join(' · ')}</p>}
          {fullText && <>
            {entry.title && <p className="liturgy-reading-title">{entry.title}</p>}
            {entry.refrain && <p className="liturgy-refrain">{entry.refrain}</p>}
            {entry.text && <ReadingText text={entry.text} numbered={Boolean(entry.reference) && numberedGroups.has(group.key)} />}
          </>}
        </div>)}
      </div>)}
    </section>}
    <TextSection id="liturgy-prayers" title="Orações" entries={prayers} />
    <TextSection id="liturgy-antiphons" title="Antífonas" entries={antiphons} />
  </>;
}

function TextSection({ id, title, entries }) {
  if (!entries.length) return null;
  return <section className="liturgy-section" aria-labelledby={id}>
    <h2 id={id} tabIndex={-1}>{title}</h2>
    {entries.map((entry, index) => <div key={`${entry.key}:${index}`} className="liturgy-reading-group">
      <h3>{entry.label}</h3>
      <p className="liturgy-reading-text" dir="auto">{entry.text}</p>
    </div>)}
  </section>;
}

function LiturgyCredits({ item }) {
  return <aside className="liturgy-credits" aria-label="Fonte e sincronização">
    <p>API litúrgica <a href={providerUrl}>{item.source?.name || 'Dancrf'}</a>.</p>
    {item.source?.attribution && <p>{item.source.attribution}</p>}
    {Number.isFinite(Date.parse(item.syncedAt)) && <p>Última sincronização em <time dateTime={item.syncedAt}>{syncTime.format(new Date(item.syncedAt))}</time> (Bahia).</p>}
    <p>As referências seguem o calendário fornecido pela API. As celebrações da paróquia e de suas comunidades podem ter leituras próprias.</p>
  </aside>;
}

export default function Liturgy() {
  const { date, today, followToday, choose } = useLiturgySelection();
  const first = dateShift(today, -liturgyRangeDays);
  const last = dateShift(today, liturgyRangeDays);
  const outOfRange = date && (date < first || date > last);
  const { item, loading, error, retry, missingDates } = useDailyLiturgy(outOfRange ? '' : date, followToday);
  const [level, setLevel] = useState(storedFontLevel);
  const content = item ? getReaderContent(item) : null;
  const changeFont = (next) => {
    setLevel(next);
    try { window.localStorage.setItem(fontPreference, String(next)); } catch { /* A sessão atual mantém a preferência. */ }
  };
  useEffect(() => {
    const title = date && !followToday && !outOfRange ? `Liturgia Diária de ${date.split('-').reverse().join('/')}` : 'Liturgia Diária';
    document.title = `${title} | ${institutionalInfo.displayName}`;
  }, [date, followToday, outOfRange]);
  return <div className="liturgy-page">
    <div className="shell liturgy-shell">
      <nav className="liturgy-breadcrumb" aria-label="Localização no site">
        <a href="/">Início</a><span aria-hidden="true">/</span><span aria-current="page">Liturgia Diária</span>
      </nav>
      <header className="liturgy-heading">
        <h1>Liturgia Diária</h1>
        <p>Leituras e orações da Santa Missa.</p>
      </header>
      <div className="liturgy-layout">
      <aside className="liturgy-sidebar" aria-label="Ferramentas da liturgia">
        <CalendarDisclosure {...{ date, today, first, last, choose, followToday }} unavailable={missingDates} />
        <FontControls level={level} change={changeFont} />
        {content?.sections.length > 0 && <ReadingIndex sections={content.sections} />}
        {item && <ShareActions key={date} date={date} />}
      </aside>
      <div className="liturgy-main-column">
      <div className="liturgy-date-line">
        {date && <p className="liturgy-selected-date" aria-live="polite"><time dateTime={date}>{formatDate(date)}</time></p>}
        <DateControls {...{ date, first, last, choose }} />
      </div>
      {!date && <p role="alert" className="liturgy-message">A data deste link é inválida. Escolha uma data no calendário ou use Hoje.</p>}
      {outOfRange && <p role="alert" className="liturgy-message">Esta data está fora do período de consulta. Escolha outra data no calendário ou use Hoje.</p>}
      {loading && <p role="status" className="liturgy-message">Carregando a liturgia…</p>}
      {error && <div className="liturgy-message">
        <p role="alert">{error.status === 404 ? 'A fonte ainda não disponibilizou a liturgia desta data.' : error.status === 400 ? 'Esta data está fora do período de consulta.' : unavailableMessage}</p>
        {error.status !== 400 && <button className="button button--ghost" type="button" onClick={retry}>Tentar novamente</button>}
        <a className="public-arrow-link" href={officialLiturgy}>Consultar na CNBB <Icon name="arrowRight" size={16} /></a>
      </div>}
      {item && <article className="liturgy-article" data-font={level}>
        <header className="liturgy-celebration">
          <h2>{item.celebration || item.title}</h2>
          <div className="liturgy-celebration__meta">
            <LiturgicalColor color={item.color} />
            {item.rank && <span>{item.rank}</span>}
            {item.week && <span>{item.week}</span>}
            {item.season && <span>{item.season}</span>}
          </div>
          {item.stale && <p role="status" className="liturgy-note">Exibindo a última versão sincronizada desta data.</p>}
        </header>
        {!item.fullText && <p className="liturgy-note">Consulte os textos na fonte oficial. <a href={officialLiturgy}>Consultar na CNBB</a></p>}
        <ReadingSections content={content} />
        <LiturgyCredits item={item} />
      </article>}
      </div>
      </div>
    </div>
  </div>;
}

export function LiturgyPreview({ onOpen }) {
  const date = useBahiaToday();
  const { item, loading } = useDailyLiturgy(date, true);
  const gospel = item?.readings.find((group) => group.key === 'evangelho')?.items.map((entry) => entry.reference).filter(Boolean);
  const references = item?.readings.filter((group) => group.key !== 'evangelho')
    .flatMap((group) => group.items.map((entry) => entry.reference)).filter(Boolean).slice(0, 4);
  const open = (event) => {
    if (!onOpen || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpen();
  };
  return <section className="liturgy-preview" aria-labelledby="liturgy-preview-title">
    <div className="shell liturgy-preview__layout">
      <div>
        <p className="liturgy-kicker"><time dateTime={date}>{formatDate(date)}</time></p>
        <h2 id="liturgy-preview-title">Liturgia Diária</h2>
        <a className="button button--ghost" href={liturgicalPath()} onClick={open}>Acompanhar a liturgia de hoje <Icon name="arrowRight" size={17} /></a>
      </div>
      <div className="liturgy-preview__summary">
        {loading && <p role="status">Carregando as referências do dia…</p>}
        {!item && !loading && <p>Consulte as referências da Missa e escolha outras datas na Liturgia Diária.</p>}
        {item && <>
          <h3>{item.title}</h3>
          <LiturgicalColor color={item.color} />
          {gospel?.length > 0 && <p className="liturgy-preview__references"><strong>Evangelho</strong> {gospel.join(' · ')}</p>}
          {references?.length > 0 && <p className="liturgy-preview__references"><strong>Outras referências</strong> {references.join(' · ')}</p>}
        </>}
      </div>
    </div>
  </section>;
}
