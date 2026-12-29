import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { Role, VerificationChannel } from '@prisma/client';
import { prisma } from '../db.js';
import { normalizeEmail, normalizeText, passwordRequirements, publicUser, validEmail, validName, validPassword, validPhone } from '../utils.js';
import { createToken, authenticateToken } from '../middleware/auth.js';
import { assertAllowed, clearFailures, registerFailure } from '../services/throttle.js';
import { ensureMailer, sendPasswordResetCode, sendVerificationCode } from '../services/mailer.js';
import { ensureSms, sendPasswordResetSms, sendVerificationSms } from '../services/sms.js';
import { authRequestRateLimit } from '../services/auth-request-rate-limit.js';
import { smsConfigured, smtpConfigured } from '../config.js';
import { validId } from '../services/communities.js';

const router = Router();
const makeCode = () => randomInt(100000, 1000000).toString();
const expiry = () => new Date(Date.now() + 15 * 60 * 1000);
const genericSent = { message: 'Se houver uma conta correspondente, enviaremos as instruções para o contato cadastrado.' };
const invalidCode = { error: 'Código inválido ou expirado.' };
const duplicateAccount = { error: 'Este e-mail já está cadastrado.' };
const unverified = { emailVerifiedAt: null, phoneVerifiedAt: null };
const confirmed = (user) => Boolean(user?.emailVerifiedAt || user?.phoneVerifiedAt);
const validCode = (code) => /^\d{6}$/.test(code);
const channelFrom = (value) => Object.values(VerificationChannel).includes(value) ? value : null;
const deliveryReady = (channel) => channel === VerificationChannel.SMS ? ensureSms() : ensureMailer();
const sendAccountCode = async (user, phone, code) => user.verificationChannel === VerificationChannel.SMS ? sendVerificationSms(phone, code) : sendVerificationCode(user.email, code);
const dummyPasswordHash = '$2b$12$P9eGWsXljw56YGp77WMWUuxPOlhQYKQlmiuTExdC1uEdL83pqk.2G';
const memberHistory = { select: { id: true, telefone: true, communityId: true, createdAt: true, _count: { select: { donations: true } } } };
const historicalProfile = (user) => user?.member && (user.member.createdAt < user.createdAt || user.member._count.donations > 0);

router.post('/login', authRequestRateLimit('login', 10), async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const { senha } = req.body;

  if (!validEmail(email) || typeof senha !== 'string' || !senha.length || senha.length > 1000) {
    return res.status(400).json({ error: 'Informe e-mail e senha válidos.' });
  }

  await assertAllowed(req, email);

  const user = await prisma.user.findUnique({
    where: { email }
  });

  const passwordMatches = await bcrypt.compare(
    senha,
    user?.senha ?? dummyPasswordHash
  );

  // Diagnóstico temporário: não exibe senha nem hash.
  console.log('[LOGIN DEBUG]', {
    email,
    usuarioEncontrado: Boolean(user),
    senhaCorreta: Boolean(user && passwordMatches),
    role: user?.role,
    emailVerificado: Boolean(user?.emailVerifiedAt),
    telefoneVerificado: Boolean(user?.phoneVerifiedAt)
  });

  if (!user || !passwordMatches) {
    await registerFailure(req, email);
    return res.status(401).json({
      error: 'E-mail ou senha inválidos.'
    });
  }

  if (!confirmed(user)) {
    return res.status(403).json({
      error: 'Confirme seu cadastro antes de acessar.',
      code: 'ACCOUNT_UNVERIFIED'
    });
  }

  await clearFailures(email);

  return res.json({
    token: createToken(user),
    user: publicUser(user)
  });
});

