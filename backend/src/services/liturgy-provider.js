const providerUrl = 'https://liturgia.up.railway.app/v2/';
const maxBytes = 512 * 1024;
const defaultTimeoutMs = 2800;

export const sourceInfo = { name: 'Liturgia Diária · Dancrf', url: 'https://github.com/Dancrf/liturgia-diaria' };

export class LiturgyProviderError extends Error {
  constructor(code, retryable = false, retryAfterMs = 0) {
    super(code);
    this.code = code;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}

const rejected = () => new LiturgyProviderError('INVALID_RESPONSE');

async function readJson(response) {
  if (!response.body || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')
    || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw rejected();
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let decoded = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw rejected();
      decoded += decoder.decode(value, { stream: true });
    }
    decoded += decoder.decode();
    return JSON.parse(decoded);
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError) throw rejected();
    throw error;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function loadDancrfDate(date, { fetchImpl = fetch, timeoutMs = defaultTimeoutMs, now = Date.now } = {}) {
  const [ano, mes, dia] = date.split('-');
  const url = new URL(providerUrl);
  url.search = new URLSearchParams({ dia, mes, ano }).toString();
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal });
    if (response.ok) return await readJson(response);
    await response.body?.cancel();
    if (response.status === 404) throw new LiturgyProviderError('NOT_FOUND');
    if (response.status === 429) {
      const delay = response.headers.get('retry-after');
      const duration = /^\d+$/.test(delay || '') ? Number(delay) * 1000 : Date.parse(delay) - now();
      const boundedDelay = Number.isFinite(duration) ? Math.min(86_400_000, Math.max(0, duration)) : 0;
      throw new LiturgyProviderError('THROTTLED', false, boundedDelay);
    }
    throw new LiturgyProviderError('UPSTREAM_HTTP', response.status >= 500);
  } catch (error) {
    if (error instanceof LiturgyProviderError) throw error;
    throw new LiturgyProviderError(signal.aborted ? 'TIMEOUT' : 'NETWORK', true);
  }
}
