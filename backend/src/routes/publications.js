import { Prisma } from '@prisma/client';
import { raw, Router } from 'express';
import sharp from 'sharp';
import { prisma } from '../db.js';
import { adminOnly, authenticateOptional, Role, staffOnly } from '../middleware/auth.js';
import { writeAudit } from '../services/audit.js';
import { cleanText, validId, validSlug } from '../services/communities.js';
import { hasStaleRevision, nextRecordRevision, readExpectedRevision, staleRevision } from '../services/record-revision.js';
import {
  publicPublication, publicPublicationWhere, publicationData, publicationListQuery, publicationPublicSelect,
  publicationStatus, toPublicationSlug,
} from '../services/publications.js';

const router = Router();
const missing = { error: 'Publicação não encontrada.' };
const categoryMissing = { error: 'Categoria não encontrada.' };
const categorySelect = { id: true, name: true, slug: true, archived: true };
const categoryOrder = [{ archived: 'asc' }, { name: 'asc' }, { id: 'asc' }];
const adminSelect = { ...publicationPublicSelect, status: true, categoryId: true, communityId: true, eventId: true, createdAt: true };
const detail = { content: true, gallery: true };
const adminDetail = { ...adminSelect, ...detail };
const mediaTypes = { 'image/jpeg': ['jpeg'], 'image/png': ['png'], 'image/webp': ['webp'], 'image/avif': ['heif', 'avif'] };
const day = 86_400_000;
// TiDB supports REPEATABLE READ for these transactions.
const publicationTransaction = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };

function adminPublication({ status, ...row }, now) {
  return { ...row, status: publicationStatus({ ...row, status }, now), storedStatus: status };
}

const failure = (status, data) => Object.assign(new Error(data.error), { status, data });

function handleConflict(error, res, next) {
  if (error.data) return res.status(error.status).json(error.data);
  if (error.code === 'P2002') return res.status(409).json({ error: 'Este slug já está em uso.' });
  if (error.code === 'P2003') return res.status(409).json({ error: 'Uma associação da publicação foi alterada. Revise e tente novamente.' });
  if (error.code === 'P2025' || error.code === 'P2034') return res.status(409).json(staleRevision);
  return next(error);
}

const list = (admin) => async (req, res) => {
  const now = new Date();
  const query = publicationListQuery(req.query, admin, now);
  if (!query) return res.status(400).json({ error: 'Filtros de publicações inválidos.' });
  const { where, orderBy, page, limit } = query;
  const [rows, total] = await prisma.$transaction([
    prisma.publication.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit,
      select: admin ? adminSelect : publicationPublicSelect }),
    prisma.publication.count({ where }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  const items = rows.map((row) => admin ? adminPublication(row, now) : publicPublication(row));
  return res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
};

router.get('/publications', list(false));
router.get('/publications/:slug', async (req, res) => {
  if (!validSlug(req.params.slug)) return res.status(404).json(missing);
  const visibility = publicPublicationWhere();
  const row = await prisma.publication.findUnique({ where: { slug: req.params.slug, ...visibility }, select: { ...publicationPublicSelect, ...detail } });
  if (!row) return res.status(404).json(missing);
  const publication = publicPublication(row);
  const links = [
    ...(publication.category ? [{ categoryId: publication.category.id }] : []),
    ...(publication.community ? [{ communityId: publication.community.id }] : []),
  ];
  const related = links.length ? await prisma.publication.findMany({ where: { ...visibility, id: { not: row.id }, AND: [{ OR: links }] },
    orderBy: [{ publishAt: 'desc' }, { id: 'asc' }], take: 3, select: publicationPublicSelect }) : [];
  return res.json({ ...publication, related: related.map(publicPublication) });
});

router.get('/publication-categories', async (_req, res) => {
  const categories = await prisma.publicationCategory.findMany({ where: { archived: false }, orderBy: categoryOrder, select: categorySelect });
  return res.json(categories);
});

router.get('/admin/publications/options', ...staffOnly, async (_req, res) => {
  const [communities, events] = await Promise.all([
    prisma.community.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }], select: { id: true, name: true, slug: true, status: true, published: true } }),
    prisma.agendaEvent.findMany({ orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
      select: { id: true, title: true, startsAt: true, published: true, cancelled: true, communityId: true } }),
  ]);
  return res.json({ communities, events });
});

router.get('/admin/publications', ...staffOnly, list(true));
router.get('/admin/publications/:id', ...staffOnly, async (req, res) => {
  const row = validId(req.params.id) && await prisma.publication.findUnique({ where: { id: req.params.id }, select: adminDetail });
  return row ? res.json(adminPublication(row, new Date())) : res.status(404).json(missing);
});

