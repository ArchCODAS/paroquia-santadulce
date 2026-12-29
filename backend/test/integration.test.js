import assert from 'node:assert/strict';
import { randomUUID, createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';

function isolatedDatabase() {
  try {
    const url = new URL(process.env.DATABASE_URL);
    return process.env.NODE_ENV === 'test' && process.env.RUN_DB_INTEGRATION_TESTS === 'true'
      && url.protocol === 'mysql:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      && /_test$/.test(decodeURIComponent(url.pathname));
  } catch {
    return false;
  }
}

const options = { skip: isolatedDatabase() ? false : 'Use uma base MySQL/MariaDB local terminada em _test, NODE_ENV=test e RUN_DB_INTEGRATION_TESTS=true.' };
const password = 'senha-segura-de-teste';
const changedPassword = 'nova-senha-segura-de-teste';

async function startListener(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

const close = (server) => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));

test('integração HTTP com banco local e entrega SMS isolada', options, async (t) => {
  const suffix = `.${randomUUID()}@example.test`;
  const emailFor = (alias) => `${alias}${suffix}`;
  const eventIds = [];
  const communityIds = [];
  const donationIds = [];
  const memberIds = [];
  const userIds = [];
  const deliveries = [];
  const sms = createServer(async (req, res) => {
    try {
      let json = '';
      for await (const buffer of req) json += buffer;
      deliveries.push(JSON.parse(json));
      res.writeHead(204).end();
    } catch {
      res.writeHead(400).end();
    }
  });
  const sandbox = await startListener(sms);
  t.after(() => close(sms));
  process.env.SMS_WEBHOOK_URL = sandbox;
  process.env.SMS_WEBHOOK_TOKEN = 'token-ficticio-integration.test';
  process.env.SMTP_HOST = '';
  process.env.PIX_KEY = 'chave-ficticia-exclusiva-integration.test';

  const { app } = await import('../server.js');
  const { prisma } = await import('../src/db.js');
  const { config } = await import('../src/config.js');
  const { createToken } = await import('../src/middleware/auth.js');
  const { resetDonationRateLimitForTests } = await import('../src/services/donation-rate-limit.js');
  const api = app.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const base = `http://127.0.0.1:${api.address().port}/api`;
  const blockedEmail = emailFor('bloqueio');
  const throttleKey = (scope, value) => createHmac('sha256', config.throttleSecret).update(`${scope}:${value}`).digest('hex');
  const ipKey = throttleKey('ip', '127.0.0.1');

  t.after(async () => {
    try {
      await prisma.auditLog.deleteMany({ where: { OR: [
        { actorId: { in: userIds } }, { entityId: { in: [...eventIds, ...donationIds, ...userIds] } },
      ] } });
      await prisma.donation.deleteMany({ where: { id: { in: donationIds } } });
      await prisma.agendaEvent.deleteMany({ where: { id: { in: eventIds } } });
      await prisma.community.deleteMany({ where: { id: { in: communityIds } } });
      await prisma.member.deleteMany({ where: { OR: [{ id: { in: memberIds } }, { email: { endsWith: suffix } }] } });
      await prisma.user.deleteMany({ where: { email: { endsWith: suffix } } });
      await prisma.authThrottle.deleteMany({ where: { key: { in: [ipKey, ...['admin', 'secretaria', 'fiel', 'outro', 'sms', 'legado', 'bloqueio'].map((alias) => throttleKey('account', emailFor(alias)))] } } });
    } finally {
      await close(api);
      await prisma.$disconnect();
    }
  });

  const request = async (path, { method = 'GET', token, body, key } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { response, status: response.status, body: response.status === 204 ? null : await response.json() };
  };

  const hash = await bcrypt.hash(password, 4);
  const makeUser = async (alias, nome, role) => {
    const account = await prisma.user.create({ data: { nome, email: emailFor(alias), senha: hash, role, emailVerifiedAt: new Date() } });
    userIds.push(account.id);
    if (role === Role.MEMBER) {
      const member = await prisma.member.create({ data: { nome, email: account.email, telefone: '11999999999', userId: account.id } });
      memberIds.push(member.id);
    }
    return account;
  };
  const admin = await makeUser('admin', 'Admin Integração', Role.ADMIN);
  const staff = await makeUser('secretaria', 'Secretaria Integração', Role.SECRETARY);
  const member = await makeUser('fiel', 'Fiel Integração', Role.MEMBER);
  const other = await makeUser('outro', 'Outro Fiel', Role.MEMBER);
  const adminToken = createToken(admin);
  const staffToken = createToken(staff);
  const memberToken = createToken(member);
  const otherToken = createToken(other);

  await t.test('saúde, autenticação, expiração e permissões dos três perfis', async () => {
    assert.equal((await request('/health')).status, 200);
    assert.equal((await request('/rota-inexistente')).status, 404);
    assert.equal((await request('/me')).status, 401);
    assert.equal((await request('/admin/donations')).status, 401);
    assert.equal((await request('/login', { method: 'POST', body: { email: 'inválido', senha: 'x' } })).status, 400);
    assert.equal((await request('/login', { method: 'POST', body: { email: member.email, senha: 'incorreta' } })).status, 401);
    const login = await request('/login', { method: 'POST', body: { email: member.email, senha: password } });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, Role.MEMBER);
    assert.equal((await request('/me', { token: login.body.token })).body.user.email, member.email);

    const expired = jwt.sign({ id: member.id, version: member.sessionVersion }, config.jwtSecret, {
      expiresIn: -1, issuer: 'paroquia-santa-dulce', audience: 'paroquia-web',
    });
    assert.equal((await request('/me', { token: expired })).body.code, 'SESSION_EXPIRED');
    for (const path of ['/admin/dashboard', '/admin/donations', '/admin/agenda', '/admin/members', '/admin/users', '/admin/audit-logs']) {
      assert.equal((await request(path, { token: memberToken })).status, 403, path);
    }
    for (const path of ['/admin/dashboard', '/admin/donations', '/admin/agenda', '/admin/members']) {
      assert.equal((await request(path, { token: staffToken })).status, 200, path);
    }
    for (const path of ['/admin/users', '/admin/audit-logs']) {
      assert.equal((await request(path, { token: staffToken })).status, 403, path);
      assert.equal((await request(path, { token: adminToken })).status, 200, path);
    }
    assert.equal((await request('/admin/users', { method: 'POST', token: staffToken, body: {} })).status, 403);
    assert.equal((await request(`/admin/users/${member.id}`, { method: 'DELETE', token: adminToken })).status, 404);
    assert.equal((await request('/me', { method: 'DELETE', token: adminToken })).status, 403);
  });

  await t.test('gestão de acessos: secretaria é criada por administrador e perde a sessão ao ser removida', async () => {
    const body = { nome: 'Nova Secretaria', email: emailFor('equipe'), senha: password, role: Role.SECRETARY };
    const created = await request('/admin/users', { method: 'POST', token: adminToken, body });
    assert.equal(created.status, 201);
    userIds.push(created.body.user.id);
    assert.equal(created.body.user.role, Role.SECRETARY);
    const defaultAccess = await request('/admin/users', { method: 'POST', token: adminToken,
      body: { nome: 'Secretaria Padrão', email: emailFor('equipe-padrao'), senha: password } });
    assert.equal(defaultAccess.status, 201);
    userIds.push(defaultAccess.body.user.id);
    assert.equal(defaultAccess.body.user.role, Role.SECRETARY);
    const list = await request('/admin/users', { token: adminToken });
    assert.ok(list.body.some((user) => user.id === created.body.user.id && user.role === Role.SECRETARY));
    assert.ok(list.body.every((user) => user.role !== Role.MEMBER));
    assert.equal((await request('/admin/users', { method: 'POST', token: adminToken, body: { ...body, role: Role.MEMBER } })).status, 400);
    const login = await request('/login', { method: 'POST', body: { email: body.email, senha: password } });
    assert.equal(login.status, 200);
    assert.equal((await request(`/admin/users/${created.body.user.id}`, { method: 'DELETE', token: adminToken })).status, 200);
    assert.equal((await request('/me', { token: login.body.token })).status, 401);
  });

  await t.test('agenda: validade de data, rascunho, publicação, edição e exclusão auditadas', async () => {
    const body = { startsAt: '2026-09-30T23:30', title: `Missa de Integração ${suffix}`, celebrant: 'Pe. Teste', notes: 'Evento automatizado', published: false, externalName: 'Local de teste', externalAddress: 'Rua de Teste, 10' };
    assert.equal((await request('/admin/agenda', { method: 'POST', token: staffToken, body: { ...body, startsAt: '2026-02-30T19:00' } })).status, 400);
    assert.equal((await request('/agenda?month=2026-13')).status, 400);
    const created = await request('/admin/agenda', { method: 'POST', token: staffToken, body });
    assert.equal(created.status, 201);
    const id = created.body.event.id;
    eventIds.push(id);
    assert.equal(created.body.event.published, false);
    assert.equal(created.body.event.startsAt, '2026-10-01T02:30:00.000Z');
    const publicContains = async (month) => (await request(`/agenda?month=${month}`)).body.some((event) => event.id === id);
    assert.equal(await publicContains('2026-09'), false);
    assert.equal((await request('/admin/agenda', { token: staffToken })).body.some((event) => event.id === id), true);
    assert.equal((await request(`/admin/agenda/${id}`, { method: 'PATCH', token: staffToken, body: { published: true, title: `Missa Atualizada ${suffix}` } })).status, 200);
    assert.equal(await publicContains('2026-09'), true);
    assert.equal(await publicContains('2026-10'), false);
    assert.equal((await request(`/admin/agenda/${id}`, { method: 'PATCH', token: staffToken, body: { published: false } })).status, 200);
    assert.equal(await publicContains('2026-09'), false);
    assert.equal((await request(`/admin/agenda/${id}`, { method: 'DELETE', token: staffToken })).status, 200);
    assert.equal((await request(`/admin/agenda/${id}`, { method: 'DELETE', token: staffToken })).status, 404);
    const audits = await prisma.auditLog.findMany({ where: { entityType: 'AgendaEvent', entityId: id } });
    assert.equal(audits.length, 4);
    assert.ok(audits.every((audit) => audit.actorId === staff.id));
  });

  await t.test('duas sessões da equipe preservam a edição anterior na agenda e no cadastro de comunidade', async () => {
    const eventResponse = await request('/admin/agenda', {
      method: 'POST', token: staffToken,
      body: { startsAt: '2027-01-10T18:30', title: 'Celebração de teste', celebrant: 'Equipe de teste', externalName: 'Espaço de teste', externalAddress: 'Rua de Teste, 15', published: false },
    });
    assert.equal(eventResponse.status, 201);
    const { id } = eventResponse.body.event;
    eventIds.push(id);
    const eventPath = `/admin/agenda/${id}`;
    const agenda = async (token) => (await request('/admin/agenda', { token })).body.find((item) => item.id === id);
    const sessionA = await agenda(staffToken);
    const sessionB = await agenda(adminToken);
    assert.equal(sessionA.updatedAt, sessionB.updatedAt);

    const invalid = await request(eventPath, { method: 'PATCH', token: staffToken, body: { title: 'Título de teste', expectedUpdatedAt: '2027-02-30T12:00:00.000Z' } });
    assert.equal(invalid.status, 400);
    const eventEdits = await Promise.all([
      request(eventPath, { method: 'PATCH', token: staffToken, body: { title: 'Celebração revisada', expectedUpdatedAt: sessionA.updatedAt } }),
      request(eventPath, { method: 'PATCH', token: adminToken, body: { notes: 'Programação da equipe', expectedUpdatedAt: sessionB.updatedAt } }),
    ]);
    assert.deepEqual(eventEdits.map(({ status }) => status).sort(), [200, 409]);
    const firstEvent = eventEdits.find(({ status }) => status === 200).body.event;
    assert.notEqual(firstEvent.updatedAt, sessionA.updatedAt);
    assert.deepEqual(await agenda(staffToken), firstEvent);
    const oldDelete = await request(eventPath, { method: 'DELETE', token: adminToken, body: { expectedUpdatedAt: sessionB.updatedAt } });
    assert.equal(oldDelete.status, 409);
    assert.equal(oldDelete.body.code, 'STALE_REVISION');
    assert.equal((await request(eventPath, { method: 'PATCH', token: adminToken, body: { published: true, expectedUpdatedAt: firstEvent.updatedAt } })).status, 200);

    const communityResponse = await request('/admin/communities', {
      method: 'POST', token: staffToken, body: { name: 'Capela para edição', slug: `capela-edicao-${randomUUID()}`, type: 'CHAPEL' },
    });
    assert.equal(communityResponse.status, 201);
    communityIds.push(communityResponse.body.id);
    const communityPath = `/admin/communities/${communityResponse.body.id}`;
    const [communityA, communityB] = await Promise.all([request(communityPath, { token: staffToken }), request(communityPath, { token: adminToken })]);
    assert.equal(communityA.body.updatedAt, communityB.body.updatedAt);
    const firstCommunity = await request(communityPath, {
      method: 'PATCH', token: staffToken, body: { summary: 'Apresentação atualizada', expectedUpdatedAt: communityA.body.updatedAt },
    });
    assert.equal(firstCommunity.status, 200);
    const secondCommunity = await request(communityPath, {
      method: 'PATCH', token: adminToken, body: { summary: 'Apresentação anterior', published: true, expectedUpdatedAt: communityB.body.updatedAt },
    });
    assert.equal(secondCommunity.status, 409);
    assert.equal(secondCommunity.body.code, 'STALE_REVISION');
    const currentCommunity = await request(communityPath, { token: adminToken });
    assert.equal(currentCommunity.body.summary, 'Apresentação atualizada');
    assert.equal(currentCommunity.body.published, false);
    assert.equal(currentCommunity.body.updatedAt, firstCommunity.body.updatedAt);
  });

  await t.test('comunidades, horários, matriz única e ciclo de visibilidade da agenda', async () => {
    const slug = `comunidade-${randomUUID()}`;
    const secondSlug = `capela-${randomUUID()}`;
    const create = (body, token = staffToken) => request('/admin/communities', { method: 'POST', token, body });
    const change = (id, body) => request(`/admin/communities/${id}`, { method: 'PATCH', token: staffToken, body });
    const detail = (slug) => request(`/communities/${slug}`);
    assert.equal((await request('/admin/communities')).status, 401);
    assert.equal((await create({ name: 'Teste', slug, type: 'MATRIX' }, memberToken)).status, 403);
    const schedule = { weekday: 0, time: '18:00', frequency: 'WEEKLY', active: true };
    const input = { name: 'Matriz de integração', slug, type: 'MATRIX', schedules: [schedule], phone: '1133334444' };
    assert.equal((await create({ ...input, schedules: [{ ...schedule, time: '24:00' }] })).status, 400);
    assert.equal((await create({ ...input, latitude: -23 })).status, 400);
    assert.equal((await create({ ...input, imagesAuthorized: true, images: [{ url: 'http://example.test/foto.png', alt: 'Foto' }] })).status, 400);
    const first = await create(input);
    assert.equal(first.status, 201);
    const id = first.body.id;
    communityIds.push(id);
    assert.equal((await detail(slug)).status, 404);
    assert.equal((await create({ ...input, slug: secondSlug })).status, 409);
    assert.equal((await create({ ...input, type: 'CHAPEL' })).status, 409);
    const second = await create({ name: 'Capela de integração', slug: secondSlug, type: 'CHAPEL', published: true });
    assert.equal(second.status, 201);
    communityIds.push(second.body.id);
    assert.equal((await change(id, { published: true })).status, 400);
    assert.equal((await change(id, { published: true, contactsAuthorized: true, summary: 'Apresentação de teste' })).status, 200);
    const listed = await request('/communities');
    assert.equal(listed.body[0].slug, slug);
    const publicFirst = await detail(slug);
    assert.equal(publicFirst.body.schedules[0].time, '18:00');
    assert.equal(publicFirst.body.events.length, 0);
    assert.equal(Object.hasOwn(publicFirst.body, 'matrixKey'), false);
    const starts = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const month = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date(starts));
    const inputEvent = { startsAt: starts, title: 'Celebração para integração', celebrant: 'Equipe de teste', kind: 'MASS', published: true };
    const addEvent = (body) => request('/admin/agenda', { method: 'POST', token: staffToken, body });
    assert.equal((await addEvent(inputEvent)).status, 400);
    assert.equal((await addEvent({ ...inputEvent, communityId: randomUUID() })).status, 400);
    assert.equal((await addEvent({ ...inputEvent, communityId: id, externalName: 'Outro', externalAddress: 'Rua de teste' })).status, 400);
    const event = await addEvent({ ...inputEvent, communityId: id });
    assert.equal(event.status, 201);
    const eventId = event.body.event.id;
    eventIds.push(eventId);
    const editEvent = (body) => request(`/admin/agenda/${eventId}`, { method: 'PATCH', token: staffToken, body });
    const exists = async (lookupSlug) => (await detail(lookupSlug)).body.events.some(({ id }) => id === eventId);
    assert.equal(await exists(slug), true);
    assert.equal(await exists(secondSlug), false);
    assert.equal((await request(`/agenda?month=${month}&community=${slug}&kind=MASS`)).body[0].location.slug, slug);
    assert.equal((await editEvent({ communityId: second.body.id })).status, 200);
    assert.equal(await exists(slug), false);
    assert.equal(await exists(secondSlug), true);
    assert.equal((await change(second.body.id, { status: 'ARCHIVED' })).body.upcomingCount, 1);
    assert.equal((await change(second.body.id, { status: 'ARCHIVED', confirmUpcoming: true })).status, 200);
    assert.equal((await detail(secondSlug)).status, 404);
    assert.equal((await addEvent({ ...inputEvent, communityId: second.body.id })).status, 400);
    assert.equal((await prisma.agendaEvent.findUnique({ where: { id: eventId } })).communityId, second.body.id);
    const inGeneral = (await request(`/agenda?month=${month}`)).body.find(({ id }) => id === eventId);
    assert.equal(inGeneral.location, null);
    assert.equal((await editEvent({ cancelled: true })).status, 200);
    assert.equal((await request(`/agenda?month=${month}`)).body.some(({ id }) => id === eventId), false);
    assert.equal((await change(id, { published: false })).status, 200);
    assert.equal((await detail(slug)).status, 404);
    const results = await request('/admin/communities?type=CHAPEL&status=ARCHIVED', { token: staffToken });
    assert.ok(results.body.items.some((row) => row.id === second.body.id));
  });

  await t.test('perfil e Pix: persistência, idempotência, conciliação concorrente e isolamento do histórico', async () => {
    const updated = await request('/me', { method: 'PATCH', token: memberToken, body: { nome: 'Fiel Atualizado', email: member.email, telefone: '11988888888', receberComunicados: false } });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.user.receberComunicados, false);
    const profile = await prisma.member.findUniqueOrThrow({ where: { userId: member.id } });
    assert.equal(profile.nome, 'Fiel Atualizado');
    assert.equal(profile.telefone, '11988888888');
    assert.equal((await request(`/admin/members?q=${encodeURIComponent(member.email)}`, { token: staffToken })).body[0].id, profile.id);
    const dashboard = (await request('/admin/dashboard', { token: staffToken })).body;
    const publicInput = { nome: 'Nome de terceiro', email: member.email, telefone: '11888887777', amount: '20.10', kind: 'DONATION' };
    const publicKey = `public-${randomUUID()}`;
    assert.equal((await request('/donations/pix', { method: 'POST', key: publicKey, body: { ...publicInput, amount: 20.123 } })).status, 400);
    const receipts = await Promise.all([1, 2].map(() => request('/donations/pix', { method: 'POST', key: publicKey, body: publicInput })));
    donationIds.push(...new Set(receipts.map(({ body }) => body.donationId).filter(Boolean)));
    assert.deepEqual(receipts.map(({ status }) => status).sort(), [200, 201]);
    const publicDonationId = receipts[0].body.donationId;
    assert.equal(receipts[1].body.donationId, publicDonationId);
    const publicRow = await prisma.donation.findUniqueOrThrow({ where: { id: publicDonationId } });
    assert.equal(publicRow.amount.toFixed(2), '20.10');
    assert.equal(publicRow.memberId, null);
    assert.equal(publicRow.donorName, 'Nome de terceiro');
    assert.equal((await request('/donations/pix', { method: 'POST', key: publicKey, body: { ...publicInput, amount: 21 } })).status, 409);

    const tithe = await request('/donations/pix', { method: 'POST', token: memberToken, key: `member-${randomUUID()}`, body: { amount: 15.17, kind: 'TITHE' } });
    assert.equal(tithe.status, 201);
    const titheId = tithe.body.donationId;
    donationIds.push(titheId);
    const titheRow = await prisma.donation.findUniqueOrThrow({ where: { id: titheId } });
    assert.equal(titheRow.memberId, profile.id);
    assert.equal(titheRow.donorEmail, null);
    resetDonationRateLimitForTests();
    const found = await request(`/admin/donations?q=${encodeURIComponent(member.email)}&status=PENDING&sort=amount&order=asc&limit=100`, { token: staffToken });
    assert.equal(found.status, 200);
    assert.deepEqual(found.body.items.map(({ id }) => id), [titheId, publicDonationId]);
    const page = await request('/admin/donations?page=1&limit=1&status=PENDING', { token: staffToken });
    assert.equal(page.body.items.length, 1);
    assert.ok(page.body.total >= 2);
    assert.equal((await request('/admin/donations?page=0', { token: staffToken })).status, 400);
    assert.equal((await request('/admin/donations?from=2026-02-30', { token: staffToken })).status, 400);
    assert.equal((await request('/admin/donations?sort=nome', { token: staffToken })).status, 400);
    assert.equal((await request(`/admin/donations?memberId=${profile.id}`, { token: staffToken })).body.items.length, 1);

    const reconcile = (id, body) => request(`/admin/donations/${id}/status`, { method: 'PATCH', token: staffToken, body });
    assert.equal((await reconcile(titheId, { status: 'PENDING' })).status, 400);
    assert.equal((await reconcile(titheId, { status: 'CANCELLED' })).status, 400);
    const approvals = await Promise.all([1, 2].map(() => reconcile(titheId, { status: 'APPROVED' })));
    assert.deepEqual(approvals.map(({ status }) => status).sort(), [200, 409]);
    const approved = approvals.find(({ status }) => status === 200).body.donation;
    assert.equal(approved.confirmedById, staff.id);
    assert.ok(approved.confirmedAt);
    assert.equal(await prisma.auditLog.count({ where: { entityType: 'Donation', entityId: titheId, action: 'DONATION_APPROVED' } }), 1);
    assert.equal((await reconcile(titheId, { status: 'CANCELLED', cancelReason: 'duplicada' })).status, 409);
    const cancelled = await reconcile(publicDonationId, { status: 'CANCELLED', cancelReason: 'Pagamento não identificado' });
    assert.equal(cancelled.body.donation.cancelReason, 'Pagamento não identificado');
    assert.equal((await prisma.donation.findUniqueOrThrow({ where: { id: publicDonationId } })).status, 'CANCELLED');
    const newDashboard = (await request('/admin/dashboard', { token: staffToken })).body;
    assert.equal(Math.round((newDashboard.totalReceived - dashboard.totalReceived) * 100), 1517);
    assert.equal(newDashboard.approvedDonations, dashboard.approvedDonations + 1);
    assert.equal(newDashboard.pendingDonations, dashboard.pendingDonations);

    const ownHistory = await request('/member/donations', { token: memberToken });
    assert.deepEqual(ownHistory.body.map((donation) => donation.id), [titheId]);
    assert.deepEqual((await request('/member/donations', { token: otherToken })).body, []);
    assert.equal((await request('/member/tithe-status', { token: memberToken })).body.payment.id, titheId);
    assert.equal((await request('/me/export', { token: memberToken })).body.donations[0].id, titheId);
    assert.equal((await request('/me/export', { token: otherToken })).body.donations.length, 0);
    assert.equal((await request('/me', { method: 'DELETE', token: memberToken, body: { senha: password } })).status, 204);
    assert.equal((await request('/me', { token: memberToken })).status, 401);
    const anonymized = await prisma.member.findUniqueOrThrow({ where: { id: profile.id } });
    assert.equal(anonymized.nome, 'Titular anonimizado');
    assert.equal(anonymized.userId, null);
    assert.equal((await prisma.donation.findUniqueOrThrow({ where: { id: titheId } })).status, 'APPROVED');
  });

  await t.test('cadastro, recuperação por telefone confirmado e troca de senha invalidam sessões', async () => {
    const email = emailFor('sms');
    const body = { nome: 'Fiel do SMS', email, telefone: '11988887777', senha: password, verificationChannel: 'SMS' };
    assert.equal((await request('/register', { method: 'POST', body: { ...body, telefone: 'abcdefgh' } })).status, 400);
    const signup = await request('/register', { method: 'POST', body });
    assert.equal(signup.status, 202);
    const pending = await prisma.user.findUniqueOrThrow({ where: { email }, include: { member: true } });
    userIds.push(pending.id);
    memberIds.push(pending.member.id);
    const firstSms = deliveries.at(-1);
    assert.equal(firstSms.to, body.telefone);
    assert.equal((await request('/login', { method: 'POST', body: { email, senha: password } })).body.code, 'ACCOUNT_UNVERIFIED');
    const code = firstSms.message.match(/\b\d{6}\b/)?.[0];
    assert.ok(code);
    const verification = await Promise.all([1, 2].map(() => request('/verify-account', { method: 'POST', body: { email, code } })));
    assert.deepEqual(verification.map(({ status }) => status).sort(), [200, 400]);
    const session = verification.find(({ status }) => status === 200).body;
    assert.ok(session.user.phoneVerifiedAt);
    assert.equal(session.user.emailVerifiedAt, null);
    assert.equal((await request('/register', { method: 'POST', body })).status, 409);
    assert.equal((await request('/me', { method: 'PATCH', token: session.token, body: { ...body, telefone: '11900000000' } })).status, 400);
    const count = deliveries.length;
    assert.equal((await request('/request-password-reset', { method: 'POST', body: { email } })).status, 200);
    assert.equal(deliveries.length, count + 1);
    const reset = deliveries.at(-1);
    assert.equal(reset.to, body.telefone);
    assert.match(reset.message, /redefinir a senha/);
    const resetCode = reset.message.match(/\b\d{6}\b/)?.[0];
    const resets = await Promise.all([1, 2].map(() => request('/reset-password', { method: 'POST', body: { email, code: resetCode, senha: changedPassword } })));
    assert.deepEqual(resets.map(({ status }) => status).sort(), [200, 400]);
    assert.equal((await request('/me', { token: session.token })).status, 401);
    const login = await request('/login', { method: 'POST', body: { email, senha: changedPassword } });
    assert.equal(login.status, 200);
    assert.equal((await request('/me/change-password', { method: 'POST', token: login.body.token, body: { senhaAtual: changedPassword, novaSenha: password } })).status, 200);
    assert.equal((await request('/me', { token: login.body.token })).status, 401);
    const newLogin = await request('/login', { method: 'POST', body: { email, senha: password } });
    assert.equal(newLogin.status, 200);
    assert.equal((await request('/logout', { method: 'POST', token: newLogin.body.token })).status, 204);
    assert.equal((await request('/me', { token: newLogin.body.token })).status, 401);
  });

  await t.test('registro preexistente só é vinculado após confirmação de e-mail', async () => {
    const email = emailFor('legado');
    const memberRow = await prisma.member.create({ data: { nome: 'Perfil histórico', email, telefone: '11999999976' } });
    memberIds.push(memberRow.id);
    const initial = await request('/register', { method: 'POST', body: { nome: 'Perfil atualizado', email, telefone: '11999999975', senha: password, verificationChannel: 'SMS' } });
    assert.equal(initial.status, 409);
    assert.equal((await prisma.member.findUniqueOrThrow({ where: { id: memberRow.id } })).userId, null);
    const code = '514203';
    const pending = await prisma.user.create({ data: {
      nome: 'Perfil histórico', email, senha: hash, verificationChannel: 'EMAIL', verificationCodeHash: await bcrypt.hash(code, 4), verificationExpiresAt: new Date(Date.now() + 60_000),
    } });
    userIds.push(pending.id);
    const verified = await request('/verify-account', { method: 'POST', body: { email, code } });
    assert.equal(verified.status, 200);
    const linked = await prisma.member.findUniqueOrThrow({ where: { id: memberRow.id } });
    assert.equal(linked.userId, pending.id);
    assert.equal(linked.telefone, '11999999976');
  });

  await t.test('limite de login conta falhas concorrentes e retorna Retry-After', async () => {
    await prisma.authThrottle.deleteMany({ where: { key: ipKey } });
    const attempt = () => request('/login', { method: 'POST', body: { email: blockedEmail, senha: 'errada' } });
    const failed = await Promise.all(Array.from({ length: 5 }, attempt));
    assert.ok(failed.every(({ status }) => status === 401));
    const limited = await attempt();
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.response.headers.get('retry-after')) > 0);
    const throttle = await prisma.authThrottle.findUniqueOrThrow({ where: { key: throttleKey('account', blockedEmail) } });
    assert.equal(throttle.failures, 5);
    assert.ok(throttle.lockUntil > new Date());
    assert.equal((await request('/login', { method: 'POST', body: { email: other.email, senha: password } })).status, 200);
  });
});
