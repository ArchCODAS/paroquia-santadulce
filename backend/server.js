import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { config } from './src/config.js';
import { prisma } from './src/db.js';
import authRoutes from './src/routes/auth.js';
import profileRoutes from './src/routes/profile.js';
import agendaRoutes from './src/routes/agenda.js';
import adminRoutes from './src/routes/admin.js';
import donationRoutes from './src/routes/donations.js';
import communityRoutes from './src/routes/communities.js';
import publicationRoutes from './src/routes/publications.js';
import massIntentRoutes from './src/routes/mass-intentions.js';
import communityMembershipRoutes from './src/routes/community-membership.js';
import memberRequestRoutes from './src/routes/member-requests.js';
import siteRoutes from './src/routes/site.js';
import { createLiturgyRouter } from './src/routes/liturgy.js';

const publicSiteOrigin = process.env.PUBLIC_SITE_ORIGIN ? new URL(process.env.PUBLIC_SITE_ORIGIN).origin : null;
export const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); res.setHeader('Cache-Control', 'no-store'); next(); });
app.use(cors({
  origin(origin, callback) {
    if (!origin || origin === publicSiteOrigin || config.origins.includes(origin)) return callback(null, true);
    return callback(Object.assign(new Error('Origem não permitida por CORS.'), { code: 'CORS_DENIED' }));
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Accept', 'Idempotency-Key'],
  maxAge: 86400,
}));
app.use(express.json({ limit: '100kb' }));
app.use('/api', (req, res, next) => {
  if (Array.isArray(req.body)) return res.status(400).json({ error: 'Envie um objeto JSON.' });
  if (['POST', 'PATCH', 'DELETE'].includes(req.method)) req.body ??= {};
  return next();
});
app.get('/api/health', async (_req, res) => { try { await prisma.$queryRaw`SELECT 1`; return res.json({ status: 'ok', database: 'connected' }); } catch { return res.status(503).json({ status: 'degraded', database: 'unavailable' }); } });
app.use('/api', authRoutes, profileRoutes, agendaRoutes, adminRoutes, donationRoutes, communityRoutes, publicationRoutes, massIntentRoutes, communityMembershipRoutes, memberRequestRoutes);
app.use('/api', createLiturgyRouter());
app.use('/api', (_req, res) => res.status(404).json({ error: 'Rota da API não encontrada.' }));
// The API deployment can run without the separate frontend build.
const hasPublicSiteBuild = existsSync(new URL('../frontend/dist/index.html', import.meta.url));
if (process.env.PUBLIC_SITE_ORIGIN && hasPublicSiteBuild) app.use(siteRoutes(process.env.PUBLIC_SITE_ORIGIN));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === 'CORS_DENIED') return res.status(403).json({ error: error.message });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'A solicitação ultrapassa o tamanho permitido.' });
  if (error.type === 'charset.unsupported' || error.type === 'encoding.unsupported') return res.status(415).json({ error: 'Codificação da solicitação não suportada.' });
  if (error.status === 400 || error.statusCode === 400) return res.status(400).json({ error: 'Solicitação inválida.' });
  if (error.status === 429) {
    res.setHeader('Retry-After', String(error.retryAfter));
    return res.status(429).json({ error: error.message, code: 'RATE_LIMITED', retryAfter: error.retryAfter });
  }
  if (error.status === 503) return res.status(503).json({ error: error.message });
  console.error('Falha na API:', req.method, req.route?.path || '(sem rota)', error.name, error.code || 'UNEXPECTED_ERROR');
  if (error.code === 'P2022' && typeof error.meta?.column === 'string') {
    console.error('Coluna ausente no banco:', error.meta.column);
  }
  return res.status(500).json({ error: 'Erro interno no servidor.' });
});

export const startServer = () => {
  const server = app.listen(config.port, config.host, () => console.log(`API disponível em http://${config.host}:${config.port}.`));
  const shutdown = () => {
    process.removeListener('SIGINT', shutdown);
    process.removeListener('SIGTERM', shutdown);
    server.close(async () => {
      try { await prisma.$disconnect(); }
      catch { process.exitCode = 1; }
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return server;
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) startServer();
