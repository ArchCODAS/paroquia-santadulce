import { CommunityTransferStatus, Prisma, Role } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { normalizeText } from '../utils.js';
import { validId } from '../services/communities.js';
import { writeAudit } from '../services/audit.js';

const router = Router();
const memberOnly = [authenticateToken, requireRole(Role.MEMBER)];
const staffOnly = [authenticateToken, requireRole(Role.ADMIN, Role.SECRETARY)];
const communitySelect = { id: true, name: true, slug: true, type: true, status: true, published: true };
const statuses = new Set(Object.values(CommunityTransferStatus));

router.get('/member/community', ...memberOnly, async (req, res) => {
  const member = await prisma.member.findUnique({ where: { userId: req.user.id }, select: { id: true, community: { select: communitySelect }, communityTransfers: { where: { status: CommunityTransferStatus.PENDING }, orderBy: { requestedAt: 'desc' }, take: 1, select: { id: true, status: true, reason: true, requestedAt: true, toCommunity: { select: communitySelect } } } } });
  if (!member) return res.status(404).json({ error: 'Cadastro de fiel não encontrado.' });
  return res.json({ community: member.community, pendingTransfer: member.communityTransfers[0] || null });
});

router.post('/member/community-transfer', ...memberOnly, async (req, res, next) => {
  const toCommunityId = normalizeText(req.body.toCommunityId);
  const reason = normalizeText(req.body.reason);
  if (!validId(toCommunityId) || reason.length > 1000) return res.status(400).json({ error: 'Informe uma comunidade válida e uma justificativa de até 1.000 caracteres.' });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const member = await tx.member.findUnique({ where: { userId: req.user.id }, select: { id: true, communityId: true } });
      const target = await tx.community.findFirst({ where: { id: toCommunityId, status: 'ACTIVE', published: true }, select: { id: true, name: true } });
      if (!member) return { status: 404, body: { error: 'Cadastro de fiel não encontrado.' } };
      if (!target) return { status: 400, body: { error: 'Selecione uma comunidade ativa.' } };
      if (member.communityId === toCommunityId) return { status: 409, body: { error: 'Você já está vinculado a esta comunidade.' } };
      const pending = await tx.communityTransferRequest.findFirst({ where: { memberId: member.id, status: CommunityTransferStatus.PENDING }, select: { id: true } });
      if (pending) return { status: 409, body: { error: 'Já existe uma solicitação de alteração em análise.' } };
      const request = await tx.communityTransferRequest.create({ data: { memberId: member.id, requesterId: req.user.id, fromCommunityId: member.communityId, toCommunityId, reason } });
      await writeAudit(req, 'COMMUNITY_TRANSFER_REQUESTED', 'CommunityTransferRequest', request.id, { fromCommunityId: member.communityId, toCommunityId }, tx);
      return { status: 201, body: { request: { id: request.id, status: request.status, requestedAt: request.requestedAt, target } } };
    });
    return res.status(result.status).json(result.body);
  } catch (error) { return next(error); }
});

router.get('/admin/community-transfers', ...staffOnly, async (req, res, next) => {
  const status = req.query.status || CommunityTransferStatus.PENDING;
  const communityId = req.query.communityId;
  if (!statuses.has(status) || (communityId && !validId(communityId))) return res.status(400).json({ error: 'Filtro de solicitações inválido.' });
  try {
    const items = await prisma.communityTransferRequest.findMany({ where: { status, ...(communityId ? { toCommunityId: communityId } : {}) }, orderBy: { requestedAt: 'asc' }, take: 200, select: { id: true, status: true, reason: true, administrativeNote: true, requestedAt: true, decidedAt: true, member: { select: { id: true, nome: true, email: true, community: { select: communitySelect } } }, fromCommunity: { select: communitySelect }, toCommunity: { select: communitySelect }, requester: { select: { id: true, nome: true, email: true } }, decidedBy: { select: { id: true, nome: true } } } });
    return res.json(items);
  } catch (error) { return next(error); }
});

