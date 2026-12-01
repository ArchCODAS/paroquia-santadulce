import test from 'node:test';
import assert from 'node:assert/strict';
import { clientIp } from '../src/services/client-ip.js';
import { donationRateLimit, resetDonationRateLimitForTests } from '../src/services/donation-rate-limit.js';
import { authRequestRateLimit, resetAuthRequestRateLimitForTests } from '../src/services/auth-request-rate-limit.js';
import { app } from '../server.js';
import { config } from '../src/config.js';
import { DonationKind, DonationStatus } from '@prisma/client';
import { donationTransitionError, idempotencyRequestMatches, isDonationKind, parseDonationAmount } from '../src/services/donation-rules.js';
import { validPassword } from '../src/utils.js';
import { parishDateBoundary, parishMonthBounds, parseEventDate } from '../src/parish-time.js';

test('ignora X-Forwarded-For quando a conexão não veio de proxy confiável', () => {
  const ip = clientIp({ socket: { remoteAddress: '::ffff:192.0.2.12' }, headers: { 'x-forwarded-for': '198.51.100.44' } });
  assert.equal(ip, '192.0.2.12');
});

test('limita contribuições públicas por IP e informa Retry-After', () => {
  resetDonationRateLimitForTests();
  const req = { socket: { remoteAddress: '192.0.2.44' }, headers: { 'x-forwarded-for': '203.0.113.99' } };
  const res = () => ({ headers: {}, setHeader(name, value) { this.headers[name] = value; }, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = res(); let called = false;
    donationRateLimit(req, response, () => { called = true; });
    assert.equal(called, true);
  }
  const blocked = res();
  donationRateLimit(req, blocked, () => assert.fail('A sexta solicitação deveria ser limitada.'));
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body.code, 'RATE_LIMITED');
  assert.ok(Number(blocked.headers['Retry-After']) > 0);
  resetDonationRateLimitForTests();
});

test('limita solicitações repetidas de confirmação por conta e informa Retry-After', () => {
  resetAuthRequestRateLimitForTests();
  const req = { socket: { remoteAddress: '192.0.2.77' }, headers: {}, body: { email: 'fiel@example.test' } };
  const res = () => ({ headers: {}, setHeader(name, value) { this.headers[name] = value; }, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = res(); let called = false;
    authRequestRateLimit('resend-verification')(req, response, () => { called = true; });
    assert.equal(called, true);
  }
  const blocked = res();
  authRequestRateLimit('resend-verification')(req, blocked, () => assert.fail('A sexta solicitação deveria ser limitada.'));
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body.code, 'RATE_LIMITED');
  assert.ok(Number(blocked.headers['Retry-After']) > 0);
  resetAuthRequestRateLimitForTests();
});

test('CORS autoriza o cabeçalho de idempotência usado no Pix', async (t) => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/donations/pix`, {
    method: 'OPTIONS',
    headers: {
      Origin: config.origins[0],
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,idempotency-key',
    },
  });
  assert.equal(response.status, 204);
  assert.match(response.headers.get('access-control-allow-headers') || '', /idempotency-key/i);
});

test('aceita e valida explicitamente os dois tipos de contribuição', () => {
  assert.equal(isDonationKind(DonationKind.TITHE), true);
  assert.equal(isDonationKind(DonationKind.DONATION), true);
  assert.equal(isDonationKind('OTHER'), false);
});

test('idempotência não associa contribuição pública à conta pelo e-mail', () => {
  const input = { nome: 'Nome informado', email: 'fiel@example.test', telefone: '11999998888', amount: 25, kind: 'DONATION' };
  const publicRecord = { amount: input.amount, kind: input.kind, memberId: null, donorName: input.nome, donorEmail: input.email, donorPhone: input.telefone };
  assert.equal(idempotencyRequestMatches(publicRecord, input, null), true);
  assert.equal(idempotencyRequestMatches(publicRecord, input, 'member-id'), false);
  assert.equal(idempotencyRequestMatches({ ...publicRecord, donorPhone: '11000000000' }, input, null), false);
});

test('só permite transições de contribuição pendente para confirmada ou cancelada', () => {
  assert.equal(donationTransitionError(DonationStatus.PENDING, DonationStatus.APPROVED), null);
  assert.equal(donationTransitionError(DonationStatus.PENDING, DonationStatus.CANCELLED), null);
  assert.equal(donationTransitionError(DonationStatus.PENDING, DonationStatus.PENDING).statusCode, 400);
  assert.equal(donationTransitionError(DonationStatus.APPROVED, DonationStatus.CANCELLED).statusCode, 409);
  assert.equal(donationTransitionError(DonationStatus.CANCELLED, DonationStatus.APPROVED).statusCode, 409);
});

test('valida centavos antes da gravação e o limite em bytes de novas senhas', () => {
  assert.equal(parseDonationAmount('50.10'), 50.1);
  assert.equal(parseDonationAmount(999999.99), 999999.99);
  for (const amount of ['5.999', 7.001, Infinity, [5], null, 4.99, 1000000]) assert.equal(parseDonationAmount(amount), null);
  assert.equal(validPassword('ç'.repeat(36)), true);
  assert.equal(validPassword('ç'.repeat(37)), false);
  assert.equal(validPassword('curta'), false);
});

test('agenda e filtros financeiros usam o calendário de São Paulo', () => {
  assert.equal(parseEventDate('2026-02-30T19:00'), null);
  assert.equal(parseEventDate('2026-09-30T23:30').toISOString(), '2026-10-01T02:30:00.000Z');
  assert.equal(parseEventDate('2026-09-30T23:30:00-03:00').toISOString(), '2026-10-01T02:30:00.000Z');
  assert.equal(parseEventDate('2018-11-04T00:30'), null);
  assert.equal(parishDateBoundary('2026-09-30', true).toISOString(), '2026-10-01T02:59:59.999Z');
  assert.equal(parishMonthBounds('2026-09').gte.toISOString(), '2026-09-01T03:00:00.000Z');
  assert.equal(parishMonthBounds('2026-09').lt.toISOString(), '2026-10-01T03:00:00.000Z');
});

test('API trata corpos inválidos e limita o tamanho das requisições', async (t) => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/login`;
  const post = (body, options = {}) => fetch(url, { method: 'POST', ...options, body });
  const headers = { 'Content-Type': 'application/json' };
  const malformed = await post('{', { headers });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(malformed.headers.get('cache-control'), 'no-store');
  assert.equal((await post('[]', { headers })).status, 400);
  assert.equal((await post(undefined)).status, 400);
  assert.equal((await post(JSON.stringify({ email: 'a'.repeat(120_000) }), { headers })).status, 413);
  const origin = 'https://origem-fora-da-lista.example.test';
  const denied = await post('{}', { headers: { ...headers, Origin: origin } });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
});
