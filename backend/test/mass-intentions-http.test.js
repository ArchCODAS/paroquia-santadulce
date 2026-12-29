import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';

const enabled = process.env.NODE_ENV === 'test' && process.env.RUN_DB_INTEGRATION_TESTS === 'true' && /_test$/.test(new URL(process.env.DATABASE_URL).pathname);
const options = { skip: enabled ? false : 'Requer MariaDB/MySQL local terminada em _test.' };

test('intenções de missa: isolamento, disponibilidade, histórico e fluxo administrativo', options, async (t) => {
  const { app } = await import('../server.js');
  const { prisma } = await import('../src/db.js');
  const suffix = `.${randomUUID()}@example.test`;
  const ids = { users: [], members: [], events: [], communities: [], intents: [] };
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = async (path, { method = 'GET', token, body } = {}) => { const response = await fetch(`${base}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: response.status, body: response.status === 204 ? null : await response.json() }; };
  const hash = await bcrypt.hash('senha-segura-intencao', 4);
  const makeUser = async (role, name) => { const user = await prisma.user.create({ data: { nome: name, email: `${randomUUID()}${suffix}`, senha: hash, role, emailVerifiedAt: new Date() } }); ids.users.push(user.id); if (role === Role.MEMBER) { const member = await prisma.member.create({ data: { nome: name, email: user.email, telefone: '11999999999', userId: user.id } }); ids.members.push(member.id); } return user; };
  const member = await makeUser(Role.MEMBER, 'Fiel da Intenção'); const other = await makeUser(Role.MEMBER, 'Outro Fiel'); const staff = await makeUser(Role.SECRETARY, 'Secretaria da Intenção');
  const category = await prisma.intentCategory.findFirstOrThrow({ where: { slug: 'acao-de-gracas' } });
  const community = await prisma.community.create({ data: { name: `Comunidade de Teste ${randomUUID().slice(0, 6)}`, slug: `comunidade-teste-${randomUUID().slice(0, 8)}`, type: 'CHURCH', status: 'ACTIVE', published: true } }); ids.communities.push(community.id);
  const event = await prisma.agendaEvent.create({ data: { title: 'Missa para intenções', celebrant: 'Pe. Teste', startsAt: new Date(Date.now() + 86400000), published: true, kind: 'MASS', communityId: community.id, acceptsIntentions: true, intentionLimit: 2 } }); ids.events.push(event.id);
  const token = (await import('../src/middleware/auth.js')).createToken(member); const otherToken = (await import('../src/middleware/auth.js')).createToken(other); const staffToken = (await import('../src/middleware/auth.js')).createToken(staff);
  t.after(async () => { await prisma.notification.deleteMany({ where: { intent: { requesterId: { in: ids.users } } } }); await prisma.massIntentHistory.deleteMany({ where: { intent: { requesterId: { in: ids.users } } } }); await prisma.massIntent.deleteMany({ where: { requesterId: { in: ids.users } } }); await prisma.agendaEvent.deleteMany({ where: { id: { in: ids.events } } }); await prisma.community.deleteMany({ where: { id: { in: ids.communities } } }); await prisma.member.deleteMany({ where: { id: { in: ids.members } } }); await prisma.user.deleteMany({ where: { id: { in: ids.users } } }); await server.close(); await prisma.$disconnect(); });
  const opts = await request('/member/mass-intentions/options', { token }); assert.equal(opts.status, 200); assert.ok(opts.body.events.some((item) => item.id === event.id));
  const created = await request('/member/mass-intentions', { method: 'POST', token, body: { categoryId: category.id, eventId: event.id, personNames: 'Maria de Teste', description: 'Ação de graças pela família.' } }); assert.equal(created.status, 201, JSON.stringify(created.body)); ids.intents.push(created.body.intent.id); assert.equal(created.body.intent.status, 'PENDING');
  const otherList = await request('/member/mass-intentions', { token: otherToken }); assert.equal(otherList.status, 200); assert.equal(otherList.body.length, 0);
  const adminList = await request('/admin/mass-intentions?status=PENDING', { token: staffToken }); assert.equal(adminList.status, 200); assert.equal(adminList.body.total, 1);
  const updated = await request(`/admin/mass-intentions/${created.body.intent.id}`, { method: 'PATCH', token: staffToken, body: { status: 'CONFIRMED', secretaryNotes: 'Confirmada para a celebração.' } }); assert.equal(updated.status, 200); assert.equal(updated.body.intent.status, 'CONFIRMED');
  const own = await request('/member/mass-intentions', { token }); assert.equal(own.body[0].status, 'CONFIRMED');
  const impossible = await request(`/member/mass-intentions/${created.body.intent.id}/cancel`, { method: 'PATCH', token }); assert.equal(impossible.status, 409);
});

test('intenção sem descrição e cadastro presencial sem solicitante', options, async (t) => {
  const { app } = await import('../server.js');
  const { prisma } = await import('../src/db.js');
  const { createToken } = await import('../src/middleware/auth.js');
  const suffix = randomUUID();
  const user = await prisma.user.create({ data: { nome: 'Fiel de teste', email: `${suffix}@example.test`, senha: await bcrypt.hash('teste-local', 4), role: Role.MEMBER, emailVerifiedAt: new Date() } });
  const staff = await prisma.user.create({ data: { nome: 'Secretaria de teste', email: `staff-${suffix}@example.test`, senha: await bcrypt.hash('teste-local', 4), role: Role.SECRETARY, emailVerifiedAt: new Date() } });
  const member = await prisma.member.create({ data: { nome: user.nome, email: user.email, telefone: '11999999999', userId: user.id } });
  const category = await prisma.intentCategory.create({ data: { name: 'Teste local', slug: `teste-${suffix}` } });
  const event = await prisma.agendaEvent.create({ data: { title: 'Missa de teste', celebrant: 'A confirmar', startsAt: new Date(Date.now() + 86400000), published: true, kind: 'MASS', acceptsIntentions: true } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await prisma.notification.deleteMany({ where: { userId: user.id } });
    const intents = await prisma.massIntent.findMany({ where: { eventId: event.id }, select: { id: true } });
    await prisma.notification.deleteMany({ where: { intentId: { in: intents.map((item) => item.id) } } });
    await prisma.massIntentHistory.deleteMany({ where: { intentId: { in: intents.map((item) => item.id) } } });
    await prisma.massIntent.deleteMany({ where: { eventId: event.id } });
    await prisma.agendaEvent.delete({ where: { id: event.id } });
    await prisma.intentCategory.delete({ where: { id: category.id } });
    await prisma.member.delete({ where: { id: member.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.user.delete({ where: { id: staff.id } });
    await server.close();
    await prisma.$disconnect();
  });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/member/mass-intentions`, {
    method: 'POST', headers: { Authorization: `Bearer ${createToken(user)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ categoryId: category.id, eventId: event.id, personNames: 'Maria de teste', description: '' }),
  });
  const body = await response.json();
  assert.equal(response.status, 201, JSON.stringify(body));
  assert.equal(body.intent.description, null);
  const presencial = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/mass-intentions`, {
    method: 'POST', headers: { Authorization: `Bearer ${createToken(staff)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ categoryId: category.id, eventId: event.id, personNames: 'Família de teste' }),
  });
  const presencialBody = await presencial.json();
  assert.equal(presencial.status, 201, JSON.stringify(presencialBody));
  assert.equal(presencialBody.intent.requester, null);
  assert.equal(presencialBody.intent.requesterName, null);
  const updated = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/mass-intentions/${presencialBody.intent.id}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${createToken(staff)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'CELEBRATED' }),
  });
  assert.equal(updated.status, 200);
});
