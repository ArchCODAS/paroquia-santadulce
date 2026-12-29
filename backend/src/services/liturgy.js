import { loadDancrfDate, LiturgyProviderError, sourceInfo } from './liturgy-provider.js';

const dayMs = 86_400_000;
const bahiaCalendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit',
});
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const readingNames = {
  primeiraLeitura: 'Primeira leitura', salmo: 'Salmo responsorial',
  segundaLeitura: 'Segunda leitura', aclamacao: 'Aclamação ao Evangelho', evangelho: 'Evangelho', extras: 'Leituras adicionais',
};
const prayerNames = { coleta: 'Oração da Coleta', oferendas: 'Oração sobre as oferendas', comunhao: 'Oração depois da comunhão', extras: 'Oração adicional' };
const antiphonNames = { entrada: 'Antífona de entrada', comunhao: 'Antífona da comunhão', extras: 'Antífona adicional' };

export const bahiaDate = (instant = new Date()) => bahiaCalendar.format(instant);

export function isLiturgyDate(date, now = Date.now()) {
  if (typeof date !== 'string' || !datePattern.test(date)) return false;
  const parsed = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) return false;
  return Math.abs(parsed - Date.parse(`${bahiaDate(new Date(now))}T00:00:00Z`)) <= 366 * dayMs;
}

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value, max) => typeof value === 'string' && value.length <= max && value.trim() ? value : '';
const labelFor = (group, key, label) => Object.hasOwn(group, key) ? group[key] : label;
const publicKey = (value) => /^[\p{L}\p{N} _-]{1,50}$/u.test(value);
const invalid = () => new LiturgyProviderError('INVALID_RESPONSE');

function orderedGroups(value, names) {
  return [...new Set([...Object.keys(names), ...Object.keys(value)])]
    .filter((key) => Object.hasOwn(value, key) && publicKey(key));
}

function normalizeReadings(value, fullText) {
  if (!isRecord(value)) throw invalid();
  return orderedGroups(value, readingNames).flatMap((key) => {
    const entries = value[key];
    if (entries == null || entries === '') return [];
    if (!Array.isArray(entries)) throw invalid();
    const items = entries.flatMap((item) => {
      if (!isRecord(item)) throw invalid();
      const reference = text(item.referencia, 175);
      const title = fullText && text(item.titulo, 350);
      const content = fullText && text(item.texto, 128_000);
      const refrain = fullText && (text(item.refrao, 4000) || text(item.refrão, 4000));
      const type = text(item.tipo, 120);
      if (!reference && !title && !content && !refrain) return [];
      return [{ reference, ...(title && { title }), ...(content && { text: content }), ...(refrain && { refrain }), ...(type && { type }) }];
    });
    return items.length ? [{ key, label: labelFor(readingNames, key, 'Outras leituras'), items }] : [];
  });
}

function normalizeTexts(value, labels, missingLabel) {
  if (!isRecord(value)) return [];
  return orderedGroups(value, labels).flatMap((key) => {
    const entries = Array.isArray(value[key]) ? value[key] : [value[key]];
    return entries.flatMap((item, index) => {
      const content = text(isRecord(item) ? item.texto : item, 128_000);
      if (!content) return [];
      return [{
        key: Array.isArray(value[key]) ? `${key}-${index + 1}` : key,
        label: (isRecord(item) && text(item.titulo, 350)) || labelFor(labels, key, missingLabel),
        text: content,
      }];
    });
  });
}

export function normalizeLiturgy(payload, date, attribution = '') {
  const [year, month, day] = date.split('-');
  if (!isRecord(payload) || payload.data !== `${day}/${month}/${year}` || !text(payload.liturgia, 250)) throw invalid();
  const fullText = Boolean(attribution);
  const readings = normalizeReadings(payload.leituras, fullText);
  if (!readings.length) throw invalid();
  const rank = payload.liturgia.match(/^(.+),\s*(Solenidade|Festa|Memória(?: facultativa| obrigatória)?)\s*$/i);
  return {
    date,
    title: payload.liturgia,
    ...(rank && { celebration: rank[1], rank: rank[2] }),
    color: text(payload.cor, 40) || null,
    season: text(payload.tempoLiturgico, 100) || null,
    week: text(payload.semanaLiturgica, 100) || null,
    readings,
    prayers: fullText ? normalizeTexts(payload.oracoes, prayerNames, 'Oração adicional') : [],
    antiphons: fullText ? normalizeTexts(payload.antifonas, antiphonNames, 'Antífona adicional') : [],
    fullText,
    source: { ...sourceInfo, attribution: attribution || null },
  };
}

