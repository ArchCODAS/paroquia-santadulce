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
  if (!validId(toCommunityId) || reason.length > 1000) return res.status(400).json({ error: 'Informe uma comunidade válida.' });
  try {
    const result = await prisma.$transaction(async (tx) => {
      const member = await tx.member.findUnique({ where: { userId: req.user.id }, select: { id: true, communityId: true } });
      const target = await tx.community.findFirst({ where: { id: toCommunityId, status: 'ACTIVE', published: true }, select: { id: true, name: true, slug: true, type: true, status: true, published: true } });
      if (!member) return { status: 404, body: { error: 'Cadastro de fiel não encontrado.' } };
      if (!target) return { status: 400, body: { error: 'Selecione uma comunidade ativa.' } };
      if (member.communityId === toCommunityId) return { status: 200, body: { community: target } };
      await tx.member.update({ where: { id: member.id }, data: { communityId: toCommunityId } });
      await tx.communityMembershipHistory.create({ data: { memberId: member.id, fromCommunityId: member.communityId, toCommunityId, changedById: req.user.id, reason: reason || 'Comunidade selecionada pelo fiel.' } });
      await tx.communityTransferRequest.updateMany({ where: { memberId: member.id, status: CommunityTransferStatus.PENDING }, data: { status: CommunityTransferStatus.CANCELLED, decidedAt: new Date(), administrativeNote: 'Substituída pela seleção direta do fiel.' } });
      await writeAudit(req, 'COMMUNITY_MEMBERSHIP_UPDATED', 'Member', member.id, { fromCommunityId: member.communityId, toCommunityId }, tx);
      return { status: 200, body: { community: target } };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, maxWait: 10000, timeout: 30000 });
    return res.status(result.status).json(result.body);
  } catch (error) {
    if (error.code === 'P2034') return res.status(409).json({ error: 'Outra alteração ocorreu simultaneamente. Atualize e tente novamente.' });
    return next(error);
  }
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
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, maxWait: 10000, timeout: 30000 });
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
