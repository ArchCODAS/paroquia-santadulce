import { PublicationImportance, PublicationStatus, PublicationType } from '@prisma/client';
import { cleanText, hasEnum, safeHttps, validId, validSlug, visibleCommunity } from './communities.js';
import { bahiaDateBoundary, parseEventDate } from '../parish-time.js';

const publicationStates = ['PUBLISHED', 'SCHEDULED'];
const blockTypes = new Set(['paragraph', 'heading', 'quote', 'list', 'orderedList', 'image', 'divider', 'link']);
const localMediaPattern = /^\/api\/publication-media\/([a-f\d-]{36})\.webp$/;
export const mediaIdForUrl = (value) => localMediaPattern.exec(value || '')?.[1] ?? null;
const validImageUrl = (value) => safeHttps(value) || validId(mediaIdForUrl(value));
export const toPublicationSlug = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100).replace(/-$/, '');

export const publicPublicationWhere = (now = new Date()) => ({
  status: { in: publicationStates },
  publishAt: { lte: now },
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

export const publicationPublicSelect = {
  id: true, slug: true, title: true, subtitle: true, summary: true, type: true, importance: true,
  publishAt: true, expiresAt: true, updatedAt: true, featured: true, pinned: true, authorName: true,
  coverUrl: true, coverAlt: true, coverCaption: true, coverCredit: true, seoTitle: true, seoDescription: true,
  category: { select: { id: true, slug: true, name: true, archived: true } },
  community: { select: { id: true, slug: true, name: true, status: true, published: true } },
  event: { select: { id: true, title: true, startsAt: true, kind: true, published: true, cancelled: true,
    community: { select: { id: true, slug: true, name: true, status: true, published: true } } } },
};

function visiblePlace(place) {
  return place?.published && place.status === visibleCommunity.status ? { id: place.id, name: place.name, slug: place.slug } : null;
}

export function publicPublication({ category, community, event, ...row }) {
  const relatedEvent = event?.published && !event.cancelled
    ? { id: event.id, title: event.title, startsAt: event.startsAt, kind: event.kind, community: visiblePlace(event.community) }
    : null;
  return {
    ...row, community: visiblePlace(community), event: relatedEvent,
    category: category ? { id: category.id, name: category.name, slug: category.slug } : null,
  };
}

export function publicationStatus(row, now = new Date()) {
  if (!publicationStates.includes(row.status)) return row.status;
  if (row.expiresAt && row.expiresAt <= now) return 'EXPIRED';
  return row.publishAt > now ? 'SCHEDULED' : 'PUBLISHED';
}

function filterStatus(status, now) {
  if (status === 'PUBLISHED') return publicPublicationWhere(now);
  if (status === 'EXPIRED') return { status: { in: publicationStates }, expiresAt: { lte: now } };
  if (status === 'SCHEDULED') return { status: { in: publicationStates }, publishAt: { gt: now } };
  return { status };
}

export function publicationListQuery(query, admin, now = new Date()) {
  const { search = query.q ?? '', type, categoryId, category, communityId, community, status, author,
    from, to, sort = 'recent', page = '1', limit = '12', featured, pinned, important } = query;
  const dateFrom = from === undefined ? null : bahiaDateBoundary(from);
  const dateTo = to === undefined ? null : bahiaDateBoundary(to, true);
  const flag = (value) => value === undefined || value === 'true' || value === 'false';
  if (typeof search !== 'string' || search.length > 100 || (type && !hasEnum(PublicationType, type))
    || (categoryId !== undefined && !validId(categoryId)) || (communityId !== undefined && !validId(communityId))
    || (category !== undefined && !validSlug(category)) || (community !== undefined && !validSlug(community))
    || (admin && status && status !== 'EXPIRED' && !hasEnum(PublicationStatus, status))
    || (author !== undefined && (typeof author !== 'string' || author.length > 120))
    || (from !== undefined && !dateFrom) || (to !== undefined && !dateTo) || (dateFrom && dateTo && dateFrom > dateTo)
    || !['recent', 'oldest', 'updated'].includes(sort) || ![featured, pinned, important].every(flag)
    || typeof page !== 'string' || !/^\d{1,4}$/.test(page) || Number(page) < 1
    || typeof limit !== 'string' || !/^\d{1,2}$/.test(limit) || Number(limit) < 1 || Number(limit) > 50) return null;

  const where = { AND: [
    ...(admin ? (status ? [filterStatus(status, now)] : []) : [publicPublicationWhere(now)]),
    ...(search.trim() ? [{ OR: ['title', 'subtitle', 'summary'].map((field) => ({ [field]: { contains: search.trim() } })) }] : []),
    ...(type ? [{ type }] : []),
    ...(category || categoryId ? [{ category: { ...(category && { slug: category }), ...(categoryId && { id: categoryId }) } }] : []),
    ...(community || communityId ? [{ community: { ...(community && { slug: community }), ...(communityId && { id: communityId }), ...(!admin && visibleCommunity) } }] : []),
    ...(admin && author?.trim() ? [{ authorName: { contains: author.trim() } }] : []),
    ...(dateFrom || dateTo ? [{ publishAt: { ...(dateFrom && { gte: dateFrom }), ...(dateTo && { lte: dateTo }) } }] : []),
    ...(featured !== undefined ? [{ featured: featured === 'true' }] : []),
    ...(pinned !== undefined ? [{ pinned: pinned === 'true' }] : []),
    ...(important === 'true' ? [{ importance: { in: ['IMPORTANT', 'URGENT'] } }] : []),
  ] };
  const orderBy = [
    ...(!admin ? [{ pinned: 'desc' }] : []),
    ...(sort === 'updated' ? [{ updatedAt: 'desc' }] : [{ publishAt: sort === 'oldest' ? 'asc' : 'desc' }]),
    { createdAt: 'desc' }, { id: 'asc' },
  ];
  return { where, orderBy, page: Number(page), limit: Number(limit) };
}

const plain = (value, max, multiline) => cleanText(value, max, multiline);

function imageData(value) {
  const url = plain(value?.url, 2048);
  const alt = plain(value?.alt, 191);
  const caption = plain(value?.caption, 240);
  const credit = plain(value?.credit, 120);
  if (!url || !validImageUrl(url) || !alt || caption === undefined || credit === undefined) return null;
  return { url, alt, caption, credit };
}

function contentData(content) {
  if (!Array.isArray(content) || content.length > 100) return null;
  const mapped = content.map((block) => {
    const type = block?.type;
    if (!blockTypes.has(type)) return null;
    if (type === 'divider') return { type };
    if (type === 'image') {
      const image = imageData(block);
      return image && { type, ...image };
    }
    const text = plain(block.text, 8000, true);
    if (!text) return null;
    if (type === 'link') {
      const url = plain(block.url, 2048);
      return safeHttps(url) ? { type, text, url } : null;
    }
    return { type, text };
  });
  return mapped.every(Boolean) && Buffer.byteLength(JSON.stringify(mapped), 'utf8') <= 70_000 ? mapped : null;
}

const optional = {
  subtitle: 240, summary: 500, authorName: 120, coverUrl: 2048, coverAlt: 191, coverCaption: 240, coverCredit: 120,
  seoTitle: 70, seoDescription: 170,
};

function publicationInstant(value) {
  if (value instanceof Date) return value;
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return false;
  return parseEventDate(value) || false;
}

const imageSignature = (data) => JSON.stringify([
  data.coverUrl ? [data.coverUrl, data.coverAlt, data.coverCaption, data.coverCredit] : null,
  data.gallery || [], (data.content || []).filter((block) => block.type === 'image'),
]);

export function publicationData(body, existing, now = new Date()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Envie os dados como um objeto.' };
  const source = { status: 'DRAFT', type: 'NEWS', importance: 'INFO', featured: false, pinned: false,
    content: [], gallery: [], ...existing, ...body };
  const title = plain(source.title, 160);
  const slug = source.slug === undefined || source.slug === '' ? toPublicationSlug(title || '') : plain(source.slug, 100);
  if (!title || !validSlug(slug) || !hasEnum(PublicationType, source.type)
    || !hasEnum(PublicationStatus, source.status) || !hasEnum(PublicationImportance, source.importance)
    || typeof source.featured !== 'boolean' || typeof source.pinned !== 'boolean') return { error: 'Confira título, slug, tipo, status e importância.' };
  if ((existing?.status === 'ARCHIVED' && !['DRAFT', 'ARCHIVED'].includes(source.status))
    || (publicationStates.includes(existing?.status) && source.status === 'DRAFT')) {
    return { error: 'Despublique antes de voltar ao rascunho. Restaure publicações arquivadas como rascunho.' };
  }
  const { status, type, importance, featured, pinned } = source;
  const data = { title, slug, status, type, importance, featured, pinned };
  for (const [field, limit] of Object.entries(optional)) {
    data[field] = plain(source[field], limit, field === 'summary');
    if (data[field] === undefined) return { error: `Valor inválido ou longo demais em ${field}.` };
  }
  for (const key of ['categoryId', 'communityId', 'eventId']) {
    data[key] = source[key] || null;
    if (data[key] !== null && !validId(data[key])) return { error: 'Confira as associações da publicação.' };
  }
  let publishAt = publicationInstant(source.publishAt);
  const expiresAt = publicationInstant(source.expiresAt);
  if (publishAt === false || expiresAt === false) return { error: 'Use datas válidas com fuso horário explícito.' };
  if (status === 'PUBLISHED' && !publishAt) publishAt = now;
  if (status === 'PUBLISHED' && publishAt > now) return { error: 'Use o status Agendado para uma data futura.' };
  if (status === 'SCHEDULED' && (!publishAt || (publishAt <= now && !(existing?.status === 'SCHEDULED' && +existing.publishAt === +publishAt)))) {
    return { error: 'Informe uma data futura para agendar.' };
  }
  if (expiresAt && (type !== 'NOTICE' || (publishAt && expiresAt <= publishAt))) return { error: 'A expiração deve ser posterior à publicação e só se aplica a avisos.' };
  const content = contentData(source.content);
  const gallery = Array.isArray(source.gallery) && source.gallery.length <= 12 ? source.gallery.map(imageData) : null;
  if (!content || !gallery?.every(Boolean) || new Set(gallery.map(({ url }) => url)).size !== gallery.length
    || (data.coverUrl && (!validImageUrl(data.coverUrl) || !data.coverAlt))) return { error: 'Confira conteúdo, links HTTPS, imagens e textos alternativos.' };
  if (!data.coverUrl) Object.assign(data, { coverAlt: null, coverCaption: null, coverCredit: null });
  if (publicationStates.includes(status) && (!data.summary || !content.some(({ type }) => type !== 'divider'))) {
    return { error: 'Preencha o resumo e o conteúdo para disponibilizar a publicação.' };
  }
  Object.assign(data, { publishAt, expiresAt, content, gallery });
  const images = [data.coverUrl, ...gallery.map(({ url }) => url), ...content.filter(({ type }) => type === 'image').map(({ url }) => url)].filter(Boolean);
  if (images.length && body.mediaAuthorized !== true && imageSignature(data) !== imageSignature(existing || {})) {
    return { error: 'Confirme a autorização de uso das imagens.' };
  }
  return { data, mediaIds: [...new Set(images.map(mediaIdForUrl).filter(Boolean))] };
}
