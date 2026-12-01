import { prisma } from '../db.js';
import { clientIp } from './client-ip.js';

export const writeAudit = (req, action, entityType, entityId = null, metadata = null, db = prisma) => db.auditLog.create({
  data: { action, entityType, entityId, ...(metadata !== null ? { metadata } : {}), actorId: req.user?.id || null, ipAddress: clientIp(req).slice(0, 64) || null },
});
