import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import sharp from 'sharp';

const isolated = (() => {
  try {
    const url = new URL(process.env.DATABASE_URL);
    return process.env.NODE_ENV === 'test' && process.env.RUN_DB_INTEGRATION_TESTS === 'true'
      && url.protocol === 'mysql:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && /_test$/.test(url.pathname);
  } catch { return false; }
})();

test('ciclo editorial HTTP local, permissões, agenda, comunidades e upload', { skip: !isolated }, async (t) => {
  const { app } = await import('../server.js');
  const { prisma } = await import('../src/db.js');
  const { createToken } = await import('../src/middleware/auth.js');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const suffix = randomUUID();
  const users = [];
  let community;
  let event;
  let category;
  t.after(async () => {
    try {
      await prisma.publication.deleteMany({ where: { createdById: { in: users } } });
      await prisma.publicationMedia.deleteMany({ where: { createdById: { in: users } } });
      await prisma.auditLog.deleteMany({ where: { actorId: { in: users } } });
      if (category) await prisma.publicationCategory.delete({ where: { id: category.id } });
      if (event) await prisma.agendaEvent.delete({ where: { id: event.id } });
      if (community) await prisma.community.delete({ where: { id: community.id } });
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await prisma.$disconnect();
    }
  });
  const tokenFor = async (role) => {
    const user = await prisma.user.create({ data: { nome: 'Equipe fictícia', email: `${role}.${suffix}@example.test`, senha: 'não usada no teste', role, emailVerifiedAt: new Date() } });
    users.push(user.id);
    return createToken(user);
  };
  const staff = await tokenFor('SECRETARY');
  const admin = await tokenFor('ADMIN');
  const member = await tokenFor('MEMBER');
  const tokenHeaders = (token) => token ? { Authorization: `Bearer ${token}` } : {};
  const json = async (path, status, { token, method = 'GET', body } = {}) => {
    const response = await fetch(`${base}${path}`, { method, headers: { ...tokenHeaders(token),
      ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    const result = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, `${method} ${path} ${JSON.stringify(result)}`);
    return result;
  };

  await json('/admin/publications', 401);
  await json('/admin/publications', 403, { token: member });
  category = await json('/admin/publication-categories', 201, { token: staff, method: 'POST', body: { name: `Categoria ${suffix}` } });
  community = await prisma.community.create({ data: { name: 'Capela fictícia', slug: `capela-${suffix}`, type: 'CHAPEL', published: true } });
  event = await prisma.agendaEvent.create({ data: { title: 'Celebração fictícia', startsAt: new Date(), celebrant: 'Equipe', published: true, communityId: community.id } });

  const upload = async (body, token = staff) => fetch(`${base}/admin/publications/media?alt=Fotografia%20de%20teste&authorized=true`, {
    method: 'POST', headers: { 'Content-Type': 'image/png', ...tokenHeaders(token) }, body,
  });
  const bitmap = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'blue' } }).png().toBuffer();
  assert.equal((await upload(bitmap, member)).status, 403);
  assert.equal((await upload(Buffer.from('imagem sem formato compatível'))).status, 400);
  const sent = await upload(bitmap);
  assert.equal(sent.status, 201, await sent.clone().text());
  const image = await sent.json();
  const mediaRead = (token) => fetch(`${base}${image.url.slice(4)}`, { headers: tokenHeaders(token) });
  assert.equal((await mediaRead()).status, 404);
  assert.equal((await mediaRead(staff)).headers.get('content-type'), 'image/webp');

  const draft = await json('/admin/publications', 201, { token: staff, method: 'POST', body: {
    title: `Notícia fictícia ${suffix}`, summary: 'Resumo fictício', content: [{ type: 'paragraph', text: 'Conteúdo editorial.' }],
    authorName: 'Secretaria paroquial', categoryId: category.id, communityId: community.id, eventId: event.id,
    coverUrl: image.url, coverAlt: image.alt, mediaAuthorized: true, featured: true,
  } });
  const item = `/admin/publications/${draft.id}`;
  const publicItem = `/publications/${draft.slug}`;
  await json(publicItem, 404);
  assert.equal((await json(item, 200, { token: staff })).status, 'DRAFT');
  assert.equal((await mediaRead()).status, 404);
  const patch = (body, expected = 200) => json(item, expected, { token: staff, method: 'PATCH', body });
  const scheduled = await patch({ status: 'SCHEDULED', publishAt: new Date(Date.now() + 120_000).toISOString() });
  assert.equal(scheduled.status, 'SCHEDULED');
  await json(publicItem, 404);
  await patch({ status: 'PUBLISHED', publishAt: null, expectedUpdatedAt: draft.updatedAt }, 409);
  await prisma.publication.update({ where: { id: draft.id }, data: { publishAt: new Date(Date.now() - 60_000) } });
  const live = await json(publicItem, 200);
  assert.equal(live.category.id, category.id);
  assert.equal(live.community.id, community.id);
  assert.equal(live.event.id, event.id);
  assert.equal(live.authorName, 'Secretaria paroquial');
  assert.equal(live.createdById, undefined);
  assert.equal((await mediaRead()).status, 200);
  const filtered = await json(`/publications?featured=true&community=${community.slug}&category=${category.slug}&type=NEWS&q=${suffix}`, 200);
  assert.deepEqual(filtered.items.map(({ id }) => id), [draft.id]);

  await prisma.agendaEvent.update({ where: { id: event.id }, data: { published: false } });
  await prisma.community.update({ where: { id: community.id }, data: { published: false } });
  const hidden = await json(publicItem, 200);
  assert.equal(hidden.event, null);
  assert.equal(hidden.community, null);
  const notice = await patch({ status: 'PUBLISHED', type: 'NOTICE', expiresAt: new Date(Date.now() - 30_000).toISOString() });
  assert.equal(notice.status, 'EXPIRED');
  await json(publicItem, 404);
  assert.equal((await mediaRead()).status, 404);
  assert.equal((await json(`/admin/publications?status=EXPIRED&q=${suffix}`, 200, { token: staff })).total, 1);
  await patch({ status: 'UNPUBLISHED' });
  await patch({ status: 'ARCHIVED' });
  await json(item, 403, { token: staff, method: 'DELETE', body: { confirm: true } });
  await json(item, 400, { token: admin, method: 'DELETE', body: {} });
  await json(item, 204, { token: admin, method: 'DELETE', body: { confirm: true } });
  await json(item, 404, { token: staff });
  category = await json(`/admin/publication-categories/${category.id}`, 200, { token: staff, method: 'PATCH', body: { archived: true } });
  assert.equal(category.archived, true);
  assert.ok(!(await json('/publication-categories', 200)).some(({ id }) => id === category.id));
  assert.equal(await prisma.auditLog.count({ where: { actorId: { in: users }, entityId: draft.id } }), 6);
});
