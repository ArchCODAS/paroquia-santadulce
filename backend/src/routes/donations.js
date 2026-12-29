import { Router } from 'express';
import { DonationStatus, Role } from '@prisma/client';
import { prisma } from '../db.js';
import { authenticateOptional } from '../middleware/auth.js';
import { normalizeEmail, normalizeText, validEmail, validName, validPhone } from '../utils.js';
import { donationRateLimit } from '../services/donation-rate-limit.js';
import { idempotencyRequestMatches, isDonationKind, parseDonationAmount } from '../services/donation-rules.js';
import { validId } from '../services/communities.js';

const router = Router();
const responseFor = (donation, status = 201) => ({
  status,
  body: {
    message: 'Contribuição registrada como pendente. Efetue o pagamento usando a chave Pix informada; o registro não confirma o pagamento.',
    pixCode: donation.pixCode ?? process.env.PIX_KEY,
    donationId: donation.id,
    donation: { id: donation.id, reference: donation.reference, amount: Number(donation.amount), kind: donation.kind, status: donation.status, createdAt: donation.createdAt },
  },
});

router.post('/donations/pix', donationRateLimit, authenticateOptional, async (req, res, next) => {
  const input = {
    nome: normalizeText(req.body.nome),
    email: normalizeEmail(req.body.email),
    telefone: normalizeText(req.body.telefone),
    amount: parseDonationAmount(req.body.amount),
    kind: req.body.kind,
    communityId: normalizeText(req.body.communityId),
    destinationCommunityId: normalizeText(req.body.destinationCommunityId),
  };
  const idempotencyKey = normalizeText(req.get('Idempotency-Key'));
  let memberId = null;
  let originCommunityId = input.communityId || null;
  let destinationCommunityId = input.destinationCommunityId || null;

  try {
    if (!isDonationKind(input.kind)) return res.status(400).json({ error: 'Informe o tipo de contribuição: TITHE ou DONATION.' });
    if (input.amount === null) {
      return res.status(400).json({ error: 'Informe um valor entre R$ 5,00 e R$ 999.999,99 com até duas casas decimais.' });
    }
    if (!/^[\w:-]{8,128}$/.test(idempotencyKey)) return res.status(400).json({ error: 'Chave de idempotência inválida ou ausente.' });
    const pixKey = normalizeText(process.env.PIX_KEY);
    if (!pixKey || pixKey.length > 191) return res.status(503).json({ error: 'A chave Pix ainda não foi configurada pela secretaria.' });

    let donorName = input.nome;
    let donorEmail = input.email;
    let donorPhone = input.telefone;
    if (req.user?.role === Role.MEMBER) {
      const member = await prisma.member.findUnique({ where: { userId: req.user.id }, select: { id: true, communityId: true } });
      if (!member) return res.status(409).json({ error: 'Não foi possível localizar o cadastro vinculado à sua conta. Entre em contato com a secretaria.' });
      memberId = member.id;
      originCommunityId = member.communityId || null;
      donorName = null; donorEmail = null; donorPhone = null;
    } else {
      const hasEmail = input.email.length > 0;
      const hasPhone = input.telefone.length > 0;
      if (!validName(input.nome) || (!hasEmail && !hasPhone) || (hasEmail && !validEmail(input.email)) || (hasPhone && !validPhone(input.telefone))) {
        return res.status(400).json({ error: 'Informe seu nome e um e-mail ou telefone válido para contato.' });
      }
    }
    if ((originCommunityId && !validId(originCommunityId)) || (destinationCommunityId && !validId(destinationCommunityId))) return res.status(400).json({ error: 'Comunidade inválida.' });
    const communityIds = [originCommunityId, destinationCommunityId].filter(Boolean);
    if (communityIds.length) {
      const active = await prisma.community.findMany({ where: { id: { in: communityIds }, status: 'ACTIVE', published: true }, select: { id: true } });
      if (active.length !== new Set(communityIds).size) return res.status(400).json({ error: 'A comunidade selecionada não está disponível.' });
    }

    const existing = await prisma.donation.findUnique({ where: { idempotencyKey } });
    if (existing) {
      if (!idempotencyRequestMatches(existing, input, memberId)) return res.status(409).json({ error: 'A chave de idempotência já foi utilizada em outra solicitação.' });
      const result = responseFor(existing, 200);
      return res.status(result.status).json(result.body);
    }

    const donation = await prisma.donation.create({ data: {
      amount: input.amount,
      kind: input.kind,
      status: DonationStatus.PENDING,
      pixCode: pixKey,
      idempotencyKey,
      memberId,
      donorName,
      donorEmail,
      donorPhone,
      originCommunityId,
      destinationCommunityId,
    } });
    const result = responseFor(donation);
    return res.status(result.status).json(result.body);
  } catch (error) {
    if (error.code === 'P2003' && memberId) return res.status(409).json({ error: 'O cadastro vinculado à sua conta foi alterado. Entre novamente e tente repetir a contribuição.' });
    if (error.code === 'P2002') {
      let existing;
      try { existing = await prisma.donation.findUnique({ where: { idempotencyKey } }); }
      catch (lookupError) { return next(lookupError); }
      if (existing && idempotencyRequestMatches(existing, input, memberId)) {
        const result = responseFor(existing, 200);
        return res.status(result.status).json(result.body);
      }
      if (existing) return res.status(409).json({ error: 'A chave de idempotência já foi utilizada em outra solicitação.' });
    }
    return next(error);
  }
});

export default router;
