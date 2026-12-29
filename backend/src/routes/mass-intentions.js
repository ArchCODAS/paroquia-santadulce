import { Router } from 'express';
import { MassIntentStatus, Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { prisma } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { normalizeText, validEmail } from '../utils.js';
import { validId } from '../services/communities.js';
import { writeAudit } from '../services/audit.js';

const router = Router();
const memberOnly = [authenticateToken, requireRole(Role.MEMBER)];
const staffOnly = [authenticateToken, requireRole(Role.ADMIN, Role.SECRETARY)];
const statuses = new Set(Object.values(MassIntentStatus));
const publicStatus = (status) => ({ PENDING: 'Pendente', UNDER_REVIEW: 'Em análise', CONFIRMED: 'Confirmada', CELEBRATED: 'Celebrada', REFUSED: 'Recusada', CANCELLED: 'Cancelada' }[status] || status);
const intentSelect = {
  id: true, protocol: true, status: true, personNames: true, requesterName: true, description: true, observations: true, secretaryNotes: true, createdAt: true, updatedAt: true,
  category: { select: { id: true, name: true, slug: true } },
  requester: { select: { id: true, nome: true, email: true } },
  requesterCommunity: { select: { id: true, name: true, slug: true } },
  celebrationCommunity: { select: { id: true, name: true, slug: true } },
  event: { select: { id: true, title: true, startsAt: true, published: true, cancelled: true, communityId: true } },
};
const memberIntentSelect = {
  id: true, protocol: true, status: true, personNames: true, description: true, observations: true, createdAt: true, updatedAt: true,
  category: { select: { id: true, name: true, slug: true } },
  requesterCommunity: { select: { id: true, name: true, slug: true } },
  celebrationCommunity: { select: { id: true, name: true, slug: true } },
  event: { select: { id: true, title: true, startsAt: true, published: true, cancelled: true, communityId: true } },
};
const clean = (value, max) => {
  const text = normalizeText(value);
  return text ? text.slice(0, max) : '';
};
const protocol = () => `INT-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`;
const activeEventWhere = () => ({ published: true, cancelled: false, acceptsIntentions: true, startsAt: { gt: new Date() } });
const transitions = {
  [MassIntentStatus.PENDING]: new Set([MassIntentStatus.UNDER_REVIEW, MassIntentStatus.CONFIRMED, MassIntentStatus.REFUSED, MassIntentStatus.CANCELLED]),
  [MassIntentStatus.UNDER_REVIEW]: new Set([MassIntentStatus.CONFIRMED, MassIntentStatus.REFUSED, MassIntentStatus.CANCELLED]),
  [MassIntentStatus.CONFIRMED]: new Set([MassIntentStatus.CELEBRATED, MassIntentStatus.CANCELLED]),
  [MassIntentStatus.CELEBRATED]: new Set(),
  [MassIntentStatus.REFUSED]: new Set(),
  [MassIntentStatus.CANCELLED]: new Set(),
};

function eventIsAvailable(event, count = null) {
  if (!event || !event.published || event.cancelled || !event.acceptsIntentions || event.startsAt <= new Date()) return 'A celebração não aceita novas intenções.';
  if (event.communityId && event.community && (event.community.status !== 'ACTIVE' || !event.community.published)) return 'A comunidade desta celebração não está disponível.';
  if (event.intentionsDeadline && event.intentionsDeadline <= new Date()) return 'O prazo para solicitar esta celebração terminou.';
  if (event.intentionLimit !== null && count !== null && count >= event.intentionLimit) return 'Esta celebração atingiu o limite de intenções.';
  return null;
}
async function availableEvents() {
  const events = await prisma.agendaEvent.findMany({ where: activeEventWhere(), orderBy: { startsAt: 'asc' }, include: { community: { select: { id: true, name: true, slug: true, status: true, published: true } } } });
  const counts = await prisma.massIntent.groupBy({ by: ['eventId'], where: { eventId: { in: events.map((event) => event.id) }, status: { notIn: [MassIntentStatus.CANCELLED, MassIntentStatus.REFUSED] } }, _count: { _all: true } });
  const countByEvent = new Map(counts.map((item) => [item.eventId, item._count._all]));
  return events.filter((event) => event.communityId ? event.community?.status === 'ACTIVE' && event.community.published : true)
    .filter((event) => !eventIsAvailable(event, countByEvent.get(event.id) || 0))
    .map((event) => ({ ...event, reserved: countByEvent.get(event.id) || 0 }));
}
async function notify(tx, userId, intentId, type, message) {
  await tx.notification.create({ data: { userId, intentId, type, message } });
}
function serialized(item) {
  return { ...item, statusLabel: publicStatus(item.status), event: item.event ? { ...item.event, startsAt: item.event.startsAt.toISOString() } : null, createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() };
}

router.get('/member/mass-intentions/options', ...memberOnly, async (_req, res) => {
  const [categories, events, communities] = await Promise.all([
    prisma.intentCategory.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true } }),
    availableEvents(),
    prisma.community.findMany({ where: { status: 'ACTIVE', published: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true } }),
  ]);
  return res.json({ categories, events, communities });
});

