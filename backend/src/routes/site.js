import { readFile } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router, static as serveStatic } from 'express';
import { prisma } from '../db.js';
import { safeHttps, validSlug, visibleCommunity } from '../services/communities.js';
import { isLiturgyDate } from '../services/liturgy.js';
import { publicPublicationWhere } from '../services/publications.js';

const name = 'Paróquia Santa Dulce dos Pobres';
const publicPages = new Map([
  ['/', ['', 'Informações, comunidades e programação da Paróquia Santa Dulce dos Pobres.']],
  ['/paroquia/clero', ['Pároco e diácono', 'Conheça os ministros da Paróquia Santa Dulce dos Pobres.']],
  ['/comunidades', ['Comunidades', 'Conheça as igrejas e capelas da paróquia e acompanhe suas celebrações.']],
  ['/agenda', ['Agenda paroquial', 'Consulte a programação mensal de missas e outros eventos da paróquia.']],
  ['/liturgia-diaria', ['Liturgia Diária', 'Consulte o calendário litúrgico, as referências da Santa Missa e a fonte oficial dos textos.']],
  ['/noticias', ['Notícias e avisos', 'Acompanhe notícias, avisos e atividades da Paróquia Santa Dulce dos Pobres.']],
  ['/privacidade', ['Política de Privacidade', 'Consulte como a paróquia trata os dados pessoais no site e nos portais.']],
  ['/termos-de-uso', ['Termos de Uso', 'Consulte os termos de uso do site e dos serviços digitais da paróquia.']],
  ['/contribuicoes-e-reembolsos', ['Contribuições e Reembolsos', 'Confira as regras para contribuições voluntárias e pedidos de reembolso.']],
  ['/cookies', ['Cookies', 'Veja como o site usa o armazenamento local e como gerenciar suas preferências.']],
]);
const communityPath = (slug) => `/comunidades/${slug}`;
const publicationPath = (slug) => `/noticias/${slug}`;
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const absolute = (origin, path) => new URL(path, origin).href;

function sitePolicy(apiOrigin) {
  const connections = ["'self'"];
  if (apiOrigin) {
    const candidate = new URL(apiOrigin);
    if (!safeHttps(apiOrigin) || candidate.pathname !== '/' || candidate.search || candidate.hash) {
      throw new Error('PUBLIC_SITE_API_ORIGIN deve conter apenas uma origem HTTPS.');
    }
    connections.push(candidate.origin);
  }
  return [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'",
    "form-action 'self'", "script-src 'self'", "style-src 'self'", "font-src 'self'",
    "img-src 'self' https:", 'frame-src https://www.openstreetmap.org',
    `connect-src ${connections.join(' ')}`,
  ].join('; ');
}

