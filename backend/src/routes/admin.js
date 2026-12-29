import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { DonationKind, DonationStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../db.js';
import { adminOnly, staffOnly } from '../middleware/auth.js';
import { normalizeEmail, normalizeText, passwordRequirements, publicUser, serializeDonation, validEmail, validName, validPassword } from '../utils.js';
import { writeAudit } from '../services/audit.js';
import { changePassword } from '../services/change-password.js';
import { donationTransitionError } from '../services/donation-rules.js';
import { parishDateBoundary } from '../parish-time.js';
import { validId } from '../services/communities.js';

const router = Router();
const staffRoles = [Role.ADMIN, Role.SECRETARY];
const staffUserSelect = { id: true, nome: true, email: true, role: true, createdAt: true };

router.get('/admin/dashboard', ...staffOnly, async (_req, res) => {
  const totals = await prisma.donation.groupBy({ by: ['status'], _count: { _all: true }, _sum: { amount: true } });
  const approved = totals.find(({ status }) => status === DonationStatus.APPROVED);
  const pending = totals.find(({ status }) => status === DonationStatus.PENDING);
  return res.json({
    totalReceived: Number(approved?._sum.amount ?? 0),
    approvedDonations: approved?._count._all ?? 0,
    totalDonations: totals.reduce((count, item) => count + item._count._all, 0),
    pendingDonations: pending?._count._all ?? 0,
  });
});
router.get('/admin/donations', ...staffOnly, async (req, res, next) => {
  const { page: pageRaw = '1', limit: limitRaw = '20', status, kind, from: fromRaw, to: toRaw, q = '', sort = 'createdAt', order = 'desc', memberId, communityId } = req.query;
  const page = Number(pageRaw);
  const limit = Number(limitRaw);
  const from = fromRaw ? parishDateBoundary(fromRaw) : null;
  const to = toRaw ? parishDateBoundary(toRaw, true) : null;
  try {
    if (typeof pageRaw !== 'string' || typeof limitRaw !== 'string' || !Number.isInteger(page) || page < 1 || page > 1_000_000 || !Number.isInteger(limit) || limit < 1 || limit > 100) return res.status(400).json({ error: 'Paginação inválida.' });
    if (status && !Object.values(DonationStatus).includes(status)) return res.status(400).json({ error: 'Status de contribuição inválido.' });
    if (kind && !Object.values(DonationKind).includes(kind)) return res.status(400).json({ error: 'Tipo de contribuição inválido.' });
    if ((fromRaw && !from) || (toRaw && !to)) return res.status(400).json({ error: 'Período inválido.' });
    if (from && to && from > to) return res.status(400).json({ error: 'A data inicial deve ser anterior à data final.' });
    if (!['createdAt', 'amount'].includes(sort) || !['asc', 'desc'].includes(order)) return res.status(400).json({ error: 'Ordenação inválida.' });
    if (typeof q !== 'string' || q.length > 128 || (memberId !== undefined && (typeof memberId !== 'string' || !/^[\w-]{1,191}$/.test(memberId))) || (communityId !== undefined && !validId(communityId))) return res.status(400).json({ error: 'Busca inválida.' });
    const search = q.trim();
    const searchPhone = validPhoneSearch(search) ? search.replace(/\D/g, '') : null;
    const createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
    const where = {
      ...(status ? { status } : {}), ...(kind ? { kind } : {}), ...(memberId ? { memberId } : {}), ...(communityId ? { originCommunityId: communityId } : {}), ...(from || to ? { createdAt } : {}),
      ...(search ? { OR: [
        { reference: search }, { donorName: { contains: search } }, { donorEmail: { contains: search } },
        { member: { OR: [{ nome: { contains: search } }, { email: { contains: search } }, ...(searchPhone ? [{ telefone: { contains: searchPhone } }] : [])] } },
        ...(searchPhone ? [{ donorPhone: { contains: searchPhone } }] : []),
      ] } : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.donation.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: [{ [sort]: order }, { id: order }], select: {
        id: true, reference: true, amount: true, status: true, kind: true, createdAt: true, confirmedAt: true, cancelReason: true,
        donorName: true, donorEmail: true, donorPhone: true,
        originCommunity: { select: { id: true, name: true, slug: true } }, destinationCommunity: { select: { id: true, name: true, slug: true } },
        member: { select: { nome: true, email: true, telefone: true, community: { select: { id: true, name: true, slug: true } } } },
        confirmedBy: { select: { id: true, nome: true } },
      } }),
      prisma.donation.count({ where }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return res.json({ items: items.map(({ member, donorName, donorEmail, donorPhone, ...item }) => ({ ...item, amount: Number(item.amount), contributor: member ? { ...member, community: item.originCommunity || member.community || null } : { nome: donorName || 'Contribuinte', email: donorEmail, telefone: donorPhone, community: item.originCommunity || null } })), page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (error) { return next(error); }
});
const validPhoneSearch = (input) => /^[+\d\s().-]+$/.test(input) && /\d/.test(input);

router.get('/admin/users', ...adminOnly, async (_req, res) => {
  return res.json(await prisma.user.findMany({ where: { role: { in: staffRoles } }, select: staffUserSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }));
});

router.get('/admin/members', ...staffOnly, async (req, res) => {
  const { q = '', communityId } = req.query;
  if (typeof q !== 'string' || q.length > 100 || (communityId && !validId(communityId))) return res.status(400).json({ error: 'Busca inválida.' });
  const query = q.trim();
  const digits = validPhoneSearch(query) ? query.replace(/\D/g, '') : null;
  const where = { ...(communityId ? { communityId } : {}), ...(query ? { OR: [
    { nome: { contains: query } }, { email: { contains: query } },
    ...(digits ? [{ telefone: { contains: digits } }, { telefone: { contains: query } }] : []),
  ] } : {}) };
  const members = await prisma.member.findMany({ where, take: 100, orderBy: [{ nome: 'asc' }, { id: 'asc' }], select: { id: true, nome: true, email: true, telefone: true, createdAt: true, community: { select: { id: true, name: true, slug: true, type: true } }, _count: { select: { donations: true } } } });
  return res.json(members);
});

router.get('/admin/audit-logs', ...adminOnly, async (req, res) => {
  const rawLimit = req.query.limit ?? '50';
  const take = Number(rawLimit);
  if (typeof rawLimit !== 'string' || !Number.isInteger(take) || take < 1 || take > 100) return res.status(400).json({ error: 'Limite inválido.' });
  const logs = await prisma.auditLog.findMany({ take, include: { actor: { select: { nome: true, email: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  return res.json(logs);
});

router.post('/admin/change-password', ...staffOnly, changePassword);

router.post('/admin/users', ...adminOnly, async (req, res, next) => {
  const nome = normalizeText(req.body.nome);
  const email = normalizeEmail(req.body.email);
  const { senha, role = Role.SECRETARY } = req.body;
  if (!validName(nome) || !validEmail(email) || !validPassword(senha)) return res.status(400).json({ error: `Informe nome, e-mail e uma senha válida. ${passwordRequirements}` });
  if (!staffRoles.includes(role)) return res.status(400).json({ error: 'Perfil de acesso inválido.' });
  try {
    const password = await bcrypt.hash(senha, 12);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({ data: { nome, email, senha: password, role, emailVerifiedAt: new Date() } });
      await writeAudit(req, 'STAFF_CREATED', 'User', created.id, { role }, tx);
      return created;
    });
    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
    return next(error);
  }
});

router.delete('/admin/users/:id', ...adminOnly, async (req, res, next) => {
  const id = req.params.id;
  if (req.user.id === id) return res.status(400).json({ error: 'Você não pode excluir a própria conta.' });
  try {
    const deleted = await prisma.$transaction(async (tx) => {
      const actor = await tx.user.findUnique({ where: { id: req.user.id }, select: { role: true, sessionVersion: true } });
      if (actor?.role !== Role.ADMIN || actor.sessionVersion !== req.user.sessionVersion) return false;
      const removed = await tx.user.delete({ where: { id, role: { in: staffRoles } } });
      await writeAudit(req, 'STAFF_DELETED', 'User', id, { role: removed.role }, tx);
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!deleted) return res.status(401).json({ error: 'Sessão encerrada. Entre novamente.', code: 'SESSION_REVOKED' });
    return res.json({ message: 'Usuário excluído com sucesso.' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Usuário não encontrado.' });
    if (error.code === 'P2034') return res.status(409).json({ error: 'A solicitação coincidiu com outra alteração. Tente novamente.' });
    return next(error);
  }
});

router.patch('/admin/donations/:id/status', ...staffOnly, async (req, res, next) => {
  const { status } = req.body;
  const cancelReason = normalizeText(req.body.cancelReason);
  try {
    if (status !== DonationStatus.APPROVED && status !== DonationStatus.CANCELLED) return res.status(400).json({ error: 'A contribuição só pode ser confirmada ou cancelada.' });
    if (status === DonationStatus.CANCELLED && (!cancelReason || cancelReason.length > 500)) return res.status(400).json({ error: 'Informe uma justificativa de cancelamento de até 500 caracteres.' });
    const id = req.params.id;
    const approved = status === DonationStatus.APPROVED;
    const result = await prisma.$transaction(async (tx) => {
      const changed = await tx.$executeRaw`
        UPDATE Donation SET status = ${status}, confirmedAt = ${approved ? new Date() : null},
          confirmedById = ${approved ? req.user.id : null}, cancelReason = ${approved ? null : cancelReason}
        WHERE id = ${id} AND status = ${DonationStatus.PENDING}
      `;
      const donation = await tx.donation.findUnique({ where: { id }, select: { id: true, reference: true, amount: true, status: true, kind: true, createdAt: true, confirmedAt: true, cancelReason: true, confirmedById: true } });
      if (!donation) return { problem: { statusCode: 404, message: 'Contribuição não encontrada.' } };
      if (!changed) return { problem: donationTransitionError(donation.status, status) || { statusCode: 409, message: 'A contribuição já foi processada por outra solicitação.' } };
      await writeAudit(req, approved ? 'DONATION_APPROVED' : 'DONATION_CANCELLED', 'Donation', id, {
        status, reference: donation.reference, kind: donation.kind, ...(!approved ? { cancelReason } : {}),
      }, tx);
      return { donation };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    if (result.problem) return res.status(result.problem.statusCode).json({ error: result.problem.message });
    return res.json({ donation: serializeDonation(result.donation) });
  } catch (error) {
    if (error.code === 'P2034' || (error.code === 'P2010' && String(error.meta?.code) === '1213')) {
      return res.status(409).json({ error: 'A contribuição foi processada por outra solicitação.' });
    }
    return next(error);
  }
});
export default router;
