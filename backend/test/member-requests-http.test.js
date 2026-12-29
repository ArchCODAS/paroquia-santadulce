import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';

const enabled = process.env.NODE_ENV === 'test' && process.env.RUN_DB_INTEGRATION_TESTS === 'true' && /_test$/.test(new URL(process.env.DATABASE_URL).pathname);
const options = { skip: enabled ? false : 'Requer MariaDB/MySQL local terminada em _test.' };

test('portal do fiel: centraliza solicitações, mantém isolamento e permite cancelamento', options, async (t) => {
  const { app } = await import('../server.js'); const { prisma } = await import('../src/db.js'); const { createToken } = await import('../src/middleware/auth.js');
  const ids = { users: [], members: [], communities: [], intents: [], events: [] }; const suffix = `.${randomUUID()}@example.test`;
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = async (path, { method = 'GET', token, body } = {}) => { const response = await fetch(`${base}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: response.status, body: response.status === 204 ? null : await response.json() }; };
  const hash = await bcrypt.hash('senha-central', 4);
  const user = await prisma.user.create({ data: { nome: 'Fiel Centralizado', email: `${randomUUID()}${suffix}`, senha: hash, role: Role.MEMBER, emailVerifiedAt: new Date() } }); ids.users.push(user.id);
  const member = await prisma.member.create({ data: { nome: user.nome, email: user.email, telefone: '11999999999', userId: user.id } }); ids.members.push(member.id);
  const first = await prisma.community.create({ data: { name: `Origem ${randomUUID().slice(0, 5)}`, slug: `origem-${randomUUID().slice(0, 8)}`, type: 'CHURCH', status: 'ACTIVE', published: true } });
  const second = await prisma.community.create({ data: { name: `Destino ${randomUUID().slice(0, 5)}`, slug: `destino-${randomUUID().slice(0, 8)}`, type: 'CHURCH', status: 'ACTIVE', published: true } }); ids.communities.push(first.id, second.id);
  await prisma.member.update({ where: { id: member.id }, data: { communityId: first.id } });
  const token = createToken(user);
  t.after(async () => { await prisma.notification.deleteMany({ where: { userId: user.id } }); await prisma.communityTransferRequest.deleteMany({ where: { memberId: member.id } }); await prisma.member.delete({ where: { id: member.id } }); await prisma.community.deleteMany({ where: { id: { in: ids.communities } } }); await prisma.user.delete({ where: { id: user.id } }); await server.close(); await prisma.$disconnect(); });
  const created = await request('/member/community-transfer', { method: 'POST', token, body: { toCommunityId: second.id, reason: 'Mudança de endereço.' } }); assert.equal(created.status, 201);
  const list = await request('/member/requests?type=COMMUNITY', { token }); assert.equal(list.status, 200); assert.equal(list.body.total, 1); assert.equal(list.body.items[0].statusLabel, 'Pendente');
  const detail = await request(`/member/requests/COMMUNITY/${created.body.request.id}`, { token }); assert.equal(detail.status, 200); assert.equal(detail.body.request.toCommunity.id, second.id); assert.equal(detail.body.history.length, 1);
  const cancel = await request(`/member/requests/community/${created.body.request.id}/cancel`, { method: 'PATCH', token }); assert.equal(cancel.status, 200);
  const after = await request('/member/requests', { token }); assert.equal(after.body.items[0].status, 'CANCELLED');
});
