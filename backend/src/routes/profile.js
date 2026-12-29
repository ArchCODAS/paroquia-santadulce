import { Router } from 'express';
import { DonationKind, DonationStatus, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { prisma } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { normalizeEmail, normalizeText, publicProfile, serializeDonation, validEmail, validName, validPhone } from '../utils.js';
import { parishMonthBounds } from '../parish-time.js';
import { writeAudit } from '../services/audit.js';
import { changePassword } from '../services/change-password.js';

const router = Router();
const memberOnly = [authenticateToken, requireRole(Role.MEMBER)];
const sessionRevoked = { error: 'Sessão encerrada. Entre novamente.', code: 'SESSION_REVOKED' };
const profileFields = { id: true, nome: true, email: true, role: true, receberComunicados: true, createdAt: true, emailVerifiedAt: true, phoneVerifiedAt: true };
const memberProfile = { select: { telefone: true, community: { select: { id: true, name: true, slug: true, type: true } } } };
const donationFields = { id: true, reference: true, amount: true, status: true, kind: true, createdAt: true, confirmedAt: true };
const donationOrder = [{ createdAt: 'desc' }, { id: 'desc' }];

router.get('/me', authenticateToken, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { ...profileFields, member: memberProfile } });
  if (!user) return res.status(401).json(sessionRevoked);
  return res.json(publicProfile(user, user.member));
});

router.get('/me/export', authenticateToken, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: {
    ...profileFields, verificationChannel: true,
    member: { select: {
      id: true, nome: true, email: true, telefone: true, cpf: true, cep: true, logradouro: true, numero: true, complemento: true, bairro: true, cidade: true, estado: true, createdAt: true, community: { select: { id: true, name: true, slug: true, type: true } },
      donations: { orderBy: donationOrder, select: { ...donationFields, paymentMethod: true, donorName: true, donorEmail: true, donorPhone: true, cancelReason: true } },
    } },
    auditLogs: {
      where: { entityType: 'User', entityId: req.user.id },
      orderBy: { createdAt: 'desc' }, select: { action: true, entityType: true, entityId: true, ipAddress: true, createdAt: true },
    },
  } });
  if (!user) return res.status(401).json(sessionRevoked);
  const { member, auditLogs, ...account } = user;
  const { donations = [], ...profile } = member || {};
  return res.json({ exportedAt: new Date().toISOString(), account, profile: member ? profile : null, donations: donations.map(serializeDonation), auditTrail: auditLogs });
});

router.post('/me/change-password', authenticateToken, changePassword);

router.delete('/me', ...memberOnly, async (req, res, next) => {
  if (typeof req.body.senha !== 'string') return res.status(400).json({ error: 'Informe sua senha para confirmar a exclusão.' });
  const { id, sessionVersion } = req.user;
  try {
    const user = await prisma.user.findUnique({ where: { id }, select: { senha: true, member: { select: { id: true } } } });
    if (!user || !(await bcrypt.compare(req.body.senha, user.senha))) return res.status(403).json({ error: 'Senha inválida.' });
    await prisma.$transaction(async (tx) => {
      await writeAudit(req, 'MEMBER_DELETED', 'User', id, null, tx);
      await tx.user.delete({ where: { id, sessionVersion, senha: user.senha, role: Role.MEMBER } });
      if (!user.member) return;
      const memberId = user.member.id;
      const retained = await tx.donation.findFirst({ where: { memberId }, select: { id: true } });
      if (retained) {
        await tx.donation.updateMany({ where: { memberId }, data: { donorName: null, donorEmail: null, donorPhone: null } });
        await tx.member.update({ where: { id: memberId }, data: {
          nome: 'Titular anonimizado', email: `anon-${randomUUID()}@dados.invalid`, telefone: 'REMOVIDO',
          cpf: null, cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, estado: null,
        } });
      } else await tx.member.delete({ where: { id: memberId } });
    });
    return res.status(204).end();
  } catch (error) {
    if (error.code === 'P2025') return res.status(401).json(sessionRevoked);
    return next(error);
  }
});

router.patch('/me', authenticateToken, async (req, res, next) => {
  const nome = normalizeText(req.body.nome);
  const email = normalizeEmail(req.body.email);
  const telefone = normalizeText(req.body.telefone);
  const { receberComunicados } = req.body;
  const { id, role, sessionVersion, phoneVerifiedAt } = req.user;
  try {
    if (!validName(nome) || !validEmail(email)) return res.status(400).json({ error: 'Informe nome e e-mail válidos.' });
    if (role === Role.MEMBER && !validPhone(telefone)) return res.status(400).json({ error: 'Informe um telefone válido.' });
    if (receberComunicados !== undefined && typeof receberComunicados !== 'boolean') return res.status(400).json({ error: 'Preferência de comunicação inválida.' });
    const current = await prisma.user.findUnique({ where: { id }, select: { email: true, member: { select: { telefone: true, community: { select: { id: true, name: true, slug: true, type: true } } } } } });
    if (!current) return res.status(401).json(sessionRevoked);
    if (normalizeEmail(current.email) !== email) return res.status(400).json({ error: 'Para alterar o e-mail, entre em contato com a secretaria.' });
    if (phoneVerifiedAt && current.member?.telefone?.replace(/\D/g, '') !== telefone.replace(/\D/g, '')) {
      return res.status(400).json({ error: 'Para alterar o telefone confirmado, entre em contato com a secretaria.' });
    }
    const updatedProfile = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({ where: { id, sessionVersion }, data: { nome, receberComunicados }, select: profileFields });
      const member = role === Role.MEMBER ? await tx.member.upsert({
        where: { userId: updated.id }, update: { nome, telefone }, create: { nome, email, telefone, userId: updated.id }, select: { telefone: true, community: { select: { id: true, name: true, slug: true, type: true } } },
      }) : null;
      await writeAudit(req, role === Role.MEMBER ? 'MEMBER_PROFILE_UPDATED' : 'STAFF_PROFILE_UPDATED', 'User', id, null, tx);
      return publicProfile(updated, member);
    });
    return res.json(updatedProfile);
  } catch (error) {
    if (error.code === 'P2025') return res.status(401).json(sessionRevoked);
    return next(error);
  }
});

router.get('/member/donations', ...memberOnly, async (req, res) => {
  const donations = await prisma.donation.findMany({ where: { member: { userId: req.user.id } }, orderBy: donationOrder, select: donationFields });
  return res.json(donations.map(serializeDonation));
});

router.get('/member/tithe-status', ...memberOnly, async (req, res) => {
  const payment = await prisma.donation.findFirst({
    where: { member: { userId: req.user.id }, kind: DonationKind.TITHE, status: DonationStatus.APPROVED, confirmedAt: parishMonthBounds() },
    orderBy: [{ confirmedAt: 'desc' }, { id: 'desc' }], select: { id: true, amount: true, createdAt: true, confirmedAt: true },
  });
  return res.json({ currentMonthPaid: Boolean(payment), payment: payment ? serializeDonation(payment) : null });
});

export default router;
