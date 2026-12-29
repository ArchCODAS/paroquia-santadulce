import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import express from 'express';
import { createLiturgyRouter } from '../src/routes/liturgy.js';
import { createLiturgyService } from '../src/services/liturgy.js';
import { LiturgyProviderError } from '../src/services/liturgy-provider.js';

test('contratos HTTP da liturgia por data, dia atual, 404, entrada inválida e 503', async (t) => {
  let calls = 0;
  const service = createLiturgyService({
    now: () => Date.parse('2026-12-03T02:50:00Z'), fullText: false, warn: () => {},
    provider: async (date) => {
      calls += 1;
      if (date === '2026-12-04') throw new LiturgyProviderError('NOT_FOUND');
      if (date === '2026-12-05') throw new LiturgyProviderError('TIMEOUT', true);
      return { data: date.split('-').reverse().join('/'), liturgia: 'Teste HTTP', cor: 'Verde',
        leituras: { evangelho: [{ referencia: 'Ref 4,1', texto: 'Conteúdo de teste' }] } };
    },
  });
  const app = express();
  app.use('/api', createLiturgyRouter(service));
  const server = createServer(app).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/liturgia/`;
  const today = await fetch(`${url}hoje`);
  assert.equal(today.status, 200);
  assert.equal(today.headers.get('cache-control'), 'no-store');
  assert.equal((await today.json()).date, '2026-12-02');
  assert.equal((await fetch(`${url}2026-12-02`)).status, 200);
  assert.equal(calls, 1);
  assert.equal((await fetch(`${url}2026-02-30`)).status, 400);
  assert.equal((await fetch(`${url}2026-12-04`)).status, 404);
  const outage = await fetch(`${url}2026-12-05`);
  assert.equal(outage.status, 503);
  assert.equal(outage.headers.get('retry-after'), '60');
  assert.equal((await outage.json()).code, 'LITURGY_UNAVAILABLE');
  assert.equal(calls, 4);
});
