const localMediaPath = /^\/api\/publication-media\/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}\.webp$/i;

export function apiMediaUrl(value, { preview = false } = {}) {
  if (typeof value !== 'string') return null;
  if (localMediaPath.test(value)) {
    const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
    return `${base}${value.slice(4)}`;
  }
  try {
    const url = new URL(value);
    if (preview && url.protocol === 'blob:' && url.origin === window.location.origin) return url.href;
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
