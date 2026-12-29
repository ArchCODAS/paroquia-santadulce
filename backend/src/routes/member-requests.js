import { CommunityTransferStatus, MassIntentStatus, Role } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { publicProfile, serializeDonation } from '../utils.js';

const router = Router();
const memberOnly = [authenticateToken, requireRole(Role.MEMBER)];
const requestTypes = new Set(['ALL', 'COMMUNITY', 'MASS_INTENT']);
const statusLabels = {
  PENDING: 'Pendente', UNDER_REVIEW: 'Em análise', APPROVED: 'Aprovada', CONFIRMED: 'Confirmada',
  CELEBRATED: 'Celebrada', REFUSED: 'Recusada', CANCELLED: 'Cancelada',
};
const transferLabels = { PENDING: 'Pendente', APPROVED: 'Aprovada', REFUSED: 'Recusada', CANCELLED: 'Cancelada' };

const communitySelect = { id: true, name: true, slug: true, type: true };
const intentSelect = {
  id: true, protocol: true, status: true, personNames: true, description: true, observations: true,
  createdAt: true, updatedAt: true,
  category: { select: { id: true, name: true, slug: true } },
  requesterCommunity: { select: communitySelect }, celebrationCommunity: { select: communitySelect },
  event: { select: { id: true, title: true, startsAt: true, published: true, cancelled: true, communityId: true } },
};
const transferSelect = {
  id: true, status: true, reason: true, requestedAt: true, decidedAt: true,
  fromCommunity: { select: communitySelect }, toCommunity: { select: communitySelect },
};

