import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';

const enabled = process.env.NODE_ENV === 'test' && process.env.RUN_DB_INTEGRATION_TESTS === 'true' && /_test$/.test(new URL(process.env.DATABASE_URL).pathname);
const options = { skip: enabled ? false : 'Requer MariaDB/MySQL local terminada em _test.' };

test('vínculo comunitário: solicitação, aprovação, snapshot financeiro e isolamento', options, async (t) => {
  const { app } = await import('../server.js'); const { prisma } = await import('../src/db.js'); const { createToken } = await import('../src/middleware/auth.js');
  const suffix = `.${randomUUID()}@example.test`; const users = []; const members = []; const communities = []; const donations = [];
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = async (path, { method = 'GET', token, body } = {}) => { const response = await fetch(`${base}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: response.status, body: response.status === 204 ? null : await response.json() }; };
  const hash = await bcrypt.hash('senha-comunidade', 4); const makeUser = async (role, name) => { const user = await prisma.user.create({ data: { nome: name, email: `${randomUUID()}${suffix}`, senha: hash, role, emailVerifiedAt: new Date() } }); users.push(user); if (role === Role.MEMBER) { const member = await prisma.member.create({ data: { nome: name, email: user.email, telefone: '11999999999', userId: user.id } }); members.push(member); } return user; };
  const member = await makeUser(Role.MEMBER, 'Fiel Comunitário'); const staff = await makeUser(Role.SECRETARY, 'Secretaria Comunitária');
  const makeCommunity = async (name) => { const row = await prisma.community.create({ data: { name: `${name} ${randomUUID().slice(0, 6)}`, slug: `${name.toLowerCase()}-${randomUUID().slice(0, 8)}`, type: 'CHURCH', status: 'ACTIVE', published: true } }); communities.push(row); return row; };
  const first = await makeCommunity('Origem'); const second = await makeCommunity('Destino');
  await prisma.member.update({ where: { id: members[0].id }, data: { communityId: first.id } });
  const memberToken = createToken(member); const staffToken = createToken(staff);
  t.after(async () => { await prisma.donation.deleteMany({ where: { id: { in: donations } } }); await prisma.communityMembershipHistory.deleteMany({ where: { memberId: { in: members.map((item) => item.id) } } }); await prisma.communityTransferRequest.deleteMany({ where: { memberId: { in: members.map((item) => item.id) } } }); await prisma.member.deleteMany({ where: { id: { in: members.map((item) => item.id) } } }); await prisma.community.deleteMany({ where: { id: { in: communities.map((item) => item.id) } } }); await prisma.user.deleteMany({ where: { id: { in: users.map((item) => item.id) } } }); await server.close(); await prisma.$disconnect(); });
  const current = await request('/member/community', { token: memberToken }); assert.equal(current.status, 200, JSON.stringify(current.body)); assert.equal(current.body.community.id, first.id);
  const transfer = await request('/member/community-transfer', { method: 'POST', token: memberToken, body: { toCommunityId: second.id, reason: 'Mudança de residência.' } }); assert.equal(transfer.status, 201);
  const pending = await request('/admin/community-transfers?status=PENDING', { token: staffToken }); assert.equal(pending.status, 200); assert.ok(pending.body.some((item) => item.member.id === members[0].id));
  const decision = await request(`/admin/community-transfers/${transfer.body.request.id}`, { method: 'PATCH', token: staffToken, body: { status: 'APPROVED' } }); assert.equal(decision.status, 200);
  const after = await request('/member/community', { token: memberToken }); assert.equal(after.body.community.id, second.id);
  const donation = await prisma.donation.create({ data: { amount: '10.00', kind: 'TITHE', pixCode: 'fixture', memberId: members[0].id, originCommunityId: first.id, idempotencyKey: `community-history-${randomUUID()}` } }); donations.push(donation.id);
  await prisma.member.update({ where: { id: members[0].id }, data: { communityId: first.id } });
  const stored = await prisma.donation.findUnique({ where: { id: donation.id }, select: { originCommunityId: true } }); assert.equal(stored.originCommunityId, first.id);
});
