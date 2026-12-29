import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();
const fixturePassword = 'ContaLocal@2026';
const fixturePixKey = 'chave@exemplo.invalid';

function assertLocalFixtureDatabase() {
  const url = new URL(process.env.DATABASE_URL);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const suffix = { development: /_dev$/, test: /_test$/ }[process.env.NODE_ENV];
  if (url.protocol !== 'mysql:' || !local || !suffix?.test(decodeURIComponent(url.pathname))) {
    throw new Error('Seeds de exemplo requerem MariaDB/MySQL local e banco dedicado com final _dev ou _test.');
  }
}

async function bootstrapAdmin() {
  const nome = String(process.env.ADMIN_NAME || '').trim();
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const senha = process.env.ADMIN_PASSWORD || '';
  if (!nome && !email && !senha) return;
  if (nome.length < 3 || nome.length > 191 || email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || senha.length < 8 || Buffer.byteLength(senha, 'utf8') > 72) {
    throw new Error('Informe ADMIN_NAME, ADMIN_EMAIL e ADMIN_PASSWORD válidos para criar o administrador inicial.');
  }
  const admin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { nome, email, senha: await bcrypt.hash(senha, 12), role: Role.ADMIN, emailVerifiedAt: new Date() },
    select: { role: true },
  });
  if (admin.role !== Role.ADMIN) throw new Error('O e-mail informado pertence a outro perfil. Use um endereço dedicado ao administrador inicial.');
  console.log('Administrador inicial disponível.');
}

async function seedLocalFixtures() {
  const now = new Date();
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' });
  const calendar = Object.fromEntries(month.formatToParts(now).map(({ type, value }) => [type, value]));
  const monthStart = `${calendar.year}-${calendar.month}`;
  const passwordHash = await bcrypt.hash(fixturePassword, 12);

  await prisma.$transaction(async (tx) => {
    const intentCategories = [
      ['Ação de graças', 'acao-de-gracas'], ['Aniversário natalício', 'aniversario-natalicio'],
      ['Aniversário de casamento', 'aniversario-de-casamento'], ['Pela saúde', 'pela-saude'],
      ['Pelos falecidos', 'pelos-falecidos'], ['Intenções particulares', 'intencoes-particulares'],
      ['Pelas famílias', 'pelas-familias'], ['Outras intenções', 'outras-intencoes'],
    ];
    for (const [name, slug] of intentCategories) {
      await tx.intentCategory.upsert({ where: { slug }, update: { name, active: true }, create: { name, slug } });
    }
    const fixtureCommunity = await tx.community.upsert({
      where: { slug: 'comunidade-fixture' },
      update: { name: 'Comunidade Fixture', type: 'CHURCH', status: 'ACTIVE', published: true },
      create: { name: 'Comunidade Fixture', slug: 'comunidade-fixture', type: 'CHURCH', status: 'ACTIVE', published: true },
      select: { id: true },
    });
    const accounts = [
      { nome: 'Administrador de Teste', email: 'admin@example.test', role: Role.ADMIN },
      { nome: 'Secretaria de Teste', email: 'secretaria@example.test', role: Role.SECRETARY },
      { nome: 'Fiel de Teste', email: 'fiel@example.test', role: Role.MEMBER, telefone: '11999990001' },
      { nome: 'Outro Fiel de Teste', email: 'outro.fiel@example.test', role: Role.MEMBER, telefone: '11999990002' },
    ];
    const membersByEmail = new Map();
    let adminId;
    for (const { nome, email, role, telefone } of accounts) {
      const user = await tx.user.upsert({
        where: { email }, update: {},
        create: { nome, email, role, senha: passwordHash, emailVerifiedAt: now, receberComunicados: false },
        select: { id: true, role: true },
      });
      if (user.role !== role) throw new Error('Um dos e-mails de exemplo pertence a outro perfil no banco local.');
      if (role === Role.ADMIN) adminId = user.id;
      if (role === Role.MEMBER) {
        const member = await tx.member.upsert({
          where: { email }, update: {},
          create: { nome, email, telefone, userId: user.id, communityId: role === Role.MEMBER ? fixtureCommunity.id : null },
          select: { id: true, userId: true },
        });
        if (member.userId !== user.id) throw new Error('Um cadastro de exemplo já está vinculado a outra conta.');
        membersByEmail.set(email, member.id);
      }
    }

    const events = [
      { id: 'be732f8b-05fb-4bca-acd2-49ad71357f07', title: 'Missa de Exemplo', celebrant: 'Pe. Exemplo', startsAt: new Date(`${monthStart}-15T19:00:00-03:00`), published: true, kind: 'MASS', communityId: fixtureCommunity.id, acceptsIntentions: true },
      { id: '77c41cdb-763d-4d2c-9416-60818d481f90', title: 'Encontro em Rascunho', celebrant: 'Equipe de Exemplo', startsAt: new Date(`${monthStart}-16T19:00:00-03:00`), published: false },
    ];
    const firstDay = new Date(`${monthStart}-01T00:00:00-03:00`);
    const nextMonth = new Date(Date.UTC(Number(calendar.year), Number(calendar.month), 1, 3));
    for (const event of events) {
      await tx.agendaEvent.upsert({ where: { id: event.id }, update: { communityId: event.communityId || null }, create: event });
      await tx.agendaEvent.updateMany({
        where: { id: event.id, OR: [{ startsAt: { lt: firstDay } }, { startsAt: { gte: nextMonth } }] },
        data: { startsAt: event.startsAt },
      });
    }

    const donations = [
      { idempotencyKey: 'fixture-fiel-pendente', amount: '21.35', kind: 'TITHE', status: 'PENDING', memberId: membersByEmail.get('fiel@example.test') },
      { idempotencyKey: 'fixture-fiel-confirmado', amount: '40.80', kind: 'TITHE', status: 'APPROVED', memberId: membersByEmail.get('fiel@example.test'), confirmedById: adminId, confirmedAt: now, auditAction: 'DONATION_APPROVED' },
      { idempotencyKey: 'fixture-oferta-cancelada', amount: '13.50', kind: 'DONATION', status: 'CANCELLED', donorName: 'Visitante de Exemplo', donorEmail: 'visitante@example.test', cancelReason: 'Pagamento de teste não localizado', auditAction: 'DONATION_CANCELLED' },
      { idempotencyKey: 'fixture-outro-fiel', amount: '29.32', kind: 'DONATION', status: 'PENDING', memberId: membersByEmail.get('outro.fiel@example.test') },
    ];
    for (const { auditAction, ...donation } of donations) {
      const result = await tx.donation.upsert({
        where: { idempotencyKey: donation.idempotencyKey }, update: {},
        create: { ...donation, pixCode: fixturePixKey },
        select: { id: true, reference: true },
      });
      if (auditAction && !await tx.auditLog.findFirst({ where: { action: auditAction, entityType: 'Donation', entityId: result.id } })) {
        await tx.auditLog.create({ data: { action: auditAction, entityType: 'Donation', entityId: result.id, actorId: adminId, metadata: { reference: result.reference, status: donation.status } } });
      }
    }
  });
  console.log('Contas, eventos e contribuições fictícias disponíveis no banco local.');
}

try {
  const localFixtures = process.env.ALLOW_LOCAL_FIXTURES === 'true';
  if (localFixtures) assertLocalFixtureDatabase();
  await bootstrapAdmin();
  if (localFixtures) await seedLocalFixtures();
} finally {
  await prisma.$disconnect();
}
