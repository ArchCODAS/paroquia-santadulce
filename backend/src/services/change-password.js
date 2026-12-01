import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { prisma } from '../db.js';
import { passwordRequirements, validPassword } from '../utils.js';
import { writeAudit } from './audit.js';

export async function changePassword(req, res) {
  const { senhaAtual, novaSenha } = req.body;
  if (typeof senhaAtual !== 'string' || !validPassword(novaSenha)) {
    return res.status(400).json({ error: `Informe a senha atual e uma nova senha válida. ${passwordRequirements}` });
  }
  const { id, role, sessionVersion } = req.user;
  const user = await prisma.user.findUnique({ where: { id }, select: { senha: true } });
  if (!user || !(await bcrypt.compare(senhaAtual, user.senha))) return res.status(400).json({ error: 'Senha atual inválida.' });
  const senha = await bcrypt.hash(novaSenha, 12);
  const changed = await prisma.$transaction(async (tx) => {
    const update = await tx.user.updateMany({ where: { id, sessionVersion, senha: user.senha }, data: {
      senha, sessionVersion: { increment: 1 }, passwordResetHash: null, passwordResetExpiresAt: null,
    } });
    if (update.count) await writeAudit(req, role === Role.MEMBER ? 'MEMBER_PASSWORD_CHANGED' : 'STAFF_PASSWORD_CHANGED', 'User', id, null, tx);
    return Boolean(update.count);
  });
  if (!changed) return res.status(409).json({ error: 'A conta acabou de ser alterada. Entre novamente.' });
  return res.json({ message: 'Senha alterada. Entre novamente.' });
}
