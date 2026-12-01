import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router, static as serveStatic } from 'express';
import { prisma } from '../db.js';
import { safeHttps, validSlug, visibleCommunity } from '../services/communities.js';

const name = 'Paróquia Santa Dulce dos Pobres';
const publicPaths = ['/', '/comunidades', '/agenda', '/privacidade', '/termos-de-uso', '/contribuicoes-e-reembolsos', '/cookies'];
const communityPath = (slug) => `/comunidades/${slug}`;
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const absolute = (origin, path) => new URL(path, origin).href;

export default function siteRoutes(originValue) {
  if (!safeHttps(originValue) && !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/?$/.test(originValue)) throw new Error('PUBLIC_SITE_ORIGIN precisa ser uma origem HTTPS ou localhost.');
  const origin = new URL(originValue);
  if (origin.pathname !== '/' || origin.search || origin.hash) throw new Error('PUBLIC_SITE_ORIGIN deve conter apenas a origem.');
  const router = Router();
  const dist = fileURLToPath(new URL('../../../frontend/dist/', import.meta.url));

  router.get('/sitemap.xml', async (_req, res) => {
    const entries = await prisma.community.findMany({ where: visibleCommunity, select: { slug: true }, orderBy: { slug: 'asc' } });
    const locations = [...publicPaths, ...entries.map(({ slug }) => communityPath(slug))].map((path) => `<url><loc>${escape(absolute(origin, path))}</loc></url>`).join('');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locations}</urlset>`);
  });
  router.get('/robots.txt', (_req, res) => res.type('text/plain').send(`User-agent: *\nSitemap: ${absolute(origin, '/sitemap.xml')}\n`));
  const page = async (req, res) => {
    const path = req.path.replace(/\/+$/, '') || '/';
    const slug = req.params.slug;
    const privatePage = path === '/secretaria' || path === '/fiel';
    const detail = path.startsWith('/comunidades/');
    const row = detail && validSlug(slug) ? await prisma.community.findUnique({ where: { slug, ...visibleCommunity },
      select: { name: true, summary: true, type: true, street: true, streetNumber: true, district: true, city: true, state: true,
        postalCode: true, latitude: true, longitude: true, images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } } } }) : null;
    const missing = detail ? !row : !privatePage && !publicPaths.includes(path);
    const noindex = missing || privatePage;
    const html = await readFile(join(dist, 'index.html'), 'utf8');
    const title = row?.name || (path === '/comunidades' ? 'Comunidades' : path === '/secretaria' ? 'Secretaria' : path === '/fiel' ? 'Portal do fiel' : missing ? 'Página não encontrada' : '');
    const titleText = title ? `${title} | ${name}` : name;
    const url = absolute(origin, path);
    const description = row?.summary || (row ? `Conheça ${row.name} da ${name}.` : `Informações, comunidades e programação da ${name}.`);
    const image = row?.images[0]?.url;
    const tags = noindex ? '<meta name="robots" content="noindex, nofollow">' : [
      `<link rel="canonical" href="${escape(url)}">`,
      ...Object.entries({ 'og:type': 'website', 'og:title': titleText, 'og:description': description, 'og:url': url,
        ...(image ? { 'og:image': absolute(origin, image) } : {}) }).map(([property, value]) => `<meta property="${property}" content="${escape(value)}">`),
    ].join('\n');
    const schema = row && {
      '@context': 'https://schema.org', '@type': row.type === 'OTHER' ? 'PlaceOfWorship' : 'Church',
      name: row.name, url, ...(image && { image: absolute(origin, image) }), ...(row.summary && { description: row.summary }),
      ...((row.street || row.city) && { address: { '@type': 'PostalAddress', streetAddress: [row.street, row.streetNumber].filter(Boolean).join(', ') || undefined,
        addressLocality: row.city || undefined, addressRegion: row.state || undefined, postalCode: row.postalCode || undefined, addressCountry: 'BR' } }),
      ...(row.latitude !== null && { geo: { '@type': 'GeoCoordinates', latitude: row.latitude, longitude: row.longitude } }),
    };
    const structured = schema ? `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>` : '';
    if (noindex) res.set('X-Robots-Tag', 'noindex, nofollow');
    res.status(missing ? 404 : 200).type('html').send(html
      .replace(/<title>[^<]*<\/title>/, () => `<title>${escape(titleText)}</title>`)
      .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${escape(description)}">`)
      .replace('</head>', () => `${tags}\n${structured}\n</head>`));
  };
  router.use(serveStatic(dist, { index: false, maxAge: 86400000 }));
  router.get(['/comunidades/:slug', '/{*path}'], page);
  return router;
}