async function validateRelations(tx, data, existing, mediaIds) {
  const [category, community, event, media] = await Promise.all([
    data.categoryId && tx.publicationCategory.findUnique({ where: { id: data.categoryId }, select: { archived: true } }),
    data.communityId && tx.community.findUnique({ where: { id: data.communityId }, select: { id: true } }),
    data.eventId && tx.agendaEvent.findUnique({ where: { id: data.eventId }, select: { id: true, communityId: true } }),
    mediaIds.length && tx.publicationMedia.count({ where: { id: { in: mediaIds } } }),
  ]);
  if ((data.categoryId && (!category || (category.archived && data.categoryId !== existing?.categoryId)))
    || (data.communityId && !community) || (data.eventId && !event) || (mediaIds.length && media !== mediaIds.length)) {
    throw failure(400, { error: 'Uma categoria, comunidade, imagem ou evento informado está indisponível.' });
  }
  if (event?.communityId && data.communityId && event.communityId !== data.communityId
    && (data.eventId !== existing?.eventId || data.communityId !== existing?.communityId)) {
    throw failure(400, { error: 'O evento pertence a uma comunidade diferente da publicação.' });
  }
}

const revision = (req, res) => {
  const expected = readExpectedRevision(req.body);
  if (expected === false) res.status(400).json({ error: 'Revisão de publicação inválida.' });
  return expected;
};

async function save(req, res, next) {
  const id = req.params.id;
  if (id && !validId(id)) return res.status(404).json(missing);
  const expected = revision(req, res);
  if (expected === false) return;
  const now = new Date();
  try {
    const row = await prisma.$transaction(async (tx) => {
      const existing = id ? await tx.publication.findUnique({ where: { id } }) : null;
      if (id && !existing) throw failure(404, missing);
      if (existing && hasStaleRevision(expected, existing.updatedAt)) throw failure(409, staleRevision);
      const { data, mediaIds, error } = publicationData(req.body, existing, now);
      if (error) throw failure(400, { error });
      await validateRelations(tx, data, existing, mediaIds);
      const fields = { ...data, updatedById: req.user.id,
        ...(existing ? { updatedAt: nextRecordRevision(existing.updatedAt) } : { createdById: req.user.id }) };
      const saved = existing
        ? await tx.publication.update({ where: { id, updatedAt: existing.updatedAt }, data: fields, select: adminDetail })
        : await tx.publication.create({ data: fields, select: adminDetail });
      await tx.publicationMediaLink.deleteMany({ where: { publicationId: saved.id, mediaId: { notIn: mediaIds } } });
      if (mediaIds.length) await tx.publicationMediaLink.createMany({
        data: mediaIds.map((mediaId) => ({ mediaId, publicationId: saved.id })), skipDuplicates: true,
      });
      await writeAudit(req, id ? 'PUBLICATION_UPDATED' : 'PUBLICATION_CREATED', 'Publication', saved.id,
        { status: saved.status, previousStatus: existing?.status ?? null, type: saved.type, slug: saved.slug }, tx);
      return saved;
    }, publicationTransaction);
    return res.status(id ? 200 : 201).json(adminPublication(row, now));
  } catch (error) { return handleConflict(error, res, next); }
}

router.post('/admin/publications', ...staffOnly, save);
router.patch('/admin/publications/:id', ...staffOnly, save);
router.delete('/admin/publications/:id', ...adminOnly, async (req, res, next) => {
  const { id } = req.params;
  if (!validId(id)) return res.status(404).json(missing);
  if (req.body.confirm !== true) return res.status(400).json({ error: 'Confirme a exclusão da publicação.' });
  const expected = revision(req, res);
  if (expected === false) return;
  try {
    await prisma.$transaction(async (tx) => {
      const row = await tx.publication.findUnique({ where: { id }, select: { status: true, updatedAt: true, slug: true } });
      if (!row) throw failure(404, missing);
      if (hasStaleRevision(expected, row.updatedAt)) throw failure(409, staleRevision);
      if (!['DRAFT', 'ARCHIVED'].includes(row.status)) throw failure(409, { error: 'Arquive a publicação antes de excluí-la.' });
      await tx.publication.delete({ where: { id, updatedAt: row.updatedAt } });
      await writeAudit(req, 'PUBLICATION_DELETED', 'Publication', id, { slug: row.slug, status: row.status }, tx);
    }, publicationTransaction);
    return res.status(204).end();
  } catch (error) { return handleConflict(error, res, next); }
});

