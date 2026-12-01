import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { config } from '../config.js';
import { prisma } from '../db.js';

export const createToken = (user) => jwt.sign({ id: user.id, role: user.role, version: user.sessionVersion }, config.jwtSecret, { algorithm: 'HS256', expiresIn: '15m', issuer: 'paroquia-santa-dulce', audience: 'paroquia-web' });
const readToken = (req) => {
  const header = String(req.headers.authorization || '');
  const match = /^Bearer ([^\s]+)$/.exec(header);
  return match?.[1] || null;
};
const loadSessionUser = async (token) => {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], issuer: 'paroquia-santa-dulce', audience: 'paroquia-web' });
  if (typeof payload.id !== 'string' || !Number.isInteger(payload.version)) return null;
  const user = await prisma.user.findUnique({ where: { id: payload.id }, select: { id: true, role: true, sessionVersion: true, emailVerifiedAt: true, phoneVerifiedAt: true } });
  if (!user || user.sessionVersion !== payload.version || (!user.emailVerifiedAt && !user.phoneVerifiedAt)) return null;
  return user;
};
export const authenticateToken = async (req, res, next) => {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: 'Token de acesso não fornecido.', code: 'AUTH_REQUIRED' });
  let user;
  try { user = await loadSessionUser(token); } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError' || error.name === 'NotBeforeError') return res.status(401).json({ error: 'Sessão inválida ou expirada.', code: 'SESSION_EXPIRED' });
    return next(error);
  }
  if (!user) return res.status(401).json({ error: 'Sessão encerrada. Entre novamente.', code: 'SESSION_REVOKED' });
  req.user = user; return next();
};
export const authenticateOptional = async (req, res, next) => {
  if (!req.headers.authorization) return next();
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: 'Token de acesso inválido.', code: 'SESSION_EXPIRED' });
  let user;
  try { user = await loadSessionUser(token); } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError' || error.name === 'NotBeforeError') return res.status(401).json({ error: 'Sessão inválida ou expirada.', code: 'SESSION_EXPIRED' });
    return next(error);
  }
  if (!user) return res.status(401).json({ error: 'Sessão encerrada. Entre novamente.', code: 'SESSION_REVOKED' });
  req.user = user; return next();
};
export const requireRole = (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Acesso não autorizado.', code: 'FORBIDDEN' });
export const staffOnly = [authenticateToken, requireRole(Role.ADMIN, Role.SECRETARY)];
export const adminOnly = [authenticateToken, requireRole(Role.ADMIN)];
export { Role };
