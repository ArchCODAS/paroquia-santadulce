import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();
after(() => prisma.$disconnect());

function isolatedDatabase() {
  try {
    const url = new URL(process.env.DATABASE_URL);
    return process.env.RUN_DB_INTEGRATION_TESTS === 'true'
      && process.env.NODE_ENV === 'test'
      && url.protocol === 'mysql:'
      && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      && /_test$/.test(decodeURIComponent(url.pathname));
  } catch {
    return false;
  }
}

const options = { skip: isolatedDatabase() ? false : 'Use uma base MySQL/MariaDB local terminada em _test e habilite RUN_DB_INTEGRATION_TESTS.' };

async function verifyInRollback(verify) {
  const rollback = new Error('Rollback da transação de teste');
  try {
    await prisma.$transaction(async (tx) => {
      await verify(tx);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

test('banco: valores monetários exatos, unicidade e integridade de contribuições', options, async () => {
  await verifyInRollback(async (tx) => {
    const donation = await tx.donation.create({ data: { amount: '12.30', idempotencyKey: 'db-test-exact-amount' } });
    assert.equal(donation.amount.toFixed(2), '12.30');
    assert.equal(donation.status, 'PENDING');
    assert.equal(donation.kind, 'TITHE');
    await assert.rejects(tx.donation.create({ data: { amount: '12.31', idempotencyKey: donation.idempotencyKey } }), { code: 'P2002' });
    await assert.rejects(tx.donation.create({ data: { amount: '0.00' } }), /Donation_amount_positive/);
    await assert.rejects(tx.donation.create({ data: { amount: '12.31', memberId: 'cadastro-inexistente-no-teste' } }), { code: 'P2003' });
  });
});

test('banco: eventos começam como rascunho e a trilha financeira sobrevive à exclusão de contas', options, async () => {
  await verifyInRollback(async (tx) => {
    const event = await tx.agendaEvent.create({ data: { startsAt: new Date('2026-11-15T22:00:00Z'), title: 'Missa de banco', celebrant: 'Pe. Banco' } });
    assert.equal(event.published, false);
    const email = 'relacionamentos@example.test';
    const senha = await bcrypt.hash('fixture-database', 4);
    const user = await tx.user.create({ data: { nome: 'Fiel banco', email, senha } });
    assert.equal(user.role, Role.MEMBER);
    const staff = await tx.user.create({ data: { nome: 'Secretaria banco', email: 'secretaria.banco@example.test', senha, role: Role.SECRETARY } });
    const member = await tx.member.create({ data: { nome: user.nome, email, telefone: '11999990000', userId: user.id } });
    const donation = await tx.donation.create({ data: { memberId: member.id, amount: '15.90', status: 'APPROVED', confirmedAt: event.startsAt, confirmedById: staff.id } });
    const audit = await tx.auditLog.create({ data: { action: 'DONATION_APPROVED', entityType: 'Donation', entityId: donation.id, actorId: staff.id } });

    await tx.user.delete({ where: { id: user.id } });
    assert.equal((await tx.member.findUniqueOrThrow({ where: { id: member.id } })).userId, null);
    await tx.member.delete({ where: { id: member.id } });
    await tx.user.delete({ where: { id: staff.id } });

    const preserved = await tx.donation.findUniqueOrThrow({ where: { id: donation.id } });
    assert.equal(preserved.amount.toFixed(2), '15.90');
    assert.equal(preserved.status, 'APPROVED');
    assert.equal(preserved.memberId, null);
    assert.equal(preserved.confirmedById, null);
    assert.equal(preserved.confirmedAt.toISOString(), event.startsAt.toISOString());
    const preservedAudit = await tx.auditLog.findUniqueOrThrow({ where: { id: audit.id } });
    assert.equal(preservedAudit.entityId, donation.id);
    assert.equal(preservedAudit.actorId, null);
  });
});