router.get('/member/mass-intentions', ...memberOnly, async (req, res) => {
  const items = await prisma.massIntent.findMany({ where: { requesterId: req.user.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: memberIntentSelect });
  return res.json(items.map(serialized));
});

router.get('/member/mass-intentions/:id', ...memberOnly, async (req, res) => {
  const intent = await prisma.massIntent.findFirst({ where: { id: req.params.id, requesterId: req.user.id }, select: { ...memberIntentSelect, history: { orderBy: { createdAt: 'asc' }, select: { fromStatus: true, toStatus: true, note: true, createdAt: true } } } });
  if (!intent) return res.status(404).json({ error: 'Intenção não encontrada.' });
  return res.json({ intent: serialized(intent), history: intent.history.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString(), statusLabel: publicStatus(entry.toStatus) })) });
});

router.get('/member/notifications', ...memberOnly, async (req, res) => {
  const notifications = await prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, type: true, message: true, readAt: true, createdAt: true, intentId: true } });
  return res.json(notifications.map((item) => ({ ...item, createdAt: item.createdAt.toISOString(), readAt: item.readAt?.toISOString() || null })));
});

router.post('/member/mass-intentions', ...memberOnly, async (req, res, next) => {
  const categoryId = clean(req.body.categoryId, 191);
  const eventId = clean(req.body.eventId, 191);
  const personNames = clean(req.body.personNames, 500);
  const description = clean(req.body.description, 4000);
  const observations = clean(req.body.observations, 1000);
  if (!validId(categoryId) || !validId(eventId) || personNames.length < 2 || description.length > 4000 || observations.length > 1000) return res.status(400).json({ error: 'Informe categoria, celebração e nomes válidos.' });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const [category, event, count, requesterMember] = await Promise.all([
        tx.intentCategory.findFirst({ where: { id: categoryId, active: true } }),
        tx.agendaEvent.findUnique({ where: { id: eventId }, include: { community: { select: { id: true, name: true, slug: true, status: true, published: true } } } }),
        tx.massIntent.count({ where: { eventId, status: { notIn: [MassIntentStatus.CANCELLED, MassIntentStatus.REFUSED] } } }),
        tx.member.findUnique({ where: { userId: req.user.id }, select: { communityId: true } }),
      ]);
      if (!category) return { error: { status: 400, message: 'Categoria indisponível.' } };
      const availability = eventIsAvailable(event, count);
      if (availability) return { error: { status: 409, message: availability } };
      const status = event.intentionsAutoConfirm ? MassIntentStatus.CONFIRMED : MassIntentStatus.PENDING;
      const item = await tx.massIntent.create({ data: {
        protocol: protocol(), requesterId: req.user.id, requesterCommunityId: requesterMember?.communityId || null, celebrationCommunityId: event.communityId, eventId, categoryId, status, personNames, description: description || null, observations,
        history: { create: { toStatus: status, note: 'Solicitação criada pelo portal do fiel.' } },
      }, select: memberIntentSelect });
      await notify(tx, req.user.id, item.id, 'MASS_INTENT_CREATED', status === MassIntentStatus.CONFIRMED ? 'Sua intenção foi confirmada automaticamente.' : 'Sua intenção foi recebida e aguarda análise da secretaria.');
      await writeAudit(req, 'MASS_INTENT_CREATED', 'MassIntent', item.id, { protocol: item.protocol, eventId, categoryId }, tx);
      return { item };
    }, { maxWait: 10000, timeout: 20000 });
    if (result.error) return res.status(result.error.status).json({ error: result.error.message });
    return res.status(201).json({ intent: serialized(result.item) });
  } catch (error) {
    if (error.code === 'P2028') return res.status(503).json({ error: 'O banco demorou para concluir a solicitação. Consulte suas intenções antes de tentar novamente.' });
    return next(error);
  }
});