router.post('/register', authRequestRateLimit('register'), async (req, res, next) => {
  const nome = normalizeText(req.body.nome);
  const email = normalizeEmail(req.body.email);
  const telefone = normalizeText(req.body.telefone);
  const communityId = normalizeText(req.body.communityId) || null;
  const { senha } = req.body;
  const verificationChannel = channelFrom(req.body.verificationChannel);
  if (!validName(nome) || !validEmail(email) || !validPhone(telefone) || !validPassword(senha) || !verificationChannel || (communityId && !validId(communityId))) {
    return res.status(400).json({ error: `Informe nome, e-mail, telefone e canal de confirmação válidos. ${passwordRequirements}` });
  }
  try {
    deliveryReady(verificationChannel);
    const code = makeCode();
    const [password, codeHash] = await Promise.all([bcrypt.hash(senha, 12), bcrypt.hash(code, 10)]);
    const registration = await prisma.$transaction(async (tx) => {
      if (communityId) {
        const community = await tx.community.findFirst({ where: { id: communityId, status: 'ACTIVE', published: true }, select: { id: true } });
        if (!community) return { invalidCommunity: true };
      }
      const existing = await tx.user.findUnique({ where: { email }, include: { member: memberHistory } });
      if (existing && (existing.role !== Role.MEMBER || confirmed(existing))) return { duplicate: true };

      const legacy = !existing?.member && await tx.member.findFirst({ where: { email, userId: null }, select: { id: true } });
      if ((legacy || historicalProfile(existing)) && verificationChannel !== VerificationChannel.EMAIL) {
        return { verifyEmail: true };
      }
      const data = { nome, senha: password, verificationChannel, verificationCodeHash: codeHash, verificationExpiresAt: expiry() };
      if (existing) {
        const changed = await tx.user.updateMany({
          where: { id: existing.id, role: Role.MEMBER, ...unverified, verificationCodeHash: existing.verificationCodeHash },
          data: { ...data, passwordResetHash: null, passwordResetExpiresAt: null },
        });
        if (!changed.count) return { duplicate: true };
      }
      const user = existing || await tx.user.create({ data: { ...data, email, role: Role.MEMBER } });
      if (existing?.member) {
        // Unverified registration data must not overwrite the contact information on a historical record.
        if (!historicalProfile(existing)) await tx.member.update({ where: { id: existing.member.id }, data: { nome, telefone, ...(communityId ? { communityId } : {}) } });
      } else if (!legacy) {
        await tx.member.create({ data: { nome, email, telefone, userId: user.id, communityId } });
      } else if (communityId) {
        await tx.member.update({ where: { id: legacy.id }, data: { communityId } });
      }
      return { user: { email, verificationChannel } };
    });

    if (registration.invalidCommunity) return res.status(400).json({ error: 'Selecione uma comunidade ativa ou informe que ainda não pertence a uma comunidade.' });
    if (registration.duplicate) return res.status(409).json(duplicateAccount);
    if (registration.verifyEmail) return res.status(409).json({ error: 'Confirme o cadastro por e-mail para vincular o registro existente.' });
    await sendAccountCode(registration.user, telefone, code);
    return res.status(202).json({ message: `Cadastro pendente. Enviamos um código por ${verificationChannel === VerificationChannel.SMS ? 'telefone' : 'e-mail'}.`, verificationChannel });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json(duplicateAccount);
    return next(error);
  }
});

router.post('/verify-account', authRequestRateLimit('verify-account', 10), async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const code = normalizeText(req.body.code);
  if (!validEmail(email) || !validCode(code)) return res.status(400).json({ error: 'Informe e-mail e código de seis dígitos.' });
  await assertAllowed(req, email);
  const user = await prisma.user.findUnique({ where: { email }, include: { member: memberHistory } });
  if (user?.verificationChannel === VerificationChannel.SMS && historicalProfile(user) && !confirmed(user)) {
    return res.status(409).json({ error: 'Confirme o cadastro por e-mail para vincular o registro existente.' });
  }
  const valid = user?.role === Role.MEMBER && !confirmed(user) && user.verificationCodeHash && user.verificationExpiresAt > new Date()
    && await bcrypt.compare(code, user.verificationCodeHash);
  if (!valid) {
    await registerFailure(req, email);
    return res.status(400).json(invalidCode);
  }
  const verified = await prisma.$transaction(async (tx) => {
    const byEmail = user.verificationChannel !== VerificationChannel.SMS;
    const now = new Date();
    const update = await tx.user.updateMany({
      where: { id: user.id, ...unverified, verificationCodeHash: user.verificationCodeHash, verificationExpiresAt: { gt: now } },
      data: { ...(byEmail ? { emailVerifiedAt: now } : { phoneVerifiedAt: now }), verificationCodeHash: null, verificationExpiresAt: null, verificationAttempts: { increment: 1 } },
    });
    if (!update.count) return null;
    if (byEmail) {
      const linked = await tx.member.findUnique({ where: { userId: user.id }, select: { id: true } });
      if (!linked) await tx.member.updateMany({ where: { email, userId: null }, data: { userId: user.id } });
    }
    return tx.user.findUnique({ where: { id: user.id } });
  });
  if (!verified) return res.status(400).json(invalidCode);
  await clearFailures(email);
  return res.json({ token: createToken(verified), user: publicUser(verified) });
});