const defaults = {
  freshMs: 12 * 60 * 60 * 1000,
  staleMs: 30 * dayMs,
  unavailableMs: 60 * 1000,
  missingMs: 5 * 60 * 1000,
  attemptWindowMs: 60 * 1000,
  maxAttemptsPerWindow: 30,
  maxConcurrent: 4,
  maxEntries: 64,
};

const results = {
  INVALID_DATE: { status: 400, body: { code: 'INVALID_DATE', error: 'Informe uma data válida no formato AAAA-MM-DD, em até 366 dias antes ou depois de hoje.' } },
  NOT_FOUND: { status: 404, body: { code: 'LITURGY_NOT_FOUND', error: 'A liturgia desta data não está disponível.' } },
  UNAVAILABLE: { status: 503, body: { code: 'LITURGY_UNAVAILABLE', error: 'Não foi possível carregar a liturgia desta data. Tente novamente em instantes.' } },
};

export function createLiturgyService({
  provider = loadDancrfDate,
  now = Date.now,
  limits = {},
  fullText = process.env.LITURGIA_FULL_TEXT === '1',
  attribution = process.env.LITURGIA_TEXT_ATTRIBUTION,
  warn = (details) => console.warn('Liturgia Diária: provedor indisponível.', details),
} = {}) {
  const policy = { ...defaults, ...limits };
  const rights = fullText ? text(attribution?.trim(), 500) : '';
  const cache = new Map();
  const inFlight = new Map();
  const attempts = [];
  let throttleUntil = 0;

  function save(date, entry) {
    cache.delete(date);
    cache.set(date, entry);
    if (cache.size > policy.maxEntries) cache.delete(cache.keys().next().value);
  }

  function limitRequests() {
    const oldest = now() - policy.attemptWindowMs;
    while (attempts.length && attempts[0] <= oldest) attempts.shift();
    if (now() < throttleUntil || attempts.length >= policy.maxAttemptsPerWindow) throw new LiturgyProviderError('LOCAL_LIMIT');
    attempts.push(now());
  }

  async function request(date) {
    try {
      limitRequests();
      return await provider(date);
    } catch (error) {
      if (error.code === 'THROTTLED') throttleUntil = Math.max(throttleUntil, now() + Math.max(error.retryAfterMs || 0, policy.attemptWindowMs));
      throw error;
    }
  }

  const show = (data, stale) => ({ status: 200, body: { ...data, stale } });
  const fallback = (previous) => previous?.data && previous.staleUntil > now() ? show(previous.data, true) : results.UNAVAILABLE;

  async function update(date, previous) {
    try {
      let payload;
      try {
        payload = await request(date);
      } catch (error) {
        if (!error.retryable) throw error;
        payload = await request(date);
      }
      const data = { ...normalizeLiturgy(payload, date, rights), syncedAt: new Date(now()).toISOString() };
      save(date, { data, refreshAt: now() + policy.freshMs, staleUntil: now() + policy.staleMs });
      return show(data, false);
    } catch (error) {
      if (error.code === 'NOT_FOUND') {
        save(date, { failure: results.NOT_FOUND, refreshAt: now() + policy.missingMs });
        return results.NOT_FOUND;
      }
      if (error.code !== 'LOCAL_LIMIT' && now() >= (previous?.reportedUntil || 0)) warn({ date, reason: error instanceof LiturgyProviderError ? error.code : 'UNKNOWN' });
      const entry = { ...previous, refreshAt: now() + policy.unavailableMs, failure: results.UNAVAILABLE, reportedUntil: now() + policy.attemptWindowMs };
      if (error.code !== 'LOCAL_LIMIT' || previous?.data) save(date, entry);
      return fallback(entry);
    }
  }

  async function get(date) {
    if (date === 'hoje') date = bahiaDate(new Date(now()));
    if (!isLiturgyDate(date, now())) return results.INVALID_DATE;
    const previous = cache.get(date);
    if (previous) {
      save(date, previous);
      if (previous.refreshAt > now()) {
        if (previous.data && !previous.failure) return show(previous.data, false);
        if (previous.failure === results.NOT_FOUND) return results.NOT_FOUND;
        return fallback(previous);
      }
    }
    if (inFlight.has(date)) return inFlight.get(date);
    if (inFlight.size >= policy.maxConcurrent) return fallback(previous);
    const operation = update(date, previous).finally(() => inFlight.delete(date));
    inFlight.set(date, operation);
    return operation;
  }
  return { get };
}