router.patch('/member/mass-intentions/:id/cancel', ...memberOnly, async (req, res, next) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.massIntent.findFirst({ where: { id: req.params.id, requesterId: req.user.id }, select: { id: true, protocol: true, status: true } });
      if (!current) return { status: 404, body: { error: 'Intenção não encontrada.' } };
      if (current.status !== MassIntentStatus.PENDING) return { status: 409, body: { error: 'Somente solicitações pendentes podem ser canceladas pelo fiel.' } };
      const changed = await tx.massIntent.updateMany({ where: { id: current.id, requesterId: req.user.id, status: MassIntentStatus.PENDING }, data: { status: MassIntentStatus.CANCELLED } });
      if (changed.count !== 1) return { status: 409, body: { error: 'A solicitação já foi alterada. Atualize a página e tente novamente.' } };
      await tx.massIntentHistory.create({ data: { intentId: current.id, fromStatus: current.status, toStatus: MassIntentStatus.CANCELLED, note: 'Cancelada pelo fiel.' } });
      const updated = await tx.massIntent.findUnique({ where: { id: current.id }, select: memberIntentSelect });
      await notify(tx, req.user.id, current.id, 'MASS_INTENT_CANCELLED', 'Sua solicitação de intenção foi cancelada.');
      await writeAudit(req, 'MASS_INTENT_CANCELLED_BY_MEMBER', 'MassIntent', current.id, { protocol: current.protocol }, tx);
      return { status: 200, body: { intent: serialized(updated) } };
    });
    return res.status(result.status).json(result.body);
  } catch (error) { return next(error); }
});

router.post('/admin/mass-intentions', ...staffOnly, async (req, res, next) => {
  const requesterId = clean(req.body.requesterId, 191);
  const requesterEmail = clean(req.body.requesterEmail, 191).toLowerCase();
  const requesterName = clean(req.body.requesterName, 191);
  const categoryId = clean(req.body.categoryId, 191);
  const eventId = clean(req.body.eventId, 191);
  const personNames = clean(req.body.personNames, 500);
  const description = clean(req.body.description, 4000);
  const observations = clean(req.body.observations, 1000);
  const status = req.body.status || MassIntentStatus.CONFIRMED;
  if ((requesterId && !validId(requesterId)) || (requesterEmail && !validEmail(requesterEmail)) || !validId(categoryId) || !validId(eventId) || !statuses.has(status) || personNames.length < 2) return res.status(400).json({ error: 'Informe categoria, celebração e nomes da intenção válidos.' });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const requester = requesterId || requesterEmail ? await tx.user.findFirst({ where: requesterId ? { id: requesterId, role: Role.MEMBER } : { email: requesterEmail, role: Role.MEMBER }, select: { id: true, member: { select: { communityId: true } } } }) : null;
      const category = await tx.intentCategory.findFirst({ where: { id: categoryId, active: true }, select: { id: true } });
      const event = await tx.agendaEvent.findUnique({ where: { id: eventId }, include: { community: { select: { id: true, name: true, slug: true, status: true, published: true } } } });
      if ((requesterId || requesterEmail) && !requester) return { status: 404, body: { error: 'Fiel não encontrado.' } };
      if (!category) return { status: 400, body: { error: 'Categoria indisponível.' } };
      const count = await tx.massIntent.count({ where: { eventId, status: { notIn: [MassIntentStatus.CANCELLED, MassIntentStatus.REFUSED] } } });
      const availability = eventIsAvailable(event, count);
      if (availability) return { status: 409, body: { error: availability } };
      const finalStatus = status === MassIntentStatus.PENDING || status === MassIntentStatus.UNDER_REVIEW || status === MassIntentStatus.CONFIRMED ? status : MassIntentStatus.CONFIRMED;
      const item = await tx.massIntent.create({ data: { protocol: protocol(), requesterId: requester?.id || null, requesterName: requesterName || null, requesterCommunityId: requester?.member?.communityId || null, celebrationCommunityId: event.communityId, eventId, categoryId, status: finalStatus, personNames, description: description || null, observations, history: { create: { toStatus: finalStatus, note: 'Cadastrada presencialmente pela secretaria.', actorId: req.user.id } } }, select: intentSelect });
      if (requester) await notify(tx, requester.id, item.id, 'MASS_INTENT_CREATED_BY_STAFF', `A secretaria cadastrou a intenção ${item.protocol}.`);
      await writeAudit(req, 'MASS_INTENT_CREATED_BY_STAFF', 'MassIntent', item.id, { protocol: item.protocol, eventId, categoryId }, tx);
      return { status: 201, body: { intent: serialized(item) } };
    });
    return res.status(result.status).json(result.body);
  } catch (error) { return next(error); }
});

