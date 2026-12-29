import assert from 'node:assert/strict';
import test from 'node:test';
import { publicPublication, publicPublicationWhere, publicationData, publicationListQuery, publicationStatus } from '../src/services/publications.js';

const now = new Date('2026-12-04T03:00:00.000Z');
const valid = { title: 'Mutirão da Paróquia', summary: 'Resumo institucional.', content: [{ type: 'paragraph', text: 'Texto **formatado**.' }] };

test('valida slug, limite editorial e dados de publicação', () => {
  const { data } = publicationData({ ...valid, status: 'PUBLISHED' }, null, now);
  assert.equal(data.slug, 'mutirao-da-paroquia');
  assert.equal(data.publishAt, now);
  assert.equal(publicationData({ title: 'Rascunho' }, null, now).data.status, 'DRAFT');
  assert.ok(publicationData({ ...valid, status: 'PUBLISHED', content: [] }, null, now).error);
  assert.ok(publicationData({ ...valid, publishAt: '2026-02-30T12:00:00Z' }, null, now).error);
  assert.ok(publicationData({ ...valid, publishAt: '2026-12-04T12:00' }, null, now).error);
  assert.ok(publicationData({ ...valid, content: [{ type: 'unknown', text: 'Registro' }] }, null, now).error);
});

test('horários de publicação e expiração incluem o instante inicial e excluem o final', () => {
  const starts = new Date(now.getTime() - 1);
  const future = new Date(now.getTime() + 1);
  assert.equal(publicationStatus({ status: 'SCHEDULED', publishAt: future, expiresAt: null }, now), 'SCHEDULED');
  assert.equal(publicationStatus({ status: 'SCHEDULED', publishAt: now, expiresAt: null }, now), 'PUBLISHED');
  assert.equal(publicationStatus({ status: 'PUBLISHED', publishAt: starts, expiresAt: now }, now), 'EXPIRED');
  assert.equal(publicationStatus({ status: 'UNPUBLISHED', publishAt: starts, expiresAt: now }, now), 'UNPUBLISHED');
  assert.deepEqual(publicPublicationWhere(now).OR, [{ expiresAt: null }, { expiresAt: { gt: now } }]);
  assert.ok(publicationData({ ...valid, status: 'SCHEDULED', publishAt: starts.toISOString() }, null, now).error);
  assert.ok(publicationData({ ...valid, type: 'NOTICE', publishAt: now.toISOString(), expiresAt: now.toISOString() }, null, now).error);
  assert.ok(publicationData({ ...valid, type: 'NEWS', expiresAt: future.toISOString() }, null, now).error);
});

test('editor conserva estrutura permitida e exige autorização para imagens novas', () => {
  const image = { type: 'image', url: 'https://example.org/foto.webp', alt: 'Fotografia de teste' };
  const block = { type: 'paragraph', text: 'Marcação permanece texto comum.', rawHtml: '<b>texto</b>' };
  assert.ok(publicationData({ ...valid, content: [image] }, null, now).error);
  const { data } = publicationData({ ...valid, mediaAuthorized: true, content: [block, image] }, null, now);
  assert.deepEqual(data.content[0], { type: 'paragraph', text: block.text });
  assert.ok(publicationData({ ...valid, content: [{ ...image, alt: '' }] }, null, now).error);
  assert.ok(publicationData({ ...valid, content: [{ type: 'link', text: 'Link', url: 'http://example.org/' }] }, null, now).error);
  assert.ok(publicationData({ ...valid, content: [{ ...image, url: 'https://name:password@example.org/a.webp' }] }, null, now).error);
});

test('filtros públicos sempre aplicam visibilidade e relações privadas são omitidas', () => {
  const query = publicationListQuery({ q: 'notícia', status: 'DRAFT', community: 'comunidade-visivel', featured: 'true' }, false, now);
  assert.deepEqual(query.where.AND[0], publicPublicationWhere(now));
  assert.ok(query.where.AND.some(({ community }) => community?.published && community.status === 'ACTIVE'));
  assert.equal(publicationListQuery({ limit: '55' }, false, now), null);
  assert.equal(publicationListQuery({ from: '2018-12-04' }, true, now).where.AND[0].publishAt.gte.toISOString(), '2018-12-04T03:00:00.000Z');
  assert.deepEqual(publicPublication({ title: 'Registro', community: { published: false }, event: { published: true, cancelled: true } }),
    { title: 'Registro', community: null, event: null, category: null });
});
