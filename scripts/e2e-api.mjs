import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { parseEnv } from 'node:util';
import { SMTPServer } from 'smtp-server';

const host = '127.0.0.1';
const file = process.env.E2E_ENV_FILE || new URL('../.local/mariadb/e2e.env', import.meta.url);
const env = parseEnv(await readFile(file, 'utf8'));
const database = new URL(env.DATABASE_URL);
if (database.protocol !== 'mysql:' || database.hostname !== host || database.pathname !== '/paroquia_e2e_test'
  || env.NODE_ENV !== 'test' || env.ALLOW_LOCAL_FIXTURES !== 'true') {
  throw new Error('A suíte de navegador requer a base local paroquia_e2e_test.');
}

const password = randomBytes(24).toString('hex');
const messages = [];
const smtp = new SMTPServer({
  disabledCommands: ['STARTTLS'],
  allowInsecureAuth: true,
  onAuth(auth, _session, done) {
    if (auth.username !== 'e2e' || auth.password !== password) return done(new Error('Credencial de teste inválida.'));
    return done(null, { user: auth.username });
  },
  onData(stream, session, done) {
    const chunks = [];
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.once('error', done);
    stream.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      for (const recipient of session.envelope.rcptTo) {
        messages.push({ to: recipient.address, text });
      }
      done();
    });
  },
});
const callbacks = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'POST' && url.pathname === '/sms') {
    if (req.headers.authorization !== `Bearer ${password}`) return res.writeHead(403).end();
    try {
      const { to, message } = await new Response(req).json();
      messages.push({ to, text: message });
      return res.writeHead(204).end();
    } catch {
      return res.writeHead(400).end();
    }
  }
  if (req.method === 'GET' && url.pathname === '/messages') {
    const to = url.searchParams.get('to');
    const matches = messages.filter((message) => message.to === to);
    const codes = matches.map(({ text }) => /\b[0-9]{6}\b/.exec(text)?.[0]).filter(Boolean);
    return res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(codes));
  }
  return res.writeHead(404).end();
});

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, host, function onListening() {
      resolve(this.address().port);
    });
  });
}

const [smtpPort, callbackPort] = await Promise.all([listen(smtp), listen(callbacks)]);
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: env.DATABASE_URL,
  HOST: host,
  PORT: '33080',
  CORS_ORIGIN: 'http://127.0.0.1:33081',
  JWT_SECRET: randomBytes(32).toString('hex'),
  THROTTLE_SECRET: randomBytes(32).toString('hex'),
  TRUSTED_PROXY_IPS: '',
  PIX_KEY: 'pix@example.invalid',
  SMTP_HOST: host,
  SMTP_PORT: String(smtpPort),
  SMTP_USER: 'e2e',
  SMTP_PASSWORD: password,
  SMTP_FROM: 'audit@example.test',
  SMS_WEBHOOK_URL: `http://${host}:${callbackPort}/sms`,
  SMS_WEBHOOK_TOKEN: password,
  PUBLIC_SITE_ORIGIN: process.env.E2E_PREVIEW === '1' ? `http://${host}:33080` : '',
});
const { app } = await import('../backend/server.js');
const { prisma } = await import('../backend/src/db.js');
const { resetAuthRequestRateLimitForTests } = await import('../backend/src/services/auth-request-rate-limit.js');

// Remove somente registros que a própria suíte cria na base exclusiva de navegador.
const registrationEmails = ['cadastro-e2e@example.test', 'telefone-e2e@example.test', 'acesso-e2e@example.test'];
await prisma.$transaction(async (tx) => {
  await tx.donation.deleteMany({ where: { OR: [
    { donorEmail: { in: ['visitante-e2e@example.test', 'reconciliacao-e2e@example.test'] } },
    { member: { user: { email: { in: registrationEmails } } } },
  ] } });
  await tx.member.deleteMany({ where: { user: { email: { in: registrationEmails } } } });
  await tx.user.deleteMany({ where: { email: { in: registrationEmails } } });
  await tx.agendaEvent.deleteMany({ where: { title: { startsWith: '[E2E]' } } });
  await tx.community.deleteMany({ where: { slug: { in: ['e2e-matriz-comunidades', 'e2e-capela-comunidades', 'e2e-responsivo-comunidades'] }, name: { startsWith: '[E2E]' } } });
  await tx.donation.deleteMany({ where: { idempotencyKey: { startsWith: 'e2e-paginacao-' }, donorEmail: 'listagem-e2e@example.test' } });
  await tx.donation.createMany({
    skipDuplicates: true,
    data: Array.from({ length: 22 }, (_, index) => ({
      idempotencyKey: `e2e-paginacao-${index + 1}`,
      donorName: `Listagem E2E ${String(index + 1).padStart(2, '0')}`,
      donorEmail: 'listagem-e2e@example.test',
      amount: `${index + 10}.25`,
      kind: 'DONATION',
      pixCode: process.env.PIX_KEY,
    })),
  });
}, { timeout: 30_000 });

// Caixa de entrada local só é conectada ao servidor de teste, sem alterar a API da aplicação.
const apiServer = createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/__e2e/reset-auth-window') {
    resetAuthRequestRateLimitForTests();
    return res.writeHead(204).end();
  }
  if (req.method === 'GET' && /^\/api\/liturgia\/(?:hoje|\d{4}-\d{2}-\d{2})(?:\?|$)/.test(req.url)) {
    const origin = req.headers.origin;
    res.writeHead(404, {
      'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      ...([`http://${host}:33080`, `http://${host}:33081`].includes(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
    }).end(JSON.stringify({ code: 'LITURGY_NOT_FOUND', error: 'Data sem liturgia na base de testes.' }));
    return;
  }
  if (req.method === 'GET' && req.url.startsWith('/__e2e/messages?')) {
    const query = new URL(req.url, 'http://127.0.0.1').search;
    fetch(`http://${host}:${callbackPort}/messages${query}`)
      .then((response) => response.text())
      .then((body) => res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(body))
      .catch(() => res.writeHead(502).end());
    return;
  }
  app(req, res);
});
apiServer.listen(33080, host, () => console.log('API da suíte de navegador pronta.'));

function shutdown() {
  apiServer.close();
  callbacks.close();
  smtp.close();
  return prisma.$disconnect();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
