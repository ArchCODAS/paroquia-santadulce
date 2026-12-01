import crypto from 'node:crypto';
import { config } from '../config.js';
import { clientIp } from './client-ip.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 5;
const buckets = new Map();
let nextSweepAt = 0;

export function donationRateLimit(req, res, next) {
  const now = Date.now();
  if (now >= nextSweepAt) {
    for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
    nextSweepAt = now + 60_000;
  }
  if (buckets.size > 20_000) buckets.delete(buckets.keys().next().value);

  const key = crypto.createHmac('sha256', config.throttleSecret).update(`public-donation:${clientIp(req)}`).digest('hex');
  const existing = buckets.get(key);
  const bucket = existing?.resetAt > now ? existing : null;
  if (bucket && bucket.count >= MAX_REQUESTS) {
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({ error: 'Muitas tentativas de contribuição. Aguarde antes de tentar novamente.', code: 'RATE_LIMITED', retryAfter });
  }
  buckets.set(key, bucket ? { ...bucket, count: bucket.count + 1 } : { count: 1, resetAt: now + WINDOW_MS });
  return next();
}

export function resetDonationRateLimitForTests() { buckets.clear(); nextSweepAt = 0; }