router.patch('/admin/community-transfers/:id', ...staffOnly, async (req, res, next) => {
  const status = req.body.status;
  const note = normalizeText(req.body.administrativeNote);
  if (!statuses.has(status) || status === CommunityTransferStatus.PENDING || note.length > 2000) return res.status(400).json({ error: 'Informe uma decisão e uma observação válida.' });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.communityTransferRequest.findUnique({ where: { id: req.params.id }, include: { member: true, toCommunity: { select: communitySelect } } });
      if (!current) return { status: 404, body: { error: 'Solicitação não encontrada.' } };
      if (current.status !== CommunityTransferStatus.PENDING) return { status: 409, body: { error: 'Esta solicitação já foi decidida.' } };
      if (status === CommunityTransferStatus.APPROVED && (current.toCommunity.status !== 'ACTIVE' || !current.toCommunity.published)) return { status: 409, body: { error: 'A comunidade de destino não está ativa para novos vínculos.' } };
      const decidedAt = new Date();
      const updated = await tx.communityTransferRequest.update({ where: { id: current.id, status: CommunityTransferStatus.PENDING }, data: { status, administrativeNote: note || null, decidedAt, decidedById: req.user.id } });
      if (status === CommunityTransferStatus.APPROVED) {
        await tx.member.update({ where: { id: current.memberId }, data: { communityId: current.toCommunityId } });
        await tx.communityMembershipHistory.create({ data: { memberId: current.memberId, fromCommunityId: current.fromCommunityId, toCommunityId: current.toCommunityId, changedById: req.user.id, reason: current.reason || note || 'Solicitação aprovada.' } });
      }
      await tx.notification.create({ data: { userId: current.requesterId, type: `COMMUNITY_TRANSFER_${status}`, message: status === CommunityTransferStatus.APPROVED ? `Sua comunidade de origem foi alterada para ${current.toCommunity.name}.` : 'Sua solicitação de alteração de comunidade foi recusada pela secretaria.' } });
      await writeAudit(req, `COMMUNITY_TRANSFER_${status}`, 'CommunityTransferRequest', current.id, { memberId: current.memberId, fromCommunityId: current.fromCommunityId, toCommunityId: current.toCommunityId }, tx);
      return { status: 200, body: { request: updated } };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return res.status(result.status).json(result.body);
  } catch (error) { if (error.code === 'P2034') return res.status(409).json({ error: 'Outra alteração ocorreu simultaneamente. Atualize e tente novamente.' }); return next(error); }
});

router.patch('/admin/members/:id/community', ...staffOnly, async (req, res, next) => {
  const communityId = normalizeText(req.body.communityId) || null;
  const reason = normalizeText(req.body.reason);
  if (communityId && !validId(communityId)) return res.status(400).json({ error: 'Comunidade inválida.' });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const member = await tx.member.findUnique({ where: { id: req.params.id }, select: { id: true, communityId: true } });
      if (!member) return { status: 404, body: { error: 'Fiel não encontrado.' } };
      if (communityId) {
        const target = await tx.community.findFirst({ where: { id: communityId, status: 'ACTIVE', published: true }, select: { id: true } });
        if (!target) return { status: 400, body: { error: 'A comunidade precisa estar ativa e publicada.' } };
      }
      if (member.communityId === communityId) return { status: 200, body: { message: 'Nenhuma alteração necessária.' } };
      await tx.member.update({ where: { id: member.id }, data: { communityId } });
      await tx.communityMembershipHistory.create({ data: { memberId: member.id, fromCommunityId: member.communityId, toCommunityId: communityId, changedById: req.user.id, reason: reason || 'Alteração administrativa.' } });
      await writeAudit(req, 'COMMUNITY_MEMBERSHIP_UPDATED', 'Member', member.id, { fromCommunityId: member.communityId, toCommunityId: communityId }, tx);
      return { status: 200, body: { message: 'Comunidade do fiel atualizada.' } };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return res.status(result.status).json(result.body);
  } catch (error) { if (error.code === 'P2034') return res.status(409).json({ error: 'Outra alteração ocorreu simultaneamente. Tente novamente.' }); return next(error); }
});

router.get('/admin/community-summary/:id', ...staffOnly, async (req, res, next) => {
  if (!validId(req.params.id)) return res.status(404).json({ error: 'Comunidade não encontrada.' });
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00-03:00`) : null;
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999-03:00`) : null;
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime())) || (from && to && from > to)) return res.status(400).json({ error: 'Período inválido.' });
  try {
    const period = from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {};
    const [community, members, donations, intents, destinationIntents, events] = await Promise.all([
      prisma.community.findUnique({ where: { id: req.params.id }, select: communitySelect }),
      prisma.member.count({ where: { communityId: req.params.id } }),
      prisma.donation.aggregate({ where: { originCommunityId: req.params.id, ...period }, _count: { _all: true }, _sum: { amount: true } }),
      prisma.massIntent.aggregate({ where: { requesterCommunityId: req.params.id, ...period }, _count: { _all: true } }),
      prisma.massIntent.aggregate({ where: { celebrationCommunityId: req.params.id, ...period }, _count: { _all: true } }),
      prisma.agendaEvent.count({ where: { communityId: req.params.id, ...(from || to ? { startsAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) } }),
    ]);
    if (!community) return res.status(404).json({ error: 'Comunidade não encontrada.' });
    return res.json({ community, members, contributions: { count: donations._count._all, total: Number(donations._sum.amount || 0) }, intentionsRequested: intents._count._all, intentionsCelebrated: destinationIntents._count._all, events });
  } catch (error) { return next(error); }
});

export default router;
