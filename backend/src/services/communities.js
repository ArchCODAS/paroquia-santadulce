import { CommunityType, CommunityStatus, MassFrequency } from '@prisma/client';
import { parishDateBoundary } from '../parish-time.js';
import { validEmail, validPhone } from '../utils.js';

export const visibleCommunity = { status: CommunityStatus.ACTIVE, published: true };
export const communityLocation = { id: true, slug: true, name: true, type: true, status: true, published: true, street: true, streetNumber: true, complement: true, district: true, city: true, state: true, postalCode: true, latitude: true, longitude: true, mapUrl: true };
export const publicEventFields = { id: true, startsAt: true, title: true, celebrant: true, notes: true, kind: true, externalName: true, externalAddress: true, community: { select: communityLocation } };
export const publishedEvent = { published: true, cancelled: false };
export const eventOrder = [{ startsAt: 'asc' }, { id: 'asc' }];
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const validSlug = (value) => typeof value === 'string' && value.length <= 100 && slugPattern.test(value);
export const hasEnum = (values, value) => typeof value === 'string' && Object.hasOwn(values, value);
export const validId = (value) => typeof value === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);

const limits = {
  patron: 191, summary: 500, history: 12000, postalCode: 9, street: 191, streetNumber: 30, complement: 191,
  district: 191, city: 191, state: 2, mapUrl: 2048, phone: 32, whatsapp: 32, email: 191, officeHours: 2000, additionalInfo: 4000, feastDate: 5,
};
const longText = new Set(['history', 'officeHours', 'additionalInfo']);
const uf = /^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/;
export function cleanText(value, limit, multiline = false) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  const check = multiline ? text.replace(/[\r\n\t]/g, '') : text;
  return text.length <= limit && !/\p{Cc}/u.test(check) ? text || null : undefined;
}

export function safeHttps(value) {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value) || /[\\\s]/u.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function dateValue(value) {
  if (value == null || value === '') return null;
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && parishDateBoundary(value) ? new Date(`${value}T00:00:00Z`) : undefined;
}

function imageData(images) {
  if (!Array.isArray(images) || images.length > 12) return null;
  const entries = images.map((image, position) => {
    const url = cleanText(image?.url, 2048);
    const alt = cleanText(image?.alt, 191);
    if (!alt || (!safeHttps(url) && !/^\/community\/[a-z\d._-]+\.(?:avif|webp|jpe?g|png)$/i.test(url || ''))) return null;
    return { position, url, alt };
  });
  return entries.some((entry) => !entry) || new Set(entries.map(({ url }) => url)).size !== entries.length ? null : entries;
}

function scheduleData(schedules) {
  if (!Array.isArray(schedules) || schedules.length > 28) return null;
  const entries = schedules.map((entry) => {
    if (!entry || !Number.isInteger(entry.weekday) || entry.weekday < 0 || entry.weekday > 6 || typeof entry.time !== 'string'
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time) || !hasEnum(MassFrequency, entry.frequency) || typeof entry.active !== 'boolean') return null;
    const notes = cleanText(entry.notes, 500);
    const validFrom = dateValue(entry.validFrom);
    const validUntil = dateValue(entry.validUntil);
    if (notes === undefined || validFrom === undefined || validUntil === undefined || (validFrom && validUntil && validFrom > validUntil)) return null;
    return { weekday: entry.weekday, time: entry.time, frequency: entry.frequency, active: entry.active, notes, validFrom, validUntil };
  });
  return entries.some((entry) => !entry) || new Set(entries.map(({ weekday, time, frequency, validFrom, validUntil }) => JSON.stringify([weekday, time, frequency, validFrom, validUntil]))).size !== entries.length ? null : entries;
}

export function communityData(body, existing) {
  const source = { status: 'ACTIVE', published: false, ...existing, ...body };
  const name = cleanText(source.name, 191);
  const slug = cleanText(source.slug, 100);
  if (!name || name.length < 3 || !validSlug(slug) || !hasEnum(CommunityType, source.type)) return { error: 'Informe nome, slug e tipo válidos.' };
  if (!hasEnum(CommunityStatus, source.status) || typeof source.published !== 'boolean') return { error: 'Status ou visibilidade inválidos.' };
  const data = { name, slug, type: source.type, matrixKey: source.type === 'MATRIX' ? 1 : null, status: source.status, published: source.status === 'ACTIVE' && source.published };
  for (const [field, limit] of Object.entries(limits)) {
    data[field] = cleanText(source[field], limit, longText.has(field));
    if (data[field] === undefined) return { error: `Há um valor inválido ou muito longo em ${field}.` };
  }
  if ((data.postalCode && !/^\d{5}-?\d{3}$/.test(data.postalCode)) || (data.state && !uf.test(data.state))
    || (data.feastDate && !dateValue(`2000-${data.feastDate}`))) return { error: 'Confira CEP, UF e data da festa (MM-DD).' };
  const latitude = source.latitude ?? null;
  const longitude = source.longitude ?? null;
  if ((latitude === null) !== (longitude === null) || (latitude !== null && (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180))) return { error: 'Informe latitude e longitude válidas ou deixe ambas vazias.' };
  if ((data.mapUrl && !safeHttps(data.mapUrl)) || (data.phone && !validPhone(data.phone)) || (data.whatsapp && !validPhone(data.whatsapp)) || (data.email && !validEmail(data.email))) return { error: 'Confira os contatos institucionais e use HTTPS no link de localização.' };
  if (data.published && (data.phone || data.whatsapp || data.email) && body.contactsAuthorized !== true
    && (!existing?.published || ['phone', 'whatsapp', 'email'].some((key) => data[key] !== existing[key]))) return { error: 'Confirme a autorização para divulgar os contatos institucionais.' };
  Object.assign(data, { latitude, longitude });
  const images = Object.hasOwn(body, 'images') ? imageData(body.images) : undefined;
  const schedules = Object.hasOwn(body, 'schedules') ? scheduleData(body.schedules) : undefined;
  if (images === null) return { error: 'As fotos devem ter URL válida, texto alternativo e endereços distintos (até 12 fotos).' };
  if (schedules === null) return { error: 'Confira os horários habituais, períodos e duplicações (até 28 horários).' };
  if (images?.length && body.imagesAuthorized !== true) return { error: 'Confirme a autorização de uso das fotografias.' };
  return { data, images, schedules };
}

export function publicEvent({ community, externalName, externalAddress, ...event }) {
  let location = null;
  if (community?.status === 'ACTIVE' && community.published) {
    const { id, status, published, ...place } = community;
    void id; void status; void published;
    location = place;
  } else if (externalName) {
    location = { name: externalName, address: externalAddress };
  }
  return { ...event, location };
}