export default function siteRoutes(originValue) {
  if (!safeHttps(originValue) && !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/?$/.test(originValue)) throw new Error('PUBLIC_SITE_ORIGIN precisa ser uma origem HTTPS ou localhost.');
  const origin = new URL(originValue);
  if (origin.pathname !== '/' || origin.search || origin.hash) throw new Error('PUBLIC_SITE_ORIGIN deve conter apenas a origem.');
  const router = Router();
  const dist = fileURLToPath(new URL('../../../frontend/dist/', import.meta.url));
  const policy = sitePolicy(process.env.PUBLIC_SITE_API_ORIGIN);
  const assets = join(dist, 'assets');

  router.get('/sitemap.xml', async (_req, res) => {
    const [communities, publications] = await Promise.all([
      prisma.community.findMany({ where: visibleCommunity, select: { slug: true }, orderBy: { slug: 'asc' } }),
      prisma.publication.findMany({ where: publicPublicationWhere(new Date()), select: { slug: true }, orderBy: { publishAt: 'desc' }, take: 45000 }),
    ]);
    const locations = [...publicPages.keys(), ...communities.map(({ slug }) => communityPath(slug)), ...publications.map(({ slug }) => publicationPath(slug))]
      .map((path) => `<url><loc>${escape(absolute(origin, path))}</loc></url>`).join('');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locations}</urlset>`);
  });
  router.get('/robots.txt', (_req, res) => res.type('text/plain').send(`User-agent: *\nSitemap: ${absolute(origin, '/sitemap.xml')}\n`));
  router.get('/index.html', (_req, res) => res.redirect(308, '/'));
  const page = async (req, res) => {
    const path = req.path.replace(/\/+$/, '') || '/';
    const slug = req.params.slug;
    const staffPage = /^\/secretaria(?:\/publicacoes(?:\/nova|\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\/editar)?)?$/i.test(path);
    const privatePage = staffPage || path === '/fiel';
    const detail = path.startsWith('/comunidades/');
    const publicationDetail = path.startsWith('/noticias/');
    const row = detail && validSlug(slug) ? await prisma.community.findUnique({ where: { slug, ...visibleCommunity },
      select: { name: true, summary: true, type: true, street: true, streetNumber: true, district: true, city: true, state: true,
        postalCode: true, latitude: true, longitude: true, images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } } } }) : null;
    const article = publicationDetail && typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 191
      ? await prisma.publication.findFirst({ where: { slug, ...publicPublicationWhere(new Date()) },
        select: { title: true, subtitle: true, summary: true, seoTitle: true, seoDescription: true, coverUrl: true, publishAt: true, updatedAt: true, authorName: true, type: true } }) : null;
    const publicPage = publicPages.get(path);
    const missing = detail ? !row : publicationDetail ? !article : !privatePage && !publicPage;
    const noindex = missing || privatePage;
    const html = await readFile(join(dist, 'index.html'), 'utf8');
    const datedLiturgy = path === '/liturgia-diaria' && Object.hasOwn(req.query, 'data');
    const date = datedLiturgy && isLiturgyDate(req.query.data) ? req.query.data : null;
    const title = datedLiturgy && date ? `Liturgia Diária de ${date.split('-').reverse().join('/')}` : (article?.seoTitle || article?.title || row?.name) ?? publicPage?.[0] ?? (staffPage ? 'Secretaria' : path === '/fiel' ? 'Portal do fiel' : 'Página não encontrada');
    const titleText = title ? `${title} | ${name}` : name;
    const url = absolute(origin, path);
    const description = article?.seoDescription || article?.summary || article?.subtitle || row?.summary || (row ? `Conheça ${row.name} da ${name}.` : publicPage?.[1] || publicPages.get('/')[1]);
    const image = article?.coverUrl || row?.images[0]?.url;
    const tags = noindex ? '<meta name="robots" content="noindex, nofollow">' : [
      ...(datedLiturgy ? ['<meta name="robots" content="noindex, follow">'] : []),
      `<link rel="canonical" href="${escape(url)}">`,
      ...Object.entries({ 'og:type': article ? 'article' : 'website', 'og:title': titleText, 'og:description': description, 'og:url': datedLiturgy && date ? `${url}?data=${date}` : url,
        ...(image ? { 'og:image': absolute(origin, image) } : {}) }).map(([property, value]) => `<meta property="${property}" content="${escape(value)}">`),
    ].join('\n');
    const schema = article ? {
      '@context': 'https://schema.org', '@type': article.type === 'NEWS' ? 'NewsArticle' : 'Article',
      headline: article.title, description, url, mainEntityOfPage: url,
      datePublished: article.publishAt, dateModified: article.updatedAt,
      ...(image && { image: absolute(origin, image) }),
      ...(article.authorName && { author: { '@type': 'Organization', name: article.authorName } }),
      publisher: { '@type': 'Organization', name },
    } : row && {
      '@context': 'https://schema.org', '@type': row.type === 'OTHER' ? 'PlaceOfWorship' : 'Church',
      name: row.name, url, ...(image && { image: absolute(origin, image) }), ...(row.summary && { description: row.summary }),
      ...((row.street || row.city) && { address: { '@type': 'PostalAddress', streetAddress: [row.street, row.streetNumber].filter(Boolean).join(', ') || undefined,
        addressLocality: row.city || undefined, addressRegion: row.state || undefined, postalCode: row.postalCode || undefined, addressCountry: 'BR' } }),
      ...(row.latitude !== null && { geo: { '@type': 'GeoCoordinates', latitude: row.latitude, longitude: row.longitude } }),
    };
    const structured = schema ? `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>` : '';
    if (noindex) res.set('X-Robots-Tag', 'noindex, nofollow');
    else if (datedLiturgy) res.set('X-Robots-Tag', 'noindex, follow');
    res.set({
      'Content-Security-Policy': staffPage ? policy.replace("img-src 'self' https:", "img-src 'self' https: blob:") : policy,
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), payment=(), usb=()',
    });
    res.status(missing ? 404 : 200).type('html').send(html
      .replace(/<title>[^<]*<\/title>/, () => `<title>${escape(titleText)}</title>`)
      .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${escape(description)}">`)
      .replace('</head>', () => `${tags}\n${structured}\n</head>`));
  };
  router.use(serveStatic(dist, {
    index: false,
    setHeaders(res, file) {
      const identifier = relative(assets, file);
      const versioned = identifier === basename(file) && /-[\w-]{8}\.[a-z0-9]+$/i.test(identifier);
      res.setHeader('Cache-Control', versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate');
    },
  }));
  router.get(['/comunidades/:slug', '/noticias/:slug', '/{*path}'], page);
  return router;
}
