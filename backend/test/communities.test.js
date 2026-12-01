import assert from 'node:assert/strict';
import test from 'node:test';
import { communityData, publicEvent, safeHttps, validSlug } from '../src/services/communities.js';

const base = { name: 'Capela de teste', slug: 'capela-de-teste', type: 'CHAPEL' };
const weekly = { weekday: 0, time: '08:00', frequency: 'WEEKLY', active: true };

test('valida slug, coordenadas, data patronal e horário habitual', () => {
  assert.equal(validSlug('capela--teste'), false);
  assert.equal(safeHttps('http://example.test/rota'), false);
  assert.equal(safeHttps('https://user@example.test/rota'), false);
  assert.equal(safeHttps('https://example.test/rota'), true);
  assert.ok(communityData({ ...base, feastDate: '02-30' }).error);
  assert.ok(communityData({ ...base, latitude: 0 }).error);
  assert.ok(communityData({ ...base, latitude: '0', longitude: 0 }).error);
  assert.equal(communityData({ ...base, latitude: 0, longitude: 0, feastDate: '02-29' }).data.latitude, 0);
  assert.ok(communityData({ ...base, schedules: [weekly, weekly] }).error);
  assert.ok(communityData({ ...base, schedules: [{ ...weekly, validFrom: '2027-04-01', validUntil: '2027-03-01' }] }).error);
  assert.ok(communityData({ ...base, schedules: [{ ...weekly, validFrom: '2027-02-29' }] }).error);
  assert.equal(communityData({ ...base, schedules: [{ ...weekly, validFrom: '2028-02-29' }] }).schedules[0].validFrom.toISOString(), '2028-02-29T00:00:00.000Z');
});

test('divulgação depende de autorização e de comunidade ativa', () => {
  const photo = { url: '/community/capela.webp', alt: 'Entrada da capela' };
  assert.ok(communityData({ ...base, images: [photo] }).error);
  assert.equal(communityData({ ...base, imagesAuthorized: true, images: [photo] }).images[0].position, 0);
  assert.ok(communityData({ ...base, published: true, phone: '1133335555' }).error);
  assert.equal(communityData({ ...base, published: true, status: 'INACTIVE' }).data.published, false);
  assert.equal(communityData({ ...base, type: 'MATRIX' }).data.matrixKey, 1);
});

test('evento público descarta todos os dados de localização de uma comunidade privada', () => {
  const community = { id: 'identificador', slug: 'privada', name: 'Nome privado', city: 'Cidade', status: 'ACTIVE', published: false };
  assert.deepEqual(publicEvent({ title: 'Missa', community }), { title: 'Missa', location: null });
  assert.deepEqual(publicEvent({ title: 'Missa', community: { ...community, published: true } }).location, { slug: 'privada', name: 'Nome privado', city: 'Cidade' });
  assert.deepEqual(publicEvent({ title: 'Missa', externalName: 'Local externo', externalAddress: 'Endereço publicado' }).location, { name: 'Local externo', address: 'Endereço publicado' });
});
