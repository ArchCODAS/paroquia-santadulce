import { CommunityStatus, CommunityType, Prisma } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../db.js';
import { staffOnly } from '../middleware/auth.js';
import { writeAudit } from '../services/audit.js';
import { hasStaleRevision, nextRecordRevision, readExpectedRevision, staleRevision } from '../services/record-revision.js';
import { communityData, eventOrder, hasEnum, publicEvent, publicEventFields, publishedEvent, validId, validSlug, visibleCommunity } from '../services/communities.js';

const router = Router();
const missing = { error: 'Comunidade não encontrada.' };
const orderBy = [{ matrixKey: 'desc' }, { name: 'asc' }, { id: 'asc' }];
const assets = { images: { orderBy: { position: 'asc' } }, schedules: { orderBy: [{ weekday: 'asc' }, { time: 'asc' }, { id: 'asc' }] } };
const upcoming = (now) => ({ startsAt: { gte: now }, cancelled: false });
const publicImage = { url: true, alt: true };
const publicSummary = { name: true, slug: true, type: true, summary: true, district: true, city: true };
const publicDetail = {
  ...publicSummary, patron: true, feastDate: true, history: true, postalCode: true, street: true, streetNumber: true, complement: true,
  state: true, latitude: true, longitude: true, mapUrl: true, phone: true, whatsapp: true, email: true, officeHours: true, additionalInfo: true,
  images: { select: publicImage, orderBy: { position: 'asc' } },
};

router.get('/communities', async (_req, res) => {
  const now = new Date();
  const rows = await prisma.community.findMany({
    where: visibleCommunity, orderBy,
    select: { ...publicSummary, images: { select: publicImage, orderBy: { position: 'asc' }, take: 1 },
      events: { where: { ...publishedEvent, ...upcoming(now) }, orderBy: eventOrder, take: 1, select: { title: true, startsAt: true, kind: true } } },
  });
  return res.json(rows.map(({ images, events, ...row }) => ({ ...row, photo: images[0] || null, nextEvent: events[0] || null })));
});

router.get('/communities/registration-options', async (_req, res) => {
  const rows = await prisma.community.findMany({ where: { status: CommunityStatus.ACTIVE, published: true }, orderBy, select: { id: true, name: true, type: true } });
  return res.json(rows);
});

router.get('/communities/:slug', async (req, res) => {
  if (!validSlug(req.params.slug)) return res.status(404).json(missing);
  const now = new Date();
  const today = new Date(`${new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(now)}T00:00:00Z`);
  const row = await prisma.community.findUnique({
    where: { slug: req.params.slug, ...visibleCommunity },
    select: { ...publicDetail,
      schedules: { ...assets.schedules, where: { active: true, OR: [{ validUntil: null }, { validUntil: { gte: today } }] },
        select: { weekday: true, time: true, frequency: true, notes: true, validFrom: true, validUntil: true } },
      events: { where: { ...publishedEvent, ...upcoming(now) }, orderBy: eventOrder, take: 30, select: publicEventFields },
    },
  });
  return row ? res.json({ ...row, events: row.events.map(publicEvent) }) : res.status(404).json(missing);
});

router.get('/admin/communities/options', ...staffOnly, async (_req, res) => {
  return res.json(await prisma.community.findMany({
    where: { status: 'ACTIVE' }, orderBy, select: { id: true, name: true, type: true, published: true },
  }));
});

router.get('/admin/communities', ...staffOnly, async (req, res) => {
  const { q = '', type, status, page: rawPage = '1' } = req.query;
  const page = Number(rawPage);
  const limit = 20;
  if (typeof q !== 'string' || q.length > 100 || (type !== undefined && !hasEnum(CommunityType, type))
    || (status !== undefined && !hasEnum(CommunityStatus, status)) || typeof rawPage !== 'string' || !Number.isInteger(page) || page < 1 || page > 10000) {
    return res.status(400).json({ error: 'Filtros de comunidades inválidos.' });
  }
  const where = { ...(q.trim() ? { name: { contains: q.trim() } } : {}), ...(type ? { type } : {}), ...(status ? { status } : {}) };
  const [items, total] = await prisma.$transaction([
    prisma.community.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit,
      select: { id: true, name: true, slug: true, type: true, status: true, published: true, updatedAt: true, district: true, city: true,
        _count: { select: { events: { where: upcoming(new Date()) } } } } }),
    prisma.community.count({ where }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  return res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
});

router.get('/admin/communities/:id', ...staffOnly, async (req, res) => {
  const row = validId(req.params.id) && await prisma.community.findUnique({ where: { id: req.params.id }, include: assets });
  return row ? res.json(row) : res.status(404).json(missing);
});

function communityConflict(error, res, next) {
  if (error.code === 'P2002') {
    return res.status(409).json({ error: String(error.meta?.target).includes('matrixKey') ? 'Já existe uma igreja matriz cadastrada.' : 'O slug ou um item do cadastro já está em uso.' });
  }
  if (error.code === 'P2034') return res.status(409).json({ error: 'Houve outra alteração simultânea. Tente novamente.' });
  return next(error);
}

async function save(req, res, next) {
  const id = req.params.id;
  if (id && !validId(id)) return res.status(404).json(missing);
  const expected = id ? readExpectedRevision(req.body) : null;
  if (expected === false) return res.status(400).json({ error: 'Revisão de comunidade inválida.' });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = id ? await tx.community.findUnique({ where: { id } }) : null;
      if (id && !existing) return { status: 404, data: missing };
      if (existing && hasStaleRevision(expected, existing.updatedAt)) return { status: 409, data: staleRevision };
      const { data, images, schedules, error } = communityData(req.body, existing);
      if (error) return { status: 400, data: { error } };
      if (existing?.status === 'ARCHIVED' && data.status === 'ACTIVE') return { status: 409, data: { error: 'Restaure a comunidade como inativa antes de reativá-la.' } };
      if (existing && existing.status === 'ACTIVE' && data.status !== 'ACTIVE') {
        const count = await tx.agendaEvent.count({ where: { communityId: id, ...upcoming(new Date()) } });
        if (count && req.body.confirmUpcoming !== true) return { status: 409, data: { error: `Há ${count} evento(s) futuro(s) vinculado(s). Confirme a alteração para preservar e regularizar os vínculos.`, upcomingCount: count } };
      }
      const fields = {
        ...data,
        ...(images ? { images: { ...(id ? { deleteMany: {} } : {}), create: images } } : {}),
        ...(schedules ? { schedules: { ...(id ? { deleteMany: {} } : {}), create: schedules } } : {}),
      };
      const row = existing
        ? await tx.community.update({ where: { id, ...(expected ? { updatedAt: expected } : {}) }, data: { ...fields, updatedAt: nextRecordRevision(existing.updatedAt) }, include: assets })
        : await tx.community.create({ data: fields, include: assets });
      await writeAudit(req, id ? 'COMMUNITY_UPDATED' : 'COMMUNITY_CREATED', 'Community', row.id, { status: row.status, published: row.published, type: row.type }, tx);
      return { status: id ? 200 : 201, data: row };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return res.status(result.status).json(result.data);
  } catch (error) {
    if (error.code === 'P2025' && expected) return res.status(409).json(staleRevision);
    return communityConflict(error, res, next);
  }
}

router.post('/admin/communities', ...staffOnly, save);
router.patch('/admin/communities/:id', ...staffOnly, save);

export default router;