router.get('/admin/publication-categories', ...staffOnly, async (_req, res) => {
  return res.json(await prisma.publicationCategory.findMany({ orderBy: categoryOrder, select: categorySelect }));
});

async function saveCategory(req, res, next) {
  const { id } = req.params;
  if (id && !validId(id)) return res.status(404).json(categoryMissing);
  try {
    const row = await prisma.$transaction(async (tx) => {
      const existing = id && await tx.publicationCategory.findUnique({ where: { id }, select: categorySelect });
      if (id && !existing) throw failure(404, categoryMissing);
      const name = cleanText(req.body.name ?? existing?.name, 100);
      const slugSource = req.body.slug ?? existing?.slug;
      const slug = slugSource ? cleanText(slugSource, 100) : toPublicationSlug(name || '');
      const archived = req.body.archived ?? existing?.archived ?? false;
      if (!name || !validSlug(slug) || typeof archived !== 'boolean') throw failure(400, { error: 'Confira nome, slug e status da categoria.' });
      const data = { name, slug, archived };
      const saved = id ? await tx.publicationCategory.update({ where: { id }, data, select: categorySelect })
        : await tx.publicationCategory.create({ data, select: categorySelect });
      await writeAudit(req, id ? 'PUBLICATION_CATEGORY_UPDATED' : 'PUBLICATION_CATEGORY_CREATED', 'PublicationCategory', saved.id, { archived, slug }, tx);
      return saved;
    }, publicationTransaction);
    return res.status(id ? 200 : 201).json(row);
  } catch (error) { return handleConflict(error, res, next); }
}

router.post('/admin/publication-categories', ...staffOnly, saveCategory);
router.patch('/admin/publication-categories/:id', ...staffOnly, saveCategory);

router.post('/admin/publications/media', ...staffOnly, raw({ type: Object.keys(mediaTypes), limit: '4mb', inflate: false }), async (req, res, next) => {
  const alt = cleanText(req.query.alt, 191);
  if (!alt || req.query.authorized !== 'true') return res.status(400).json({ error: 'Informe texto alternativo e confirme a autorização da imagem.' });
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Envie uma imagem JPEG, PNG, WebP ou AVIF de até 4 MB.' });
  let bytes;
  try {
    const image = sharp(req.body, { limitInputPixels: 24_000_000, failOn: 'warning' });
    const metadata = await image.metadata();
    if (!mediaTypes[req.is(Object.keys(mediaTypes))]?.includes(metadata.format) || metadata.pages > 1) {
      return res.status(400).json({ error: 'A imagem é inválida ou usa um formato incompatível.' });
    }
    bytes = await image.autoOrient().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  } catch {
    return res.status(400).json({ error: 'Não foi possível ler a imagem. Confira o formato e as dimensões.' });
  }
  if (bytes.length > 1024 * 1024) return res.status(400).json({ error: 'A imagem otimizada ultrapassa 1 MB. Escolha um arquivo menor.' });
  try {
    const { id } = await prisma.$transaction(async (tx) => {
      const principal = { createdById: req.user.id, links: { none: {} } };
      await tx.publicationMedia.deleteMany({ where: { ...principal, createdAt: { lt: new Date(Date.now() - 7 * day) } } });
      if (await tx.publicationMedia.count({ where: principal }) >= 50) {
        throw failure(409, { error: 'Há muitas imagens pendentes. Vincule-as à publicação antes de enviar outras.' });
      }
      const image = await tx.publicationMedia.create({ data: { bytes, createdById: req.user.id }, select: { id: true } });
      await writeAudit(req, 'PUBLICATION_MEDIA_UPLOADED', 'PublicationMedia', image.id, { size: bytes.length }, tx);
      return image;
    }, publicationTransaction);
    return res.status(201).json({ url: `/api/publication-media/${id}.webp`, alt });
  } catch (error) { return handleConflict(error, res, next); }
});

router.get('/publication-media/:file', authenticateOptional, async (req, res) => {
  const id = req.params.file.endsWith('.webp') ? req.params.file.slice(0, -5) : null;
  if (!validId(id)) return res.status(404).end();
  const staff = req.user?.role === Role.ADMIN || req.user?.role === Role.SECRETARY;
  const image = await prisma.publicationMedia.findFirst({ where: { id,
    ...(!staff && { links: { some: { publication: publicPublicationWhere() } } }) }, select: { bytes: true } });
  if (!image) return res.status(404).end();
  return res.type('image/webp').send(Buffer.from(image.bytes));
});

export default router;
