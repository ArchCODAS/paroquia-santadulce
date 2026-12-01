import { isIP } from 'node:net';
import { config } from '../config.js';

const normalizeIp = (value) => {
  const ip = String(value || '').trim().replace(/^\[|\]$/g, '');
  const normalized = ip.toLowerCase().startsWith('::ffff:') ? ip.slice(7) : ip;
  return isIP(normalized) ? normalized.toLowerCase() : null;
};

const trustedProxies = new Set(config.trustedProxyIps.map(normalizeIp).filter(Boolean));

export function clientIp(req) {
  const remote = normalizeIp(req.socket?.remoteAddress);
  if (!remote) return 'unknown';
  if (!trustedProxies.has(remote)) return remote;

  const forwarded = String(req.headers['x-forwarded-for'] || '')
    .split(',')
    .map(normalizeIp)
    .filter(Boolean);
  const chain = [...forwarded, remote];
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const candidate = chain[index];
    if (!trustedProxies.has(candidate)) return candidate;
  }
  return remote;
}

export { normalizeIp };