router.post('/resend-verification', authRequestRateLimit('resend-verification'), async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!validEmail(email)) return res.status(400).json({ error: 'Informe um e-mail válido.' });
  await assertAllowed(req, email);
  const user = await prisma.user.findUnique({ where: { email }, include: { member: memberHistory } });
  if (user?.role !== Role.MEMBER || confirmed(user)) return res.json(genericSent);
  const verificationChannel = user.verificationChannel || VerificationChannel.EMAIL;
  if (verificationChannel === VerificationChannel.SMS && (!user.member?.telefone || historicalProfile(user))) return res.json(genericSent);
  deliveryReady(verificationChannel);
  const code = makeCode();
  const changed = await prisma.user.updateMany({
    where: { id: user.id, ...unverified, verificationCodeHash: user.verificationCodeHash },
    data: { verificationCodeHash: await bcrypt.hash(code, 10), verificationExpiresAt: expiry() },
  });
  if (changed.count) await sendAccountCode({ email, verificationChannel }, user.member?.telefone, code);
  return res.json(genericSent);
});

router.post('/request-password-reset', authRequestRateLimit('password-reset'), async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!validEmail(email)) return res.status(400).json({ error: 'Informe um e-mail válido.' });
  await assertAllowed(req, email);
  if (!smtpConfigured && !smsConfigured) return res.status(503).json({ error: 'O serviço de recuperação de senha ainda não foi configurado.' });
  const user = await prisma.user.findUnique({ where: { email }, include: { member: { select: { telefone: true } } } });
  const useEmail = Boolean(user?.emailVerifiedAt && smtpConfigured);
  const useSms = Boolean(user?.phoneVerifiedAt && user.member?.telefone && smsConfigured);
  if (!useEmail && !useSms) return res.json(genericSent);
  const code = makeCode();
  const changed = await prisma.user.updateMany({
    where: { id: user.id, sessionVersion: user.sessionVersion, passwordResetHash: user.passwordResetHash },
    data: { passwordResetHash: await bcrypt.hash(code, 10), passwordResetExpiresAt: expiry() },
  });
  if (changed.count) {
    try {
      if (useEmail) await sendPasswordResetCode(email, code);
      else await sendPasswordResetSms(user.member.telefone, code);
    } catch (error) {
      if (error.status !== 503) throw error;
      console.warn('Falha na entrega da recuperação de senha.');
    }
  }
  return res.json(genericSent);
});

router.post('/reset-password', authRequestRateLimit('reset-password', 10), async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const code = normalizeText(req.body.code);
  const { senha } = req.body;
  if (!validEmail(email) || !validCode(code) || !validPassword(senha)) return res.status(400).json({ error: `Informe e-mail, código e uma senha válida. ${passwordRequirements}` });
  await assertAllowed(req, email);
  const user = await prisma.user.findUnique({ where: { email } });
  const valid = confirmed(user) && user.passwordResetHash && user.passwordResetExpiresAt > new Date() && await bcrypt.compare(code, user.passwordResetHash);
  if (!valid) {
    await registerFailure(req, email);
    return res.status(400).json(invalidCode);
  }
  const password = await bcrypt.hash(senha, 12);
  const changed = await prisma.user.updateMany({
    where: { id: user.id, sessionVersion: user.sessionVersion, passwordResetHash: user.passwordResetHash, passwordResetExpiresAt: { gt: new Date() } },
    data: { senha: password, passwordResetHash: null, passwordResetExpiresAt: null, sessionVersion: { increment: 1 } },
  });
  if (!changed.count) return res.status(400).json(invalidCode);
  await clearFailures(email);
  return res.json({ message: 'Senha atualizada. Entre novamente.' });
});

router.post('/logout', authenticateToken, async (req, res) => {
  await prisma.user.updateMany({ where: { id: req.user.id, sessionVersion: req.user.sessionVersion }, data: { sessionVersion: { increment: 1 } } });
  return res.status(204).end();
});

export default router;
