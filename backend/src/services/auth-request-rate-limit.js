import crypto from 'node:crypto';
import { config } from '../config.js';
import { clientIp } from './client-ip.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_IP = 30;
const buckets = new Map();
let nextSweepAt = 0;

const digest = (scope, value) => crypto.createHmac('sha256', config.throttleSecret)
  .update(`auth-request:${scope}:${value}`)
  .digest('hex');

export function authRequestRateLimit(scope, perAccount = 5) {
  return (req, res, next) => {
    const now = Date.now();
    if (now >= nextSweepAt) {
      for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
      nextSweepAt = now + 60_000;
    }
    if (buckets.size > 20_000) buckets.delete(buckets.keys().next().value);

    const ipKey = digest(`${scope}:ip`, clientIp(req));
    const email = String(req.body?.email || '').trim().toLowerCase();
    const keys = [
      { key: ipKey, max: MAX_PER_IP },
      ...(email ? [{ key: digest(`${scope}:account`, email), max: perAccount }] : []),
    ];
    const records = keys.map(({ key, max }) => {
      const bucket = buckets.get(key);
      return { key, max, bucket: bucket?.resetAt > now ? bucket : null };
    });
    const limited = records.find(({ max, bucket }) => bucket && bucket.count >= max);

    if (limited) {
      const retryAfter = Math.max(1, Math.ceil((limited.bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Muitas solicitações. Aguarde antes de tentar novamente.', code: 'RATE_LIMITED', retryAfter });
    }

    for (const { key, bucket } of records) {
      buckets.set(key, bucket
        ? { ...bucket, count: bucket.count + 1 }
        : { count: 1, resetAt: now + WINDOW_MS });
    }
    return next();
  };
}

export function resetAuthRequestRateLimitForTests() {
  buckets.clear();
  nextSweepAt = 0;
}
