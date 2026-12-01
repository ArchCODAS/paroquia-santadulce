import crypto from 'crypto';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { clientIp } from './client-ip.js';

const WINDOW_MS = 15 * 60 * 1000;
const BASE_LOCK_MS = 5 * 60 * 1000;
const MAX_LOCK_MS = 24 * 60 * 60 * 1000;
const keyFor = (scope, value) => crypto.createHmac('sha256', config.throttleSecret).update(`${scope}:${value}`).digest('hex');
const identifiers = (req, email) => [
  { key: keyFor('ip', clientIp(req)), threshold: 25 },
  { key: keyFor('account', email), threshold: 5 },
];

export async function assertAllowed(req, email) {
  const rows = await prisma.authThrottle.findMany({ where: { key: { in: identifiers(req, email).map(({ key }) => key) } } });
  const lockUntil = Math.max(0, ...rows.map((row) => row.lockUntil?.getTime() ?? 0));
  const retryAfter = Math.ceil((lockUntil - Date.now()) / 1000);
  if (retryAfter <= 0) return true;
  const error = new Error('Muitas tentativas. Aguarde antes de tentar novamente.'); error.status = 429; error.retryAfter = retryAfter; throw error;
}

export async function registerFailure(req, email) {
  const now = new Date();
  const cutoff = new Date(now.getTime() - WINDOW_MS);
  // MySQL applies these assignments in order, so lockUntil uses the updated count.
  await prisma.$transaction(identifiers(req, email).map(({ key, threshold }) => prisma.$executeRaw`
    INSERT INTO AuthThrottle (\`key\`, lastAttemptAt, failures, lockUntil)
    VALUES (${key}, ${now}, 1, NULL)
    ON DUPLICATE KEY UPDATE
      failures = CASE
        WHEN lockUntil > ${now} THEN failures
        WHEN lastAttemptAt >= ${cutoff} THEN failures + 1
        ELSE 1
      END,
      lockUntil = CASE
        WHEN lockUntil > ${now} THEN lockUntil
        WHEN failures >= ${threshold} THEN TIMESTAMPADD(MICROSECOND,
          1000 * LEAST(${BASE_LOCK_MS} * POW(2, LEAST(failures - ${threshold}, 16)), ${MAX_LOCK_MS}), ${now})
        ELSE NULL
      END,
      lastAttemptAt = ${now}
  `));
}

export async function clearFailures(email) { await prisma.authThrottle.deleteMany({ where: { key: keyFor('account', email) } }); }
