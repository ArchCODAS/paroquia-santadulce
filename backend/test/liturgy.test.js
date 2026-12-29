import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { bahiaDate, createLiturgyService, isLiturgyDate, normalizeLiturgy } from '../src/services/liturgy.js';
import { loadDancrfDate, LiturgyProviderError } from '../src/services/liturgy-provider.js';

const day = '2026-12-03';
const morning = Date.parse(`${day}T09:00:00Z`);
const reading = { referencia: 'Ref 1,1', titulo: 'Cabeçalho da amostra', texto: 'Bloco A\n\nBloco B — ç.' };
const example = (date = day) => ({
  data: date.split('-').reverse().join('/'),
  liturgia: 'Celebração de teste',
  cor: 'Roxo',
  tempoLiturgico: 'Tempo de teste',
  leituras: {
    evangelho: [{ ...reading, referencia: 'Ref 4,1' }],
    extras: [{ ...reading, tipo: 'Proclamação adicional', referencia: 'Ref 5,1' }, { titulo: 'Sem referência', texto: 'Bloco extra da amostra.' }],
    salmo: [{ ...reading, referencia: 'Sl 1,1', refrao: 'Refrão da amostra' }, { ...reading, referencia: 'Sl 2,1' }],
    primeiraLeitura: [{ ...reading, referencia: 'Ref 1,1 (Forma Longa)' }, { ...reading, referencia: 'Ref 1,1 (Forma Breve)' }],
  },
  oracoes: { coleta: 'Oração fictícia da amostra.', extras: [{ titulo: 'Extra A', texto: 'Bloco de teste.' }, { titulo: 'Extra B', texto: 'Outro bloco de teste.' }] },
  antifonas: { entrada: 'Antífona fictícia da amostra.' },
});

test('data local vira à meia-noite na Bahia e o intervalo rejeita datas inválidas', () => {
  assert.equal(bahiaDate(new Date('2026-12-03T02:59:59Z')), '2026-12-02');
  assert.equal(bahiaDate(new Date('2026-12-03T03:00:00Z')), day);
  assert.equal(isLiturgyDate('2027-12-04', morning), true);
  assert.equal(isLiturgyDate('2027-12-05', morning), false);
  assert.equal(isLiturgyDate('2026-02-29', morning), false);
  assert.equal(isLiturgyDate('2026-12-3', morning), false);
});

test('modo padrão preserva referências, ordem de grupos e suas alternativas sem redistribuir conteúdo textual', () => {
  const result = normalizeLiturgy(example(), day);
  assert.equal(result.fullText, false);
  assert.equal(result.source.attribution, null);
  assert.deepEqual(result.readings.map(({ key }) => key), ['primeiraLeitura', 'salmo', 'evangelho', 'extras']);
  assert.deepEqual(result.readings[0].items.map(({ reference }) => reference), ['Ref 1,1 (Forma Longa)', 'Ref 1,1 (Forma Breve)']);
  assert.deepEqual(result.readings[1].items.map(({ reference }) => reference), ['Sl 1,1', 'Sl 2,1']);
  assert.equal(result.readings[3].items.length, 1);
  assert.doesNotMatch(JSON.stringify(result), /amostra|Cabeçalho|Bloco A|Refrão/);
  assert.deepEqual(result.prayers, []);
  assert.deepEqual(result.antiphons, []);
});

test('modo autorizado preserva quebras, pontuação, refrões, extras e formas breve e longa', () => {
  const result = normalizeLiturgy(example(), day, 'Atribuição autorizada de teste');
  assert.equal(result.fullText, true);
  assert.equal(result.source.attribution, 'Atribuição autorizada de teste');
  assert.equal(result.readings[0].items[0].text, reading.texto);
  assert.equal(result.readings[1].items[0].refrain, 'Refrão da amostra');
  assert.deepEqual(result.prayers.map(({ label }) => label), ['Oração da Coleta', 'Extra A', 'Extra B']);
  assert.equal(result.antiphons[0].text, 'Antífona fictícia da amostra.');
  assert.equal(result.readings[3].items[1].text, 'Bloco extra da amostra.');
});

test('classificação explícita no título e metadados fornecidos permanecem opcionais', () => {
  const payload = example();
  payload.liturgia = 'Celebração de teste, detalhe, Memória';
  payload.semanaLiturgica = 'Semana de teste';
  payload.leituras.aclamacao = [{ referencia: 'Ref 3,1', texto: '¹ Conteúdo sintético.' }];
  const result = normalizeLiturgy(payload, day, 'Crédito de teste');
  assert.equal(result.title, payload.liturgia);
  assert.equal(result.celebration, 'Celebração de teste, detalhe');
  assert.equal(result.rank, 'Memória');
  assert.equal(result.week, 'Semana de teste');
  assert.deepEqual(result.readings.map(({ key }) => key), ['primeiraLeitura', 'salmo', 'aclamacao', 'evangelho', 'extras']);
  assert.equal(result.readings[2].items[0].text, '¹ Conteúdo sintético.');
  assert.equal(normalizeLiturgy(example(), day).rank, undefined);
  assert.equal(normalizeLiturgy(example(), day).week, null);
});

test('rejeita calendário divergente e conteúdo incompleto', () => {
  for (const input of [example('2026-12-02'), { ...example(), leituras: {} }, { ...example(), liturgia: '' }, { ...example(), leituras: { salmo: 'dado inválido' } }]) {
    assert.throws(() => normalizeLiturgy(input, day), { code: 'INVALID_RESPONSE' });
  }
});