const iso = (value) => (value instanceof Date ? value.toISOString() : value || null);
const protocolForTransfer = (id) => `COM-${id.replaceAll('-', '').slice(0, 10).toUpperCase()}`;
const dateValue = (value, end = false) => {
  if (!value) return null;
  const date = new Date(`${value}T${end ? '23:59:59.999' : '00:00:00'}-03:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

function normalizeTransfer(item) {
  const updatedAt = item.decidedAt || item.requestedAt;
  return {
    id: item.id, sourceId: item.id, type: 'COMMUNITY_TRANSFER', typeLabel: 'Comunidade',
    protocol: protocolForTransfer(item.id), title: 'Alteração de comunidade',
    summary: item.toCommunity ? `Vínculo com ${item.toCommunity.name}` : 'Solicitação de vínculo comunitário',
    submittedAt: iso(item.requestedAt), updatedAt: iso(updatedAt), status: item.status,
    statusLabel: transferLabels[item.status] || item.status, reason: item.reason || '',
    fromCommunity: item.fromCommunity, toCommunity: item.toCommunity,
  };
}

function normalizeIntent(item) {
  const event = item.event ? { ...item.event, startsAt: iso(item.event.startsAt) } : null;
  return {
    id: item.id, sourceId: item.id, type: 'MASS_INTENT', typeLabel: 'Intenção de Missa',
    protocol: item.protocol, title: `Intenção de Missa — ${item.category?.name || 'Solicitação'}`,
    summary: item.personNames, submittedAt: iso(item.createdAt), updatedAt: iso(item.updatedAt),
    status: item.status, statusLabel: statusLabels[item.status] || item.status,
    category: item.category, event, celebrationCommunity: item.celebrationCommunity,
    requesterCommunity: item.requesterCommunity, personNames: item.personNames,
  };
}

async function findRequests(userId, query = {}) {
  const type = String(query.type || 'ALL').toUpperCase();
  if (!requestTypes.has(type)) return { error: 'Tipo de solicitação inválido.' };
  const status = query.status ? String(query.status).toUpperCase() : null;
  if (status && !Object.hasOwn(statusLabels, status) && !Object.hasOwn(transferLabels, status)) return { error: 'Status inválido.' };
  const from = dateValue(query.from); const to = dateValue(query.to, true);
  if (query.from && !from || query.to && !to || from && to && from > to) return { error: 'Período inválido.' };
  const page = Number(query.page || 1); const limit = Number(query.limit || 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return { error: 'Paginação inválida.' };
  const transfersPromise = type === 'MASS_INTENT' ? Promise.resolve([]) : prisma.communityTransferRequest.findMany({
    where: { requesterId: userId, ...(status && Object.hasOwn(transferLabels, status) ? { status } : {}), ...(from || to ? { requestedAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) },
    select: transferSelect,
  });
  const intentsPromise = type === 'COMMUNITY' ? Promise.resolve([]) : prisma.massIntent.findMany({
    where: { requesterId: userId, ...(status && Object.hasOwn(statusLabels, status) ? { status } : {}), ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) },
    select: { ...intentSelect },
  });
  const [transfers, intents] = await Promise.all([transfersPromise, intentsPromise]);
  const items = [...transfers.map(normalizeTransfer), ...intents.map(normalizeIntent)]
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
  const total = items.length;
  return { items: items.slice((page - 1) * limit, page * limit), page, limit, total, totalPages: Math.ceil(total / limit) };
}

router.get('/member/requests', ...memberOnly, async (req, res, next) => {
  try {
    const result = await findRequests(req.user.id, req.query);
    if (result.error) return res.status(400).json({ error: result.error });
    return res.json(result);
  } catch (error) { return next(error); }
});

router.get('/member/requests/:type/:id', ...memberOnly, async (req, res, next) => {
  try {
    const type = String(req.params.type).toUpperCase();
    if (!requestTypes.has(type) || type === 'ALL') return res.status(400).json({ error: 'Tipo de solicitação inválido.' });
    if (type === 'COMMUNITY') {
      const item = await prisma.communityTransferRequest.findFirst({ where: { id: req.params.id, requesterId: req.user.id }, select: { ...transferSelect } });
      if (!item) return res.status(404).json({ error: 'Solicitação não encontrada.' });
      const history = [{ status: 'PENDING', statusLabel: 'Pendente', at: iso(item.requestedAt), note: 'Solicitação enviada pelo portal.' }];
      if (item.decidedAt) history.push({ status: item.status, statusLabel: transferLabels[item.status] || item.status, at: iso(item.decidedAt), note: item.status === 'APPROVED' ? 'Solicitação aprovada pela secretaria.' : 'Solicitação encerrada pela secretaria.' });
      return res.json({ request: normalizeTransfer(item), history });
    }
    const item = await prisma.massIntent.findFirst({ where: { id: req.params.id, requesterId: req.user.id }, select: { ...intentSelect, history: { orderBy: { createdAt: 'asc' }, select: { fromStatus: true, toStatus: true, note: true, createdAt: true } } } });
    if (!item) return res.status(404).json({ error: 'Solicitação não encontrada.' });
    return res.json({ request: normalizeIntent(item), details: { description: item.description, observations: item.observations }, history: item.history.map((entry) => ({ status: entry.toStatus, statusLabel: statusLabels[entry.toStatus] || entry.toStatus, at: iso(entry.createdAt), note: entry.note || null })) });
  } catch (error) { return next(error); }
});

router.patch('/member/requests/community/:id/cancel', ...memberOnly, async (req, res, next) => {
  try {
    const current = await prisma.communityTransferRequest.findFirst({ where: { id: req.params.id, requesterId: req.user.id }, select: { id: true, status: true } });
    if (!current) return res.status(404).json({ error: 'Solicitação não encontrada.' });
    if (current.status !== CommunityTransferStatus.PENDING) return res.status(409).json({ error: 'Somente solicitações pendentes podem ser canceladas.' });
    const updated = await prisma.communityTransferRequest.updateMany({ where: { id: current.id, requesterId: req.user.id, status: CommunityTransferStatus.PENDING }, data: { status: CommunityTransferStatus.CANCELLED, decidedAt: new Date() } });
    if (updated.count !== 1) return res.status(409).json({ error: 'A solicitação já foi alterada. Atualize a página.' });
    await prisma.notification.create({ data: { userId: req.user.id, type: 'COMMUNITY_TRANSFER_CANCELLED', message: 'Sua solicitação de alteração de comunidade foi cancelada.' } });
    return res.json({ message: 'Solicitação cancelada.' });
  } catch (error) { return next(error); }
});

router.patch('/member/notifications/:id/read', ...memberOnly, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({ where: { id: req.params.id, userId: req.user.id }, data: { readAt: new Date() } });
    return res.status(204).end();
  } catch (error) { return next(error); }
});

router.get('/member/overview', ...memberOnly, async (req, res, next) => {
  try {
    const now = new Date();
    const [user, donations, intents, requests, events, notifications] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.user.id }, select: { id: true, nome: true, email: true, receberComunicados: true, createdAt: true, emailVerifiedAt: true, phoneVerifiedAt: true, member: { select: { telefone: true, community: { select: communitySelect } } } } }),
      prisma.donation.findMany({ where: { member: { userId: req.user.id } }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, amount: true, status: true, kind: true, createdAt: true, confirmedAt: true } }),
      prisma.massIntent.findMany({ where: { requesterId: req.user.id, status: { in: [MassIntentStatus.CONFIRMED, MassIntentStatus.CELEBRATED] } }, orderBy: { updatedAt: 'desc' }, take: 5, select: { ...intentSelect } }),
      findRequests(req.user.id, { limit: 5 }),
      prisma.agendaEvent.findMany({ where: { published: true, cancelled: false, startsAt: { gt: now } }, orderBy: { startsAt: 'asc' }, take: 3, select: { id: true, title: true, startsAt: true, community: { select: communitySelect } } }),
      prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, type: true, message: true, readAt: true, createdAt: true, intentId: true } }),
    ]);
    if (!user) return res.status(401).json({ error: 'Sessão encerrada. Entre novamente.', code: 'SESSION_REVOKED' });
    return res.json({ user: publicProfile(user, user.member).user, donations: donations.map(serializeDonation), intentions: intents.map(normalizeIntent), requests: requests.items, upcomingEvents: events.map((event) => ({ ...event, startsAt: iso(event.startsAt) })), notifications: notifications.map((item) => ({ ...item, createdAt: iso(item.createdAt), readAt: iso(item.readAt) })) });
  } catch (error) { return next(error); }
});

export default router;