router.get('/admin/mass-intentions/options', ...staffOnly, async (_req, res) => {
  const [categories, events, communities] = await Promise.all([
    prisma.intentCategory.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }], select: { id: true, name: true, slug: true, active: true } }),
    prisma.agendaEvent.findMany({ orderBy: { startsAt: 'desc' }, take: 500, include: { community: { select: { id: true, name: true, slug: true } } } }),
    prisma.community.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true } }),
  ]);
  return res.json({ categories, events: events.map((event) => ({ ...event, startsAt: event.startsAt.toISOString() })), communities });
});

router.get('/admin/mass-intentions', ...staffOnly, async (req, res, next) => {
  const { status, categoryId, communityId, eventId, from, to, q = '', page = '1', limit = '20' } = req.query;
  const pageNumber = Number(page), pageLimit = Number(limit);
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || !Number.isInteger(pageLimit) || pageLimit < 1 || pageLimit > 100) return res.status(400).json({ error: 'Paginação inválida.' });
  if (status && !statuses.has(status)) return res.status(400).json({ error: 'Status inválido.' });
  if (typeof q !== 'string' || q.length > 128) return res.status(400).json({ error: 'Busca inválida.' });
  const where = { ...(status ? { status } : {}), ...(categoryId && validId(categoryId) ? { categoryId } : {}), ...(communityId && validId(communityId) ? { celebrationCommunityId: communityId } : {}), ...(eventId && validId(eventId) ? { eventId } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: new Date(`${from}T00:00:00-03:00`) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59.999-03:00`) } : {}) } } : {}),
    ...(q.trim() ? { OR: [{ protocol: q.trim() }, { personNames: { contains: q.trim() } }, { requesterName: { contains: q.trim() } }, { requester: { nome: { contains: q.trim() } } }] } : {}) };
  try {
    const [items, total] = await prisma.$transaction([prisma.massIntent.findMany({ where, skip: (pageNumber - 1) * pageLimit, take: pageLimit, orderBy: { createdAt: 'desc' }, select: intentSelect }), prisma.massIntent.count({ where })]);
    return res.json({ items: items.map(serialized), page: pageNumber, limit: pageLimit, total, totalPages: Math.ceil(total / pageLimit) });
  } catch (error) { return next(error); }
});

router.get('/admin/mass-intentions/:id', ...staffOnly, async (req, res) => {
  const intent = await prisma.massIntent.findUnique({ where: { id: req.params.id }, select: { ...intentSelect, history: { orderBy: { createdAt: 'desc' }, include: { actor: { select: { nome: true, email: true } } } } } });
  if (!intent) return res.status(404).json({ error: 'Intenção não encontrada.' });
  return res.json({ intent: serialized(intent) });
});

router.patch('/admin/mass-intentions/:id', ...staffOnly, async (req, res, next) => {
  const status = req.body.status;
  const categoryId = req.body.categoryId;
  const eventId = req.body.eventId;
  const secretaryNotes = req.body.secretaryNotes === null ? null : clean(req.body.secretaryNotes, 2000);
  const changeReason = clean(req.body.changeReason, 2000);
  if (status !== undefined && !statuses.has(status)) return res.status(400).json({ error: 'Status inválido.' });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.massIntent.findUnique({ where: { id: req.params.id }, select: { ...intentSelect, status: true, eventId: true, categoryId: true } });
      if (!current) return { status: 404, body: { error: 'Intenção não encontrada.' } };
      if (eventId !== undefined && eventId !== current.eventId && !changeReason) return { status: 400, body: { error: 'Informe a justificativa para alterar a celebração.' } };
      let event = current.event;
      if (eventId !== undefined && eventId !== current.eventId) {
        if (!validId(eventId)) return { status: 400, body: { error: 'Celebração inválida.' } };
        event = await tx.agendaEvent.findUnique({ where: { id: eventId }, include: { community: { select: { id: true, status: true, published: true } } } });
        const availability = eventIsAvailable(event);
        if (availability) return { status: 409, body: { error: availability } };
      }
      if (categoryId !== undefined && (!validId(categoryId))) return { status: 400, body: { error: 'Categoria inválida.' } };
      if (categoryId !== undefined) {
        const category = await tx.intentCategory.findFirst({ where: { id: categoryId, active: true }, select: { id: true } });
        if (!category) return { status: 400, body: { error: 'Categoria indisponível.' } };
      }
      if (status && status !== current.status && !transitions[current.status]?.has(status)) return { status: 409, body: { error: `Não é possível alterar ${publicStatus(current.status).toLowerCase()} para ${publicStatus(status).toLowerCase()}.` } };
      if (status === MassIntentStatus.REFUSED && !changeReason && !secretaryNotes) return { status: 400, body: { error: 'Informe o motivo da recusa.' } };
      const updated = await tx.massIntent.update({ where: { id: current.id }, data: {
        ...(status ? { status } : {}), ...(categoryId ? { categoryId } : {}), ...(eventId !== undefined ? { eventId, celebrationCommunityId: event?.communityId || null } : {}), ...(req.body.secretaryNotes !== undefined ? { secretaryNotes } : {}), changedById: req.user.id,
        ...(status && status !== current.status ? { history: { create: { fromStatus: current.status, toStatus: status, note: changeReason || secretaryNotes || null, actorId: req.user.id } } } : {}),
      }, select: intentSelect });
      const changedStatus = status && status !== current.status;
      if (changedStatus && current.requester) await notify(tx, current.requester.id, current.id, `MASS_INTENT_${status}`, `Sua intenção ${current.protocol} está agora como “${publicStatus(status)}”.`);
      if (current.requester && eventId !== undefined && eventId !== current.eventId) await notify(tx, current.requester.id, current.id, 'MASS_INTENT_EVENT_CHANGED', `A celebração da intenção ${current.protocol} foi alterada pela secretaria.`);
      await writeAudit(req, 'MASS_INTENT_UPDATED', 'MassIntent', current.id, { protocol: current.protocol, ...(changedStatus ? { fromStatus: current.status, toStatus: status } : {}), ...(eventId !== undefined ? { eventId, changeReason } : {}) }, tx);
      return { status: 200, body: { intent: serialized(updated) } };
    });
    return res.status(result.status).json(result.body);
  } catch (error) { return next(error); }
});

router.post('/admin/mass-intentions/categories', ...staffOnly, async (req, res, next) => {
  const name = clean(req.body.name, 100); const slug = clean(req.body.slug || name, 100).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (name.length < 2 || !slug) return res.status(400).json({ error: 'Informe um nome de categoria válido.' });
  try { return res.status(201).json({ category: await prisma.intentCategory.create({ data: { name, slug } }) }); }
  catch (error) { if (error.code === 'P2002') return res.status(409).json({ error: 'Essa categoria já existe.' }); return next(error); }
});
router.patch('/admin/mass-intentions/categories/:id', ...staffOnly, async (req, res, next) => {
  const name = clean(req.body.name, 100); if (name.length < 2 || typeof req.body.active !== 'boolean') return res.status(400).json({ error: 'Informe nome e situação da categoria.' });
  try { return res.json({ category: await prisma.intentCategory.update({ where: { id: req.params.id }, data: { name, active: req.body.active } }) }); }
  catch (error) { if (error.code === 'P2025') return res.status(404).json({ error: 'Categoria não encontrada.' }); return next(error); }
});

export default router;