test('integração só ativa texto integral quando flag e atribuição estão presentes', async () => {
  for (const [fullText, attribution, shown] of [[true, ' ', false], [false, 'Crédito', false], [true, 'Crédito', true]]) {
    const service = createLiturgyService({ now: () => morning, provider: async () => example(), fullText, attribution });
    assert.equal((await service.get(day)).body.fullText, shown);
  }
});

test('coalesce requisições simultâneas e reaproveita a data no cache', async () => {
  let count = 0;
  const service = createLiturgyService({ now: () => morning, provider: async () => { count += 1; await sleep(4); return example(); } });
  const results = await Promise.all([service.get(day), service.get('hoje'), service.get(day)]);
  assert.deepEqual(results.map((item) => [item.status, item.body.date, item.body.stale]), [[200, day, false], [200, day, false], [200, day, false]]);
  await service.get(day);
  assert.equal(count, 1);
});

test('falha temporária recupera somente a data já armazenada e expira depois do limite', async () => {
  let now = morning;
  let calls = 0;
  let offline = false;
  const service = createLiturgyService({
    now: () => now,
    provider: async (date) => {
      calls += 1;
      if (offline) throw new LiturgyProviderError('NETWORK', true);
      return example(date);
    },
    limits: { freshMs: 2, staleMs: 20, unavailableMs: 4 }, warn: () => {},
  });
  const initial = await service.get(day);
  offline = true;
  now += 3;
  const fallback = await service.get(day);
  assert.equal(fallback.status, 200);
  assert.equal(fallback.body.stale, true);
  assert.equal(fallback.body.syncedAt, initial.body.syncedAt);
  await service.get(day);
  assert.equal(calls, 3);
  const other = await service.get('2026-12-04');
  assert.equal(other.status, 503);
  assert.equal(other.body.readings, undefined);
  now += 20;
  assert.equal((await service.get(day)).status, 503);
});

test('hoje muda de chave no horário da Bahia após a meia-noite', async () => {
  let now = Date.parse('2026-12-03T02:59:59Z');
  const calls = [];
  const service = createLiturgyService({ now: () => now, provider: async (date) => { calls.push(date); return example(date); } });
  assert.equal((await service.get('hoje')).body.date, '2026-12-02');
  now += 1000;
  assert.equal((await service.get('hoje')).body.date, '2026-12-03');
  assert.deepEqual(calls, ['2026-12-02', '2026-12-03']);
});

test('404 do provedor não equivale a falha transitória, e o limite impede rajadas de cache misses', async () => {
  let now = morning;
  let calls = 0;
  const service = createLiturgyService({
    now: () => now, warn: () => {},
    provider: async () => { calls += 1; throw new LiturgyProviderError('NOT_FOUND'); },
    limits: { maxAttemptsPerWindow: 1 },
  });
  assert.equal((await service.get(day)).status, 404);
  assert.equal((await service.get(day)).status, 404);
  assert.equal((await service.get('2026-12-04')).status, 503);
  assert.equal(calls, 1);
  now += 61_000;
  assert.equal((await service.get('2026-12-04')).status, 404);
  assert.equal(calls, 2);
});

test('429 suspende novas consultas pelo período informado pelo provedor', async () => {
  let now = morning;
  let calls = 0;
  const service = createLiturgyService({
    now: () => now, warn: () => {},
    provider: async (date) => {
      calls += 1;
      if (calls === 1) throw new LiturgyProviderError('THROTTLED', false, 90_000);
      return example(date);
    },
  });
  assert.equal((await service.get(day)).status, 503);
  now += 65_000;
  assert.equal((await service.get('2026-12-04')).status, 503);
  now += 25_000;
  assert.equal((await service.get('2026-12-04')).status, 200);
  assert.equal(calls, 2);
});

test('provedor usa HTTPS fixo, data explícita e bloqueia redirecionamento', async () => {
  const result = await loadDancrfDate(day, { fetchImpl: async (url, options) => {
    assert.equal(url.href, 'https://liturgia.up.railway.app/v2/?dia=03&mes=12&ano=2026');
    assert.equal(options.redirect, 'error');
    assert.equal(options.signal.aborted, false);
    return Response.json(example());
  } });
  assert.equal(result.data, '03/12/2026');
});

test('provedor resulta em timeout, classifica HTTP e limita tamanho real do corpo', async () => {
  await assert.rejects(loadDancrfDate(day, { timeoutMs: 2, fetchImpl: async (_url, { signal }) => {
    await sleep(100, undefined, { signal });
    return Response.json(example());
  } }), { code: 'TIMEOUT', retryable: true });
  await assert.rejects(loadDancrfDate(day, { fetchImpl: async () => new Response(null, { status: 429, headers: { 'Retry-After': '90' } }) }), { code: 'THROTTLED', retryable: false, retryAfterMs: 90_000 });
  await assert.rejects(loadDancrfDate(day, { fetchImpl: async () => new Response(null, { status: 502 }) }), { code: 'UPSTREAM_HTTP', retryable: true });
  await assert.rejects(loadDancrfDate(day, { fetchImpl: async () => new Response('a'.repeat(512 * 1024 + 1), { headers: { 'Content-Type': 'application/json' } }) }), { code: 'INVALID_RESPONSE' });
  await assert.rejects(loadDancrfDate(day, { fetchImpl: async () => new Response('{', { headers: { 'Content-Type': 'application/json' } }) }), { code: 'INVALID_RESPONSE' });
});
